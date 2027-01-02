#!/usr/bin/env bash
# Starts the conductor, installs PeerCraft once, then runs the HTTP gateway
# with only the web_* functions allowed (catalogue, browser checkout).
set -euo pipefail

: "${BOOTSTRAP_URL:=https://node.peer-craft.com}"
: "${RELAY_URL:=$BOOTSTRAP_URL}"
: "${NETWORK_SEED:=PeerCraft-1.x.x}"
: "${HAPP_PATH:=/happ/peercraft.happ}"
# The apps' own hApp from the latest release: the node must run the very same file
# to be on the same network (a hApp compiled elsewhere has a different DNA hash).
: "${HAPP_URL:=https://github.com/eurakamsc-stack/peercraft/releases/latest/download/peercraft.happ}"
: "${RELEASE_PAGE:=https://github.com/eurakamsc-stack/peercraft/releases/latest}"
: "${CONDUCTOR_PASSPHRASE:?Set CONDUCTOR_PASSPHRASE (keeps the keys of this node encrypted)}"
APP_ID=peercraft
ADMIN=4444

# Our own meeting point (bootstrap + relay) so peers do not depend on
# Holochain's public test server. Caddy serves it at https://node.peer-craft.com/.
BOOT=""
if [ "${SERVE_BOOTSTRAP:-1}" = "1" ] && command -v kitsune2-bootstrap-srv >/dev/null; then
  RUST_LOG="${BOOT_LOG:-warn}" kitsune2-bootstrap-srv --production --listen "0.0.0.0:${BOOTSTRAP_PORT:-8091}" --quic-bind-addr 0.0.0.0:7842 &
  BOOT=$!
  sleep 1
fi

mkdir -p /data/holochain
if [ -n "$HAPP_URL" ] && curl -fsSL --retry 3 -o /data/release.happ.new "$HAPP_URL"; then
  mv /data/release.happ.new /data/release.happ
  echo "[peercraft] using the released hApp from $HAPP_URL"
fi
[ -s /data/release.happ ] && HAPP_PATH=/data/release.happ
# The apps' network is named after the release (0.9.3 -> PeerCraft-1.x.x). Take the name from the
# release itself: this file's setting can be up to an hour older than the hApp, and the node
# would then sit alone on a network of its own.
if [ -n "${SEED_URL:-}" ]; then
  # Test node (docs/STAGING.md): the test build publishes its network name next to its hApp.
  SEED="$(curl -fsSL --retry 3 "$SEED_URL" | tr -d '\r\n' || true)"
  [ -n "$SEED" ] && NETWORK_SEED="$SEED" && echo "$SEED" > /data/network_seed
  [ -z "$SEED" ] && [ -s /data/network_seed ] && NETWORK_SEED="$(cat /data/network_seed)"
  mkdir -p /public && echo "$NETWORK_SEED" > /public/network_seed
  echo "[peercraft] test network: $NETWORK_SEED"
elif [ -n "$HAPP_URL" ]; then
  TAG="$(curl -fsSI --retry 3 "$RELEASE_PAGE" | tr -d '\r' | sed -nE 's#^[Ll]ocation: .*/tag/v([0-9]+\.[0-9]+)\.[0-9]+$#\1#p' | tail -1 || true)"
  case "$TAG" in
    0.0|"") ;; # unknown: keep the setting
    0.*) NETWORK_SEED="PeerCraft-$TAG.x" ;;
    *) NETWORK_SEED="PeerCraft-${TAG%%.*}.x.x" ;;
  esac
  echo "[peercraft] network: $NETWORK_SEED"
fi
sed -e "s#__BOOTSTRAP_URL__#${BOOTSTRAP_URL}#" -e "s#__RELAY_URL__#${RELAY_URL}#" \
  /opt/peercraft/conductor-config.yaml > /data/conductor-config.yaml

