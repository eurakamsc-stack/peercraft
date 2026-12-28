#!/usr/bin/env python3
"""PeerCraft postbox: carries sealed messages from website buyers to a shop.

The buyer's browser seals the message for the shop's mailbox key (nacl box) before it
leaves the browser. This little server only checks the envelope (sizes, the shop takes
website messages, spam limits) and leaves it on the PeerCraft network as a note about the
shop, written by this node. It cannot open the envelope and keeps nothing on disk.

It also writes reviews for website orders (POST /review), because a review must come from
the order's author and the node placed those orders for the buyer.

POST /postbox  {"store": "uhCkk...", "to": b64, "from": b64, "n": b64, "c": b64}
  -> 200 {"thread": "uhCkk..."}  where the shop's answers to this buyer hang (see thread_id)
  -> 400 bad envelope, 404 the shop takes no website messages, 429 too many, 502 node trouble

POST /hide     {"store": "uhCkk...", "hide": true|false}, header X-Guard-Key = GUARD_NODE_KEY
  -> the owner hid (or showed again) a whole shop in the site's safety panel: the node stops
     serving it through its own gateway too (hide_store / unhide_store). 403 without the key.

POST /review   {"code": order code, "rating": 1-5, "comment": "..."}
  -> 200 {"ok": true}, 404 no such order, 409 not shipped yet / cancelled / already reviewed

Calls go to a gateway on 127.0.0.1 that only this program can reach and that allows only
add_note, create_review, hide_store / unhide_store and the reads they need (see entrypoint.sh): neither is ever open
to the internet.
"""
import base64
import hashlib
import json
import os
import re
import sys
import threading
import time
import urllib.error
import urllib.request
from collections import defaultdict, deque
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

GATEWAY = os.environ.get("POSTBOX_GATEWAY", "http://127.0.0.1:8093")
DNA_FILE = os.environ.get("POSTBOX_DNA_FILE", "/public/dna_hash")
PORT = int(os.environ.get("POSTBOX_PORT", "8092"))
GUARD_KEY = os.environ.get("GUARD_NODE_KEY", "")
KIND = "web-msg"
HASH = re.compile(r"^uhCkk[A-Za-z0-9_-]{48}$")
MAX_BODY = 16_000      # request bytes
MAX_SEALED = 9_000     # sealed message bytes: 2000 characters of text, a name and an e-mail fit

# (bucket, window in seconds, most messages in that window)
LIMITS = {
    "client": [(600, 5), (86_400, 20)],      # one visitor
    "sender": [(3_600, 10)],                 # one conversation key
    "store": [(3_600, 20), (86_400, 60)],    # one shop
    "all": [(3_600, 300)],                   # the whole site
    "review": [(3_600, 10), (86_400, 30)],   # reviews from one visitor
    "order": [(86_400, 5)],                  # tries for one order
    "reviews": [(3_600, 200)],               # reviews on the whole site
}
CODE = re.compile(r"^[0-9a-f]{32,128}$")
MAX_REVIEW_CHARS = 2000  # the same limit as the hApp's review rule
_seen = defaultdict(deque)
_lock = threading.Lock()


def allowed(keys, now=None):
    """True (and counted) when none of the buckets is full."""
    now = time.time() if now is None else now
    with _lock:
        for bucket, key in keys:
            q = _seen[(bucket, key)]
            longest = max(w for w, _ in LIMITS[bucket])
            while q and q[0] < now - longest:
                q.popleft()
            for window, most in LIMITS[bucket]:
                if sum(1 for t in q if t >= now - window) >= most:
                    return False
        for bucket, key in keys:
            _seen[(bucket, key)].append(now)
        if len(_seen) > 50_000:  # forget quiet keys now and then
            for k in [k for k, q in _seen.items() if not q or q[-1] < now - 86_400]:
                del _seen[k]
    return True


def b64bytes(s, size=None, most=None):
    if not isinstance(s, str) or len(s) > 4 * MAX_SEALED:
        return None
    try:
        raw = base64.b64decode(s, validate=True)
    except Exception:
        return None
    if size is not None and len(raw) != size:
        return None
    if most is not None and not (16 < len(raw) <= most):
        return None
    return raw


def hash_bytes(h):
    return list(base64.urlsafe_b64decode(h[1:] + "=="))


