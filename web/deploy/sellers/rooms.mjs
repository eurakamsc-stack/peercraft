// Holochain conductors ("rooms") that hold browser sellers' agents.
//
// One conductor can hold at most 48 agent keys (Holochain 0.7.3, in-process keystore): the 49th
// breaks the keystore connection and then no agent in that conductor can sign until it restarts.
// So sellers never go into the website node's own conductor; each room is a conductor of its own,
// started by this service, with at most ROOM_SIZE sellers. All rooms join the same PeerCraft network.
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { AdminWebsocket } from "@holochain/client";

const env = process.env;
export const ROOM_SIZE = Math.min(40, Number(env.SELLER_ROOM_SIZE || 40));
const HOLOCHAIN = env.HOLOCHAIN_BIN || "holochain";
const BOOTSTRAP_URL = env.BOOTSTRAP_URL || "https://node.peer-craft.com";
const RELAY_URL = env.RELAY_URL || BOOTSTRAP_URL;
const PASS = env.CONDUCTOR_PASSPHRASE || "";
const BASE_PORT = Number(env.SELLER_ROOM_PORT || 4500);
const PLAIN = /^http:/.test(RELAY_URL); // local tests only
export const ORIGIN_TAG = "peercraft-seller-host";
const log = (...a) => console.log("[rooms]", ...a);

function config(dir, port) {
  return `admin_interfaces:
- driver:
    type: websocket
    port: ${port}
    danger_bind_addr: 127.0.0.1
    allowed_origins: '${ORIGIN_TAG}'
network:
  bootstrap_url: "${BOOTSTRAP_URL}"
  relay_url: "${RELAY_URL}"
${PLAIN ? "  advanced:\n    irohTransport:\n      relayAllowPlainText: true\n" : ""}data_root_path: "${dir}/holochain"
keystore:
  type: lair_server_in_proc
  lair_root: "${dir}/holochain/ks"
# Questions from newly installed apps answered at once; the rest is silently ignored (default: 5 on a small server).
db_max_readers: 32
incoming_request_concurrency_limit: 28
`;
}

export class Room {
  constructor(n, root) {
    this.n = n; this.dir = path.join(root, "rooms", String(n)); this.port = BASE_PORT + n;
    this.admin = undefined; this.appPort = undefined; this.proc = undefined; this.ready = undefined; this.broken = false;
  }
  start() {
    if (this.ready) return this.ready;
    this.ready = (async () => {
      fs.mkdirSync(path.join(this.dir, "holochain"), { recursive: true });
      const cfg = path.join(this.dir, "conductor-config.yaml");
      fs.writeFileSync(cfg, config(this.dir, this.port));
      const p = spawn(HOLOCHAIN, ["--piped", "-c", cfg], { stdio: ["pipe", "pipe", "pipe"], env: { ...env, RUST_LOG: env.ROOM_LOG || "warn" } });
      p.stdin.end(PASS + "\n");
      let out = "";
      const lines = d => { out += d; if (out.length > 20000) out = out.slice(-5000); if (/lair connection recv loop ended/.test(d)) this.keystoreDown(); };
      p.stdout.on("data", lines); p.stderr.on("data", lines);
      p.on("exit", code => { log(`room ${this.n} conductor stopped (${code})`); this.reset(); });
      this.proc = p;
      for (let i = 0; i < 120; i++) {
        if (/Conductor ready/.test(out)) break;
        if (p.exitCode !== null) throw new Error("conductor did not start: " + out.slice(-500));
        await new Promise(r => setTimeout(r, 500));
      }
      await this.adminWs();
      log(`room ${this.n} ready on admin port ${this.port}`);
      return this;
    })().catch(e => { this.ready = undefined; throw e; });
    return this.ready;
  }
  /** The keystore connection broke: every call in this room would fail, so restart it. */
  keystoreDown() {
    if (this.broken) return;
    this.broken = true;
    log(`room ${this.n}: keystore connection lost, restarting the conductor`);
    try { this.proc?.kill("SIGTERM"); } catch {}
  }
  reset() {
    this.admin = undefined; this.appPort = undefined; this.proc = undefined; this.ready = undefined; this.broken = false;
    this.onReset?.();
  }
  async adminWs() {
    if (this.admin) return this.admin;
    const a = await AdminWebsocket.connect({ url: new URL(`ws://127.0.0.1:${this.port}`), wsClientOptions: { origin: ORIGIN_TAG }, defaultTimeoutMs: 120_000 });
    a.client.socket.addEventListener?.("close", () => { if (this.admin === a) this.admin = undefined; });
    return (this.admin = a);
  }
  /** Runs f with this room's admin connection (started if needed); a dropped connection is opened once more. */
  async call(f) {
    await this.start();
    try { return await f(await this.adminWs()); }
    catch (e) {
      if (!/closed|abort|broken pipe|ECONNRESET|socket/i.test(String(e?.message ?? e))) throw e;
      try { this.admin?.client?.close?.(); } catch {}
      this.admin = undefined;
      await this.start();
      return f(await this.adminWs());
    }
  }
  async appInterface() {
    if (this.appPort) return this.appPort;
    const list = await this.call(a => a.listAppInterfaces());
    const mine = list.find(i => i.allowed_origins === ORIGIN_TAG && !i.installed_app_id);
    this.appPort = mine ? mine.port : (await this.call(a => a.attachAppInterface({ allowed_origins: ORIGIN_TAG }))).port;
    return this.appPort;
  }
  stop() { try { this.proc?.kill("SIGTERM"); } catch {} }
}
