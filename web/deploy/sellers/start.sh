#!/bin/sh
# Started by entrypoint.sh on the test node when SELLER_HOST=1 (see README.md here).
# The seller service runs its own conductors ("rooms"); it never adds sellers to the node's own one.
set -e
cd "$(dirname "$0")"
export HOLOCHAIN_BIN="${HOLOCHAIN_BIN:-/usr/local/bin/holochain}"
export SELLER_DATA="${SELLER_DATA:-/data/sellers}"
export SELLER_UI="${SELLER_UI:-$(pwd)/ui}"
exec node server.mjs
