#!/usr/bin/env python3
"""The list of every review on the CURRENT network, for the next big version (1.0 onwards).

A new network can't trust records that only claim to come from the old one (anyone can sign a
made-up order and review with fresh keys). So at release, before the node moves, this tool lists
every review the old network really holds, and the new network's settings carry the root of that
list (`carried_reviews` in dna.yaml). A seller's app brings a review back with its proof
(integrity carry.rs checks it): https://peer-craft.com/carry/<old version>/<review hash>.json

Run it on the node, inside the container, while it is still on the OLD network:
    docker cp web/deploy/carry-proofs.py pc:/tmp/ && docker exec pc python3 /tmp/carry-proofs.py 0.9
    docker cp pc:/tmp/carry/. web/public/carry/
Then put the printed root into dna.yaml (carried_reviews) and commit web/public/carry/<version>/.

It reads through a gateway of its own on this container only (127.0.0.1), allowed only read
functions, and stops it when done. Nothing on the network is changed.

The tree is the one in integrity carry.rs: leaf = blake2b-256("pc-review:" + the review's 39 hash
bytes); leaves sorted; parent = blake2b-256(smaller + larger); an odd last node goes up as it is.
`python3 carry-proofs.py --self-test` checks this against the numbers the Sweettest uses.
"""
import base64
import hashlib
import json
import os
import subprocess
import sys
import time
import urllib.request

PORT = 8094
ADMIN = os.environ.get("ADMIN_PORT", "4444")
APP_ID = os.environ.get("APP_ID", "peercraft")
OUT = os.environ.get("CARRY_OUT", "/tmp/carry")
DNA_FILE = os.environ.get("DNA_FILE", "/public/dna_hash")


def b64(raw):
    return base64.b64encode(raw).decode()


def hash_text(raw39):
    return "u" + base64.urlsafe_b64encode(bytes(raw39)).decode().rstrip("=")


def leaf(raw39):
    return hashlib.blake2b(b"pc-review:" + bytes(raw39), digest_size=32).digest()


def parent(a, b):
    lo, hi = (a, b) if a <= b else (b, a)
    return hashlib.blake2b(lo + hi, digest_size=32).digest()


def up(level):
    return [parent(level[i], level[i + 1]) if i + 1 < len(level) else level[i] for i in range(0, len(level), 2)]


def root_of(leaves):
    level = sorted(leaves)
    if not level:
        return bytes(32)
    while len(level) > 1:
        level = up(level)
    return level[0]


def proofs_of(leaves):
    """Each leaf's sibling list, for all leaves in one pass over the tree."""
    level = sorted(leaves)
    at = {l: i for i, l in enumerate(level)}
    out = {l: [] for l in level}
    while len(level) > 1:
        for l in out:
            sib = at[l] ^ 1
            if sib < len(level):
                out[l].append(level[sib])
            at[l] //= 2
        level = up(level)
    return out


def check(raw_leaf, proof, root):
    node = raw_leaf
    for s in proof:
        node = parent(node, s)
    return node == root


def self_test():
    # Every proof leads to the root, for odd and even sizes, and a wrong leaf does not.
    for n in (1, 2, 3, 4, 5, 7, 8, 33):
        hashes = [bytes([0x84, 0x29, 0x24]) + hashlib.sha256(bytes([i])).digest() + bytes(4) for i in range(n)]
        leaves = [leaf(h) for h in hashes]
        root, proofs = root_of(leaves), proofs_of(leaves)
        assert all(check(l, proofs[l], root) for l in leaves), n
        assert not check(leaf(b"x" * 39), proofs[leaves[0]], root), n
    # The same five hashes as integrity tests/merkle_tool.rs, which checks the network's root.
    five = [bytes([0x84, 0x29, 0x24]) + bytes((i * 31 + j) % 256 for j in range(32)) + bytes(4) for i in range(5)]
    assert root_of([leaf(h) for h in five]).hex() == "0f9b1e9c0238324c1070526fe609f850ddc87453e43705e941b729e7ce87b553"
    print("self-test ok")