def thread_id(sender):
    """The place the shop's answers hang under: an action hash made from the buyer's key.

    Nothing is stored there; notes may hang under any hash. The 4 last bytes are Holochain's
    DHT location (blake2b-128 of the 32 bytes, folded to 4), as the apps work it out too.
    """
    core = base64.b64decode(sender)
    h = hashlib.blake2b(core, digest_size=16).digest()
    loc = bytes(h[i] ^ h[i + 4] ^ h[i + 8] ^ h[i + 12] for i in range(4))
    return "u" + base64.urlsafe_b64encode(bytes([0x84, 0x29, 0x24]) + core + loc).decode().rstrip("=")


def call(fn, payload):
    dna = open(DNA_FILE).read().strip()
    data = base64.urlsafe_b64encode(json.dumps(payload).encode()).decode()
    url = f"{GATEWAY}/{dna}/peercraft/marketplace/{fn}?payload={data}"
    with urllib.request.urlopen(url, timeout=60) as res:
        return json.loads(res.read())


def shop_more(store):
    """The shop's `more` settings (a dict), or {} when the node knows no such shop."""
    st = call("web_get_store", store)
    if not st or st.get("id") != store:
        return {}
    try:
        more = json.loads(st.get("more") or "{}")
    except ValueError:
        return {}
    return more if isinstance(more, dict) else {}


def shop_inbox(store):
    """(mailbox key or "", conversation keys the shop blocked)."""
    more = shop_more(store)
    key = more.get("inbox")
    blk = more.get("blk")
    return (key if isinstance(key, str) else ""), ({k for k in blk if isinstance(k, str)} if isinstance(blk, list) else set())


def check(env):
    """(error status, None) or (None, (store, note body))."""
    if not isinstance(env, dict):
        return 400, None
    store = env.get("store")
    if not isinstance(store, str) or not HASH.match(store):
        return 400, None
    to, frm, n = b64bytes(env.get("to"), 32), b64bytes(env.get("from"), 32), b64bytes(env.get("n"), 24)
    c = b64bytes(env.get("c"), most=MAX_SEALED)
    if to is None or frm is None or n is None or c is None or to == frm:
        return 400, None
    body = json.dumps({"v": 1, "to": env["to"], "from": env["from"], "n": env["n"], "c": env["c"]}, separators=(",", ":"))
    return None, (store, body)


def check_review(body):
    """(error status, None) or (None, (order code, rating, comment))."""
    if not isinstance(body, dict):
        return 400, None
    code, rating, comment = body.get("code"), body.get("rating"), body.get("comment", "")
    if not isinstance(code, str) or not CODE.match(code):
        return 400, None
    if not isinstance(rating, int) or isinstance(rating, bool) or not 1 <= rating <= 5:
        return 400, None
    if not isinstance(comment, str):
        return 400, None
    comment = comment.strip()
    if len(comment) > MAX_REVIEW_CHARS:
        return 400, None
    return None, (code, rating, comment)


def leave_review(code, rating, comment):
    """Writes the review of a website order as its buyer: the node placed the order, so the node
    is the order's author and the hApp's rule "only the buyer reviews" holds. -> (status, answer)."""
    order = call("web_order_status", code)
    if not order:
        return 404, {"error": "no such order"}
    if order.get("cancelled"):
        return 409, {"error": "cancelled"}
    if order.get("status") not in ("shipped", "delivered"):
        return 409, {"error": "not yet"}  # the item must be on its way, or the file ready
    order_hash = order.get("order_id") or ""
    product = order.get("product_id") or ""
    if not HASH.match(order_hash) or not HASH.match(product):
        return 502, {"error": "node"}
    if call("get_reviews_for_order", hash_bytes(order_hash)):
        return 409, {"error": "already reviewed"}
    call("create_review", {"product_hash": hash_bytes(product), "order_hash": hash_bytes(order_hash),
                           "rating": rating, "comment": comment, "photos": []})
    return 200, {"ok": True}