# A newer Holochain changes its data files for good: keep one copy from before the update
# (only when there is room for it).
ENGINE="$(holochain --version | tr -d '\n')"
if [ "$(cat /data/engine-version 2>/dev/null || true)" != "$ENGINE" ]; then
  NEED=$(du -sk /data/holochain | cut -f1); FREE=$(df -Pk /data | awk 'NR==2{print $4}')
  if [ "$NEED" -gt 100 ] && [ "$FREE" -gt $((NEED * 3)) ]; then
    rm -rf /data/before-engine && { cp -a /data/holochain /data/before-engine || rm -rf /data/before-engine; }
  fi
  echo "$ENGINE" > /data/engine-version
fi

echo "$CONDUCTOR_PASSPHRASE" | holochain --piped -c /data/conductor-config.yaml &
CONDUCTOR=$!

for i in $(seq 1 60); do
  hc client call -p $ADMIN list-apps >/dev/null 2>&1 && break
  sleep 1
done

# Reinstall when the hApp file or the network seed changed (new release), so the
# node follows the apps' network. The node's own chain is started fresh (new key):
# orders and shops live on the DHT and on the sellers' computers.
WANT="$(sha256sum "$HAPP_PATH" | cut -d' ' -f1) $NETWORK_SEED"
HAVE="$(cat /data/installed-happ 2>/dev/null || true)"
if hc client call -p $ADMIN list-apps | jq -e --arg id "$APP_ID" '.[] | select(.installed_app_id == $id)' >/dev/null && [ "$WANT" != "$HAVE" ]; then
  echo "[peercraft] new hApp or network seed: reinstalling"
  hc client call -p $ADMIN uninstall-app "$APP_ID" || true
fi
if ! hc client call -p $ADMIN list-apps | jq -e --arg id "$APP_ID" '.[] | select(.installed_app_id == $id)' >/dev/null; then
  echo "[peercraft] installing $HAPP_PATH on network seed $NETWORK_SEED"
  # The key made beforehand (release prep on the old network) is the one the network settings name
  # in `nodes`; without it, a fresh key.
  if [ -s /data/next-agent-key ]; then
    hc client call -p $ADMIN install-app --app-id "$APP_ID" --agent-key "$(cat /data/next-agent-key)" "$HAPP_PATH" "$NETWORK_SEED" \
      || hc client call -p $ADMIN install-app --app-id "$APP_ID" "$HAPP_PATH" "$NETWORK_SEED"
  else
    hc client call -p $ADMIN install-app --app-id "$APP_ID" "$HAPP_PATH" "$NETWORK_SEED"
  fi
fi
echo "$WANT" > /data/installed-happ
hc client call -p $ADMIN enable-app "$APP_ID" >/dev/null || true