def call(dna, fn, payload):
    data = base64.urlsafe_b64encode(json.dumps(payload).encode()).decode()
    url = f"http://127.0.0.1:{PORT}/{dna}/{APP_ID}/marketplace/{fn}?payload={data}"
    for i in range(5):
        try:
            with urllib.request.urlopen(url, timeout=120) as res:
                return json.loads(res.read())
        except Exception:
            if i == 4:
                raise
            time.sleep(3)


def raw39(x):
    # The gateway gives hashes as JSON byte arrays; anything else means the tool would guess wrong.
    if not (isinstance(x, list) and len(x) == 39 and all(isinstance(b, int) for b in x)):
        sys.exit(f"unexpected hash from the gateway: {str(x)[:80]}")
    return bytes(x)


def targets(links):
    return [raw39(l["target"]) for l in links or []]


def main(version):
    if not version.replace(".", "").isdigit() or version.count(".") != 1:
        sys.exit("usage: carry-proofs.py <old big version, like 0.9>")
    dna = open(DNA_FILE).read().strip()
    env = dict(os.environ, HC_GW_ADMIN_WS_URL=f"ws://127.0.0.1:{ADMIN}", HC_GW_ALLOWED_APP_IDS=APP_ID,
               HC_GW_ADDRESS="127.0.0.1", HC_GW_PORT=str(PORT), HC_GW_ZOME_CALL_TIMEOUT_MS="120000",
               HC_GW_ALLOWED_FNS_peercraft="marketplace/get_all_products,marketplace/get_all_revisions_for_product,"
                                                   "marketplace/get_orders_for_product,marketplace/is_order_delivered,"
                                                   "marketplace/get_reviews_for_order",
               RUST_LOG="warn")
    gw = subprocess.Popen(["hc-http-gw"], env=env)
    try:
        time.sleep(3)
        products = targets(call(dna, "get_all_products", None))
        reviews, skipped = set(), 0
        for p in products:
            # Orders hang off the version that was bought, so every version of the listing.
            # Only versions the listing's own seller made (an older node may also return versions
            # someone else linked to the listing).
            revs = call(dna, "get_all_revisions_for_product", list(p)) or []
            first = next((r for r in revs if raw39(r["signed_action"]["hashed"]["hash"]) == p), None)
            owner = first and first["signed_action"]["hashed"]["content"]["author"]
            versions = {raw39(r["signed_action"]["hashed"]["hash"]) for r in revs if owner and r["signed_action"]["hashed"]["content"]["author"] == owner}
            versions.add(p)
            for v in versions:
                for o in targets(call(dna, "get_orders_for_product", list(v))):
                    found = sorted(targets(call(dna, "get_reviews_for_order", list(o))))
                    if not found:
                        continue
                    # Only orders the seller delivered or shipped: anyone could write reviews on
                    # unpaid orders on the old network. One review per order.
                    if not call(dna, "is_order_delivered", list(o)):
                        skipped += len(found)
                        continue
                    reviews.add(found[0])
                    skipped += len(found) - 1
    finally:
        gw.terminate()
    leaves = {leaf(r): r for r in reviews}
    root, proofs = root_of(list(leaves)), proofs_of(list(leaves))
    folder = os.path.join(OUT, version)
    os.makedirs(folder, exist_ok=True)
    for l, r in leaves.items():
        assert check(l, proofs[l], root)
        with open(os.path.join(folder, hash_text(r) + ".json"), "w") as f:
            json.dump({"proof": [b64(s) for s in proofs[l]]}, f)
    with open(os.path.join(folder, "root.json"), "w") as f:
        json.dump({"carried_reviews": b64(root), "reviews": len(leaves), "listings": len(products), "at": int(time.time())}, f)
    print(f"{len(leaves)} reviews on {len(products)} listings ({skipped} left out: order not delivered, or a second review). carried_reviews: {b64(root)}")
    print(f"files in {folder}")


if __name__ == "__main__":
    if sys.argv[1:] == ["--self-test"]:
        self_test()
    else:
        main(sys.argv[1] if len(sys.argv) > 1 else "")
