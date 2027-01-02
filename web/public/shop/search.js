// @ts-nocheck
// Product search, the same on the website's shop page (<script>) and in the app (ui/src/lib/search.ts).
// Every word of the search must be found in the listing, in any order; the best match comes first.
// A word that no listing has is read as a typing mistake ("neckalce" finds "necklace").
// Test: node web/tools/search-tests/search.mjs
(root => {
  const LETTERS = { "ı": "i", "ß": "ss", "œ": "oe", "æ": "ae", "ø": "o", "ł": "l", "đ": "d" };
  /** Lower case without accents: "kolye" finds "Kolye", "ceramique" finds "céramique". */
  const fold = s => String(s ?? "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[ıßœæøłđ]/g, c => LETTERS[c]);
  const words = s => fold(s).replace(/['’]/g, " ").match(/[\p{L}\p{N}]+/gu) || [];
  // Small words that say nothing about the product. Left out when other words remain.
  const SMALL = new Set("a an the of for and or with in on to by from de du des la le les et pour avec un une ve ile icin bir der die das und mit el los las y con para di il da do e".split(" "));
  // Written without spaces between words: a part of a "word" is enough.
  const CJK = /[\u3040-\u30ff\u3400-\u9fff]/;
  // Where a word is found counts: the title most, the description least.
  const WEIGHT = { title: 10, tags: 6, kind: 4, shop: 4, text: 1 };

  /** One letter wrong, missing, extra, or two swapped = 1. Stops above max. */
  function distance(a, b, max) {
    if (Math.abs(a.length - b.length) > max) return max + 1;
    let p2 = [], p = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
      const c = [i]; let low = i;
      for (let j = 1; j <= b.length; j++) {
        c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
        if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) c[j] = Math.min(c[j], p2[j - 2] + 1);
        low = Math.min(low, c[j]);
      }
      if (low > max) return max + 1;
      p2 = p; p = c;
    }
    return p[b.length];
  }
  const allowed = w => (w.length >= 8 ? 2 : w.length >= 4 && !/\d/.test(w) ? 1 : 0);
  /** Plural and singular meet: rings/ring, boxes/box, kolyeler/kolye. */
  const stem = w => (w.length > 5 && /l[ae]r$/.test(w) ? w.slice(0, -3) : w.length > 4 && /(s|x|z|ch|sh)es$/.test(w) ? w.slice(0, -2) : w.length > 3 && /[^s]s$/.test(w) ? w.slice(0, -1) : w);
  /** How well a listing's word answers a searched word: 0 (not at all) to 1 (the same). */
  function hit(q, qs, w) {
    if (w === q) return 1;
    if (stem(w) === qs) return 0.95;
    if (w.startsWith(q)) return q.length > 1 ? 0.7 : 0.3;
    return (q.length >= 5 || CJK.test(q)) && w.includes(q) ? 0.4 : 0;
  }

  /**
   * list: the listings; fieldsOf(x): { title, tags, kind, shop, text } (texts); q: what was typed.
   * Gives [{ x, score }] best first (listings that match equally well keep their order).
   */
  function search(list, q, fieldsOf) {
    const typed = words(q), full = typed.join(" ");
    const kept = typed.filter(w => !SMALL.has(w) && (w.length > 1 || CJK.test(w))), qw = [...new Set(kept.length ? kept : typed)].slice(0, 12);
    if (!qw.length) return q.trim() ? [] : list.map(x => ({ x, score: 0 }));
    const docs = list.map(x => {
      const f = fieldsOf(x), d = {};
      for (const k in WEIGHT) d[k] = [...new Set(words(f[k]))];
      d.line = words(f.title).join(" ");
      return d;
    });
    const scores = qw.map(w => {
      const qs = stem(w);
      const exact = docs.map(d => {
        let s = 0;
        for (const k in WEIGHT) { let b = 0; for (const x of d[k]) { const h = hit(w, qs, x); if (h > b) { b = h; if (b === 1) break; } } s += b * WEIGHT[k]; }
        return s;
      });
      const max = allowed(w);
      if (!max || exact.some(Boolean)) return exact;
      const near = new Map();
      return docs.map(d => {
        let s = 0;
        for (const k of ["title", "tags", "kind", "shop"]) {
          let b = 0;
          for (const x of d[k]) {
            if (!near.has(x)) { const n = x[0] === w[0] || max > 1 || w[1] === x[0] ? Math.min(distance(w, x, max), distance(qs, stem(x), max)) : max + 1; near.set(x, n > max ? 0 : 0.6 / n); }
            b = Math.max(b, near.get(x));
          }
          s += b * WEIGHT[k];
        }
        return s;
      });
    });
    const out = [];
    docs.forEach((d, i) => {
      let s = 0;
      for (const col of scores) { if (!col[i]) return; s += col[i]; }
      if (qw.length > 1 && d.line.includes(full)) s += 10;
      if (d.line.startsWith(full)) s += 3;
      out.push({ x: list[i], score: s });
    });
    return out.sort((a, b) => b.score - a.score);
  }
  root.PCSearch = { search, fold, distance };
})(globalThis);
