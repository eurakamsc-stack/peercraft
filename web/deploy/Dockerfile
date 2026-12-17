# PeerCraft always-on node + read-only HTTP gateway.
# One container: a Holochain conductor that keeps the marketplace online 24/7,
# and the official Holochain HTTP Gateway that lets the web shop window read
# the public catalogue. Nothing private (files, orders) is ever exposed.
FROM rust:1.90-bookworm AS build
RUN apt-get update && apt-get install -y --no-install-recommends cmake perl golang && rm -rf /var/lib/apt/lists/*
RUN cargo install holochain --version 0.7.2 --locked \
 && cargo install holochain_cli --version 0.7.2 --locked \
 && cargo install holochain_http_gateway --version 0.4.2 --locked

FROM debian:bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates jq procps && rm -rf /var/lib/apt/lists/*
COPY --from=build /usr/local/cargo/bin/holochain /usr/local/cargo/bin/hc /usr/local/cargo/bin/hc-http-gw /usr/local/bin/
COPY conductor-config.yaml entrypoint.sh /opt/peercraft/
RUN chmod +x /opt/peercraft/entrypoint.sh
VOLUME /data
EXPOSE 8090
ENTRYPOINT ["/opt/peercraft/entrypoint.sh"]
