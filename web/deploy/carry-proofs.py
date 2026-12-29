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

It also writes sales.json: { old shop id: items sold } with the same rules as web_store_stats on
the new network (sent or shipped, not cancelled or paid back, not bought by the shop's owner).
The site adds these to a moved shop's count, so a seller's earlier sales are not lost.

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
    # A MessagePack order entry as Holochain writes it (map with text keys).
    order = bytes([0x83, 0xa8]) + b"quantity" + bytes([0x03, 0xa4]) + b"kind" + bytes([0xa9]) + b"cancelled" + bytes([0xa5]) + b"price" + bytes([0xcd, 0x01, 0x00])
    assert unpack(list(order)) == {"quantity": 3, "kind": "cancelled", "price": 256}
    assert entry_of({"entry": {"Present": {"entry_type": "App", "entry": list(order)}}})["quantity"] == 3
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


def unpack(buf):
    """Just enough MessagePack for an entry: maps, arrays, text, numbers, bytes, nil and bools."""
    buf = bytes(buf)
    def one(i):
        c = buf[i]
        if c <= 0x7f: return c, i + 1
        if 0x80 <= c <= 0x8f: return many(i + 1, c & 0x0f, True)
        if 0x90 <= c <= 0x9f: return many(i + 1, c & 0x0f, False)
        if 0xa0 <= c <= 0xbf: n = c & 0x1f; return buf[i + 1:i + 1 + n].decode(), i + 1 + n
        if c >= 0xe0: return c - 0x100, i + 1
        if c == 0xc0: return None, i + 1
        if c in (0xc2, 0xc3): return c == 0xc3, i + 1
        sizes = {0xc4: 1, 0xc5: 2, 0xc6: 4, 0xd9: 1, 0xda: 2, 0xdb: 4}
        if c in sizes:
            k = sizes[c]; n = int.from_bytes(buf[i + 1:i + 1 + k], "big"); j = i + 1 + k
            v = buf[j:j + n]
            return (bytes(v) if c in (0xc4, 0xc5, 0xc6) else v.decode()), j + n
        ints = {0xcc: (1, False), 0xcd: (2, False), 0xce: (4, False), 0xcf: (8, False), 0xd0: (1, True), 0xd1: (2, True), 0xd2: (4, True), 0xd3: (8, True)}
        if c in ints:
            k, signed = ints[c]
            return int.from_bytes(buf[i + 1:i + 1 + k], "big", signed=signed), i + 1 + k
        if c in (0xdc, 0xdd, 0xde, 0xdf):
            k = 2 if c in (0xdc, 0xde) else 4
            return many(i + 1 + k, int.from_bytes(buf[i + 1:i + 1 + k], "big"), c in (0xde, 0xdf))
        if c in (0xca, 0xcb): return 0, i + (5 if c == 0xca else 9)
        raise ValueError(f"msgpack byte {c:#x}")

    def many(i, n, is_map):
        out = {} if is_map else []
        for _ in range(n):
            k, i = one(i)
            if is_map:
                v, i = one(i)
                out[k if isinstance(k, str) else str(k)] = v
            else:
                out.append(k)
        return out, i
    return one(0)[0]


def entry_of(record):
    """The app entry of a record from the gateway (its MessagePack bytes), or None."""
    e = (record or {}).get("entry")
    if isinstance(e, dict):
        e = e.get("Present", e)
    raw = e.get("entry") if isinstance(e, dict) else None
    if not (isinstance(raw, list) and all(isinstance(b, int) for b in raw)):
        return None
    try:
        v = unpack(raw)
        return v if isinstance(v, dict) else None
    except Exception:
        return None


def field(content, name):
    """A field of an action's content. Holochain 0.7.3 splits an action into header (author,
    time, ...) and data (target_address, ...); older ones keep every field flat."""
    content = content or {}
    for part in (content, content.get("header"), content.get("data")):
        if isinstance(part, dict) and name in part:
            return part[name]
    return None


def author_of(record):
    a = field(((record or {}).get("signed_action") or {}).get("hashed", {}).get("content"), "author")
    return bytes(a) if isinstance(a, list) else a


def versions_of(dna, p):
    """Every version of a listing that its own seller made (orders hang off the version bought)."""
    revs = call(dna, "get_all_revisions_for_product", list(p)) or []
    first = next((r for r in revs if raw39(r["signed_action"]["hashed"]["hash"]) == p), None)
    owner = first and author_of(first)
    out = {raw39(r["signed_action"]["hashed"]["hash"]) for r in revs if owner and author_of(r) == owner}
    out.add(p)
    return out


def shop_sales(dna):
    """{ shop id: items sold }, counted like web_store_stats: sent or shipped, not cancelled or
    paid back, not ordered by the shop's own owner. Deleted listings count too."""
    out = {}
    for st in targets(call(dna, "get_all_stores", None)):
        revs = call(dna, "get_all_revisions_for_store", list(st)) or []
        first = next((r for r in revs if raw39(r["signed_action"]["hashed"]["hash"]) == st), None)
        if not first:
            continue
        owner = author_of(first)
        if owner is None:
            continue
        products = set(targets(call(dna, "get_products_for_store", list(st))))
        for pair in call(dna, "get_deleted_products_for_store", list(st)) or []:
            t = field(pair[0]["hashed"]["content"], "target_address")
            if t is not None:
                products.add(raw39(t))
        n, seen = 0, set()
        for p in products:
            for v in versions_of(dna, p):
                for o in targets(call(dna, "get_orders_for_product", list(v))):
                    if o in seen:
                        continue
                    seen.add(o)
                    rec = call(dna, "get_order", list(o))
                    order = entry_of(rec)
                    if not rec or order is None or author_of(rec) == owner:
                        continue
                    if not call(dna, "is_order_delivered", list(o)):
                        continue
                    kinds = {(entry_of(e) or {}).get("kind") for e in call(dna, "get_order_events", list(o)) or []}
                    if kinds & {"cancelled", "refunded"}:
                        continue
                    q = order.get("quantity")
                    n += q if isinstance(q, int) and q > 0 else 1
        if n:
            out[hash_text(st)] = n
    return out


def main(version):
    if not version.replace(".", "").isdigit() or version.count(".") != 1:
        sys.exit("usage: carry-proofs.py <old big version, like 0.9>")
    dna = open(DNA_FILE).read().strip()
    env = dict(os.environ, HC_GW_ADMIN_WS_URL=f"ws://127.0.0.1:{ADMIN}", HC_GW_ALLOWED_APP_IDS=APP_ID,
               HC_GW_ADDRESS="127.0.0.1", HC_GW_PORT=str(PORT), HC_GW_ZOME_CALL_TIMEOUT_MS="120000",
               HC_GW_ALLOWED_FNS_peercraft="marketplace/get_all_products,marketplace/get_all_revisions_for_product,"
                                                   "marketplace/get_orders_for_product,marketplace/is_order_delivered,"
                                                   "marketplace/get_reviews_for_order,marketplace/get_all_stores,"
                                                   "marketplace/get_all_revisions_for_store,marketplace/get_products_for_store,"
                                                   "marketplace/get_deleted_products_for_store,marketplace/get_order,"
                                                   "marketplace/get_order_events",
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
            owner = first and author_of(first)
            versions = {raw39(r["signed_action"]["hashed"]["hash"]) for r in revs if owner and author_of(r) == owner}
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
        sales = shop_sales(dna)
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
    with open(os.path.join(folder, "sales.json"), "w") as f:
        json.dump(sales, f, sort_keys=True)
    print(f"{sum(sales.values())} items sold by {len(sales)} shops (sales.json)")
    print(f"files in {folder}")


if __name__ == "__main__":
    if sys.argv[1:] == ["--self-test"]:
        self_test()
    else:
        main(sys.argv[1] if len(sys.argv) > 1 else "")