class Handler(BaseHTTPRequestHandler):
    server_version = "postbox"

    def log_message(self, *args):  # no access log: nothing about visitors is written down
        pass

    def answer(self, status, obj):
        data = json.dumps(obj).encode()
        self.send_response(status)
        self.send_header("content-type", "application/json")
        self.send_header("cache-control", "no-store")
        self.send_header("content-length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def review(self):
        size = int(self.headers.get("content-length") or 0)
        if size <= 0 or size > MAX_BODY:
            return self.answer(400, {"error": "size"})
        try:
            body = json.loads(self.rfile.read(size))
        except ValueError:
            return self.answer(400, {"error": "bad request"})
        status, ok = check_review(body)
        if status:
            return self.answer(status, {"error": "bad review"})
        code, rating, comment = ok
        client = (self.headers.get("x-pc-client") or self.headers.get("x-forwarded-for") or self.client_address[0]).split(",")[0].strip()
        if not allowed([("review", client), ("order", hashlib.sha256(code.encode()).hexdigest()), ("reviews", "")]):
            return self.answer(429, {"error": "too many"})
        try:
            status, answer = leave_review(code, rating, comment)
        except urllib.error.HTTPError as e:
            print(f"[postbox] review failed: {e.code}", file=sys.stderr)
            return self.answer(502, {"error": "node"})
        except Exception as e:
            print(f"[postbox] review failed: {type(e).__name__}", file=sys.stderr)
            return self.answer(502, {"error": "node"})
        return self.answer(status, answer)

    def hide(self):
        import hmac
        if not GUARD_KEY or not hmac.compare_digest(self.headers.get("x-guard-key") or "", GUARD_KEY):
            return self.answer(403, {"error": "forbidden"})
        size = int(self.headers.get("content-length") or 0)
        if size <= 0 or size > 1024:
            return self.answer(400, {"error": "size"})
        try:
            body = json.loads(self.rfile.read(size))
        except ValueError:
            return self.answer(400, {"error": "bad request"})
        store = body.get("store") if isinstance(body, dict) else None
        if not isinstance(store, str) or not HASH.match(store) or not isinstance(body.get("hide"), bool):
            return self.answer(400, {"error": "bad request"})
        try:
            call("hide_store" if body["hide"] else "unhide_store", hash_bytes(store))
        except Exception as e:
            print(f"[postbox] hide failed: {type(e).__name__}", file=sys.stderr)
            return self.answer(502, {"error": "node"})
        return self.answer(200, {"ok": True})

    def do_POST(self):
        if self.path == "/review":
            return self.review()
        if self.path == "/hide":
            return self.hide()
        if self.path != "/postbox":
            return self.answer(404, {"error": "not found"})
        size = int(self.headers.get("content-length") or 0)
        if size <= 0 or size > MAX_BODY:
            return self.answer(400, {"error": "size"})
        try:
            env = json.loads(self.rfile.read(size))
        except ValueError:
            return self.answer(400, {"error": "bad request"})
        status, ok = check(env)
        if status:
            return self.answer(status, {"error": "bad envelope"})
        store, body = ok
        try:
            key, blocked = shop_inbox(store)
        except urllib.error.HTTPError:
            key, blocked = "", set()  # the node knows no such shop
        except Exception:
            return self.answer(502, {"error": "node"})
        if key != env["to"]:
            return self.answer(404, {"error": "this shop takes no website messages"})
        # The shop blocked this conversation (its app put the buyer's key in `blk`): the same
        # answer as a shop without website messages, so the sender learns nothing more.
        if env["from"] in blocked:
            return self.answer(404, {"error": "this shop takes no website messages"})
        # The site passes the visitor's address in X-PC-Client (Caddy sets X-Forwarded-For).
        client = (self.headers.get("x-pc-client") or self.headers.get("x-forwarded-for") or self.client_address[0]).split(",")[0].strip()
        keys = [("client", client), ("sender", env["from"]), ("store", store), ("all", "")]
        if not allowed(keys):
            return self.answer(429, {"error": "too many"})
        try:
            call("add_note", {"about": hash_bytes(store), "kind": KIND, "body": body})
        except urllib.error.HTTPError as e:
            print(f"[postbox] add_note failed: {e.code}", file=sys.stderr)
            return self.answer(502, {"error": "node"})
        except Exception as e:
            print(f"[postbox] add_note failed: {type(e).__name__}", file=sys.stderr)
            return self.answer(502, {"error": "node"})
        return self.answer(200, {"thread": thread_id(env["from"])})


if __name__ == "__main__":
    ThreadingHTTPServer(("0.0.0.0", PORT), Handler).serve_forever()
