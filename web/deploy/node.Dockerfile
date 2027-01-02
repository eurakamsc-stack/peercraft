# PeerCraft always-on node image (built by .github/workflows/node-image.yaml).
# Build context: the repository root. Builds the hApp from source, so the image
# always matches the zomes on main.
FROM rust:1-bookworm AS tools
RUN apt-get update && apt-get install -y --no-install-recommends cmake perl golang && rm -rf /var/lib/apt/lists/*
RUN cargo install holochain --version 0.7.3 --locked \
 && cargo install holochain_cli --version 0.7.3 --locked \
 && cargo install holochain_http_gateway --version 0.4.2 --locked \
 && cargo install kitsune2_bootstrap_srv --version 0.5.4 --locked

FROM tools AS happ
RUN rustup target add wasm32-unknown-unknown
WORKDIR /src
COPY Cargo.toml Cargo.lock ./
COPY dnas dnas
COPY workdir/happ.yaml workdir/happ.yaml
RUN RUSTFLAGS='--cfg getrandom_backend="custom"' cargo build --release --target wasm32-unknown-unknown \
 && hc app pack workdir --recursive

FROM tools AS swap
WORKDIR /swap
COPY web/deploy/swap-coordinators ./
RUN cargo build --release --locked

# Test node only (SELLER_HOST=1): the browser seller service and the browser build of the app.
FROM node:22-bookworm-slim AS sellers
WORKDIR /src
COPY package.json package-lock.json ./
COPY ui/package.json ui/package.json
RUN npm ci --workspace ui --include-workspace-root=false --ignore-scripts --no-audit --no-fund
COPY ui ui
COPY web/src/guardwords.js web/src/guardwords.js
COPY web/public/attrs.json web/public/subcats.json web/public/
COPY web/public/brand/peercraft-logo.svg web/public/brand/
COPY web/public/shop/price.js web/public/shop/search.js web/public/shop/
RUN cd ui && VITE_TARGET=web npx vite build
COPY web/deploy/sellers/package.json web/deploy/sellers/package-lock.json /sellers/
RUN cd /sellers && npm ci --omit=dev --no-audit --no-fund
COPY web/deploy/sellers/server.mjs web/deploy/sellers/rooms.mjs web/deploy/sellers/start.sh web/deploy/sellers/alone.sh /sellers/
RUN cp -r /src/ui/dist-web /sellers/ui && chmod +x /sellers/start.sh /sellers/alone.sh

FROM debian:bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates curl jq procps python3 && rm -rf /var/lib/apt/lists/*
COPY --from=tools /usr/local/cargo/bin/holochain /usr/local/cargo/bin/hc /usr/local/cargo/bin/hc-http-gw /usr/local/cargo/bin/kitsune2-bootstrap-srv /usr/local/bin/
COPY --from=happ /src/workdir/peercraft.happ /happ/peercraft.happ
COPY --from=swap /swap/target/release/swap-coordinators /usr/local/bin/
# The release tag whose data rules (integrity zome) this image's zomes share, or empty
# (node-image.yaml checks it with git). Only then does the node swap in this image's functions.
ARG SWAP_FOR=""
RUN printf '%s' "$SWAP_FOR" > /happ/swap-for
COPY web/deploy/conductor-config.yaml web/deploy/entrypoint.sh web/deploy/postbox.py web/deploy/carry-proofs.py /opt/peercraft/
RUN chmod +x /opt/peercraft/entrypoint.sh
COPY --from=sellers /usr/local/bin/node /usr/local/bin/node
COPY --from=sellers /sellers /opt/peercraft/sellers
VOLUME /data
EXPOSE 8090
ENTRYPOINT ["/opt/peercraft/entrypoint.sh"]
