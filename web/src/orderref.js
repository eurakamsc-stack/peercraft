// The order reference sellers see (Order.web_ref) from the buyer's secret order code: the same
// hash as web_ref() in the coordinator zome (BLAKE2b-256 of the code as a Holochain app entry).
const IV = [0x6a09e667f3bcc908n, 0xbb67ae8584caa73bn, 0x3c6ef372fe94f82bn, 0xa54ff53a5f1d36f1n,
  0x510e527fade682d1n, 0x9b05688c2b3e6c1fn, 0x1f83d9abfb41bd6bn, 0x5be0cd19137e2179n];
const S = ["0123456789abcdef", "ea489fd61c02b753", "b8c052fdae367194", "7931dcbe265a40f8", "905724afe1bc683d", "2c6a0b834d75fe19", "c51fed4a0763928b", "db7ec13950f4862a", "6fe9b308c2d714a5", "a2847615fb9e3cd0"].map(r => [...r].map(c => parseInt(c, 16)));
const M = (1n << 64n) - 1n;
const rot = (x, n) => ((x >> n) | (x << (64n - n))) & M;

export function blake2b256(data) {
  const h = [...IV]; h[0] ^= 0x01010000n ^ 32n;
  const blocks = Math.max(1, Math.ceil(data.length / 128));
  for (let b = 0; b < blocks; b++) {
    const buf = new Uint8Array(128); buf.set(data.subarray(b * 128, b * 128 + 128));
    const dv = new DataView(buf.buffer), m = Array.from({ length: 16 }, (_, i) => dv.getBigUint64(i * 8, true));
    const v = [...h, ...IV], last = b === blocks - 1;
    v[12] ^= BigInt(last ? data.length : (b + 1) * 128);
    if (last) v[14] ^= M;
    const G = (a, b, c, d, x, y) => {
      v[a] = (v[a] + v[b] + x) & M; v[d] = rot(v[d] ^ v[a], 32n); v[c] = (v[c] + v[d]) & M; v[b] = rot(v[b] ^ v[c], 24n);
      v[a] = (v[a] + v[b] + y) & M; v[d] = rot(v[d] ^ v[a], 16n); v[c] = (v[c] + v[d]) & M; v[b] = rot(v[b] ^ v[c], 63n);
    };
    for (let r = 0; r < 12; r++) {
      const s = S[r % 10];
      G(0, 4, 8, 12, m[s[0]], m[s[1]]); G(1, 5, 9, 13, m[s[2]], m[s[3]]); G(2, 6, 10, 14, m[s[4]], m[s[5]]); G(3, 7, 11, 15, m[s[6]], m[s[7]]);
      G(0, 5, 10, 15, m[s[8]], m[s[9]]); G(1, 6, 11, 12, m[s[10]], m[s[11]]); G(2, 7, 8, 13, m[s[12]], m[s[13]]); G(3, 4, 9, 14, m[s[14]], m[s[15]]);
    }
    for (let i = 0; i < 8; i++) h[i] ^= v[i] ^ v[i + 8];
  }
  const out = new Uint8Array(32), od = new DataView(out.buffer);
  for (let i = 0; i < 4; i++) od.setBigUint64(i * 8, h[i], true);
  return out;
}

/** Order code (hex text, 32-128 characters) -> web_ref (64 hex characters). */
export function orderRef(code) {
  const c = new TextEncoder().encode(code), str = s => [0xa0 | s.length, ...new TextEncoder().encode(s)];
  const bytes = Uint8Array.from([0x82, ...str("entry_type"), ...str("App"), ...str("entry"), 0xc4, c.length, ...c]);
  return [...blake2b256(bytes)].map(b => b.toString(16).padStart(2, "0")).join("");
}