# Node-only function fixes (web checkout) without a new network: when this image's zome code was
# built on the same data rules (integrity zome) as the installed release, swap in its functions
# (coordinator zome). The DNA hash, the network, the node's key and its chain stay the same; the
# desktop apps are not touched. node-image.yaml writes /happ/swap-for (the release tag, e.g.
# v0.9.0) only when the data rules are unchanged since that tag. See swap-coordinators/.
coordinator_of() { # <happ file> <out dir>: unpack and print the path of marketplace.wasm
  rm -rf "$2" && mkdir -p "$2" && hc app unpack -o "$2/app" "$1" >/dev/null \
    && for d in "$2"/app/*.dna; do hc dna unpack -o "$2/dna" "$d" >/dev/null; done \
    && find "$2/dna" -name marketplace.wasm | head -1
}
SWAPPED=""
SWAP_FOR="$(cat /happ/swap-for 2>/dev/null || true)"
if [ "${NODE_SWAP:-1}" = "1" ] && [ -n "$SWAP_FOR" ] && [ "$HAPP_PATH" = /data/release.happ ] \
   && case "$HAPP_URL" in */download/"$SWAP_FOR"/*) true ;; *) false ;; esac; then
  NEW_WASM="$(coordinator_of /happ/peercraft.happ /tmp/swap-new || true)"
  if [ -s "$NEW_WASM" ] && swap-coordinators $ADMIN "$APP_ID" marketplace marketplace_integrity "$NEW_WASM"; then
    SWAPPED=1; echo "[peercraft] node functions updated from this image (data rules of $SWAP_FOR, same network)"
  else
    echo "[peercraft] could not update the node functions; keeping the release's own"
  fi
fi

export HC_GW_ADMIN_WS_URL="ws://127.0.0.1:$ADMIN"
export HC_GW_ALLOWED_APP_IDS="$APP_ID"
export HC_GW_ALLOWED_FNS_peercraft="marketplace/web_list_products,marketplace/web_get_product,marketplace/web_product_image,marketplace/web_place_order,marketplace/web_order_status,marketplace/web_download,marketplace/web_report,marketplace/web_product_photo,marketplace/web_store_banner,marketplace/web_get_store,marketplace/web_store_stats,marketplace/web_discount,marketplace/web_code,marketplace/web_download_file,marketplace/web_product_video,marketplace/web_notes,marketplace/web_moderate,marketplace/web_reports,marketplace/web_list_state,marketplace/web_products"
export HC_GW_ADDRESS="${HC_GW_ADDRESS:-0.0.0.0}"
export HC_GW_PORT="${HC_GW_PORT:-8090}"
# The full shop list can take longer than the 10 s default (fetches from peers).
export HC_GW_ZOME_CALL_TIMEOUT_MS="${HC_GW_ZOME_CALL_TIMEOUT_MS:-60000}"
# Orders travel in the address: up to 5 answers of 1024 characters and the keys of the buyer's
# files (default limit 10 KB; Cloudflare allows addresses up to 16 KB).
export HC_GW_PAYLOAD_LIMIT_BYTES="${HC_GW_PAYLOAD_LIMIT_BYTES:-16384}"
# Warnings only: request logs would include the buyer details carried in order URLs.
RUST_LOG="${GW_LOG:-warn}" hc-http-gw &
GATEWAY=$!

# After a swap, the shop list must still answer; if it does not, put the release's own
# functions back so the website keeps working.
if [ -n "$SWAPPED" ]; then
  DNA0=$(hc client call -p $ADMIN list-apps | jq -r --arg id "$APP_ID" '.[] | select(.installed_app_id == $id) | .cell_info | to_entries[0].value[0].value.cell_id.dna_hash // empty' | head -1)
  ok=""
  for i in $(seq 1 30); do
    curl -fsS -o /dev/null --max-time 60 "http://127.0.0.1:${HC_GW_PORT}/$DNA0/$APP_ID/marketplace/web_list_products" && ok=1 && break
    sleep 2
  done
  if [ -z "$ok" ]; then
    echo "[peercraft] the shop list failed after the update: going back to the release's functions"
    OLD_WASM="$(coordinator_of /data/release.happ /tmp/swap-old || true)"
    [ -s "$OLD_WASM" ] && swap-coordinators $ADMIN "$APP_ID" marketplace marketplace_integrity "$OLD_WASM" || true
  fi
fi

# The postbox (postbox.py) leaves sealed website messages and website buyers' reviews on the
# network (a review must come from the order's author: the node, for website orders). It reaches
# add_note and create_review through a second gateway that listens on this container only and
# allows nothing else that writes: Caddy never forwards to it, so neither is open to the internet.
# Both run in their own restart loop and are not waited on: if one fails, the shop pages and
# orders keep working and only website messages pause.
( while true; do
    HC_GW_ADDRESS=127.0.0.1 HC_GW_PORT=8093 HC_GW_ALLOWED_FNS_peercraft="marketplace/add_note,marketplace/web_get_store,marketplace/create_review,marketplace/get_reviews_for_order,marketplace/web_order_status,marketplace/hide_store,marketplace/unhide_store" \
      RUST_LOG="${GW_LOG:-warn}" hc-http-gw
    echo "[peercraft] message gateway stopped, restarting in 10 s"; sleep 10
  done ) &

# The web server needs the DNA hash to build gateway URLs.
DNA=$(hc client call -p $ADMIN list-apps | jq -r --arg id "$APP_ID" '.[] | select(.installed_app_id == $id) | .cell_info | to_entries[0].value[0].value.cell_id.dna_hash // empty' | head -1)
echo "[peercraft] node is up. DNA hash: $DNA"
mkdir -p /public && echo "$DNA" > /public/dna_hash

# Release prep for 1.0 (runs once, only on the 0.9 network): make the agent key the node will use
# on the next network, and list the old network's reviews and sales (web/deploy/carry-proofs.py,
# read only). Both are public by nature and go to /public/release-prep/ (Caddy serves them), so
# the 1.0 settings can name this node and carry the reviews and sales counts.
case "$NETWORK_SEED" in PeerCraft-0.9*)
  mkdir -p /public/release-prep
  if [ ! -s /data/next-agent-key ]; then
    hc client call -p $ADMIN new-agent 2>/dev/null | grep -oE 'uhCAk[A-Za-z0-9_-]{48}' | head -1 > /data/next-agent-key.new \
      && [ -s /data/next-agent-key.new ] && mv /data/next-agent-key.new /data/next-agent-key
  fi
  [ -s /data/next-agent-key ] && cp /data/next-agent-key /public/release-prep/next_node_key
  if command -v python3 >/dev/null && [ ! -s /public/release-prep/carry-0.9/root.json ]; then
    ( echo waiting > /public/release-prep/carry-status; sleep 60
      echo running > /public/release-prep/carry-status
      CARRY_OUT=/tmp/carry DNA_FILE=/public/dna_hash python3 /opt/peercraft/carry-proofs.py 0.9 > /tmp/carry.log 2>&1 \
        && rm -rf /public/release-prep/carry-0.9 && cp -a /tmp/carry/0.9 /public/release-prep/carry-0.9 \
        && echo done > /public/release-prep/carry-status \
        && echo "[peercraft] release prep: old reviews and sales listed" \
        || { echo "failed: $(tail -1 /tmp/carry.log | cut -c1-200)" > /public/release-prep/carry-status
             echo "[peercraft] release prep: listing old reviews failed (see /tmp/carry.log)"; }
    ) &
  fi
;; esac

# Test node only (SELLER_HOST=1, docs/STAGING.md): the service for sellers who use the
# browser instead of the app (web/deploy/sellers/). It talks to this conductor's admin port,
# which is reachable inside this container only, and listens on 8095 (Caddy: /sell/*).
if [ "${SELLER_HOST:-0}" = "1" ] && [ -x /opt/peercraft/sellers/start.sh ]; then
  ( while true; do
      ADMIN_WS_URL="ws://127.0.0.1:$ADMIN" NETWORK_SEED="$NETWORK_SEED" HAPP_PATH="$HAPP_PATH" DNA_FILE=/public/dna_hash \
        /opt/peercraft/sellers/start.sh
      echo "[peercraft] seller service stopped, restarting in 10 s"; sleep 10
    done ) &
fi

if command -v python3 >/dev/null; then
  ( while true; do
      POSTBOX_DNA_FILE=/public/dna_hash python3 /opt/peercraft/postbox.py
      echo "[peercraft] postbox stopped, restarting in 10 s"; sleep 10
    done ) &
fi

# Watch for a new app release; stop so the container restarts and installs it.
if [ -n "$HAPP_URL" ]; then
  ( while sleep "${RELEASE_CHECK_SECONDS:-900}"; do
      if curl -fsSL -o /tmp/check.happ "$HAPP_URL" && ! cmp -s /tmp/check.happ /data/release.happ; then
        echo "[peercraft] a new app release is out: restarting to install it"
        kill "$CONDUCTOR"; exit 0
      fi
    done ) &
fi

wait -n $CONDUCTOR $GATEWAY $BOOT
