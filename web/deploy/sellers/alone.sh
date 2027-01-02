#!/bin/sh
# Real site: the seller service in a container of its own (server/docker-compose.yml "sellers"),
# next to the website's node, so it can never use up that node's memory. It needs no conductor
# besides its rooms; only the apps' own hApp, which must be the very same file (same network).
set -e
mkdir -p /data
if [ ! -s /data/release.happ ]; then
  curl -fsSL --retry 5 -o /data/release.happ.new "${HAPP_URL:?}" && mv /data/release.happ.new /data/release.happ
fi
export HAPP_PATH=/data/release.happ
exec "$(dirname "$0")/start.sh"
