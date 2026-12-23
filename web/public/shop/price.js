// What a basket from one shop costs. The same file is used by the website (as a plain script) and
// by the app (ui/src/lib/quote.ts), and it must give the same cents as the rules every computer
// checks: dnas/marketplace/zomes/integrity/marketplace/src/order.rs and store.rs.
//
// Order of things: shop sale, then ONE discount (a code, or the best buy-more / buy-together
// offer), then shipping, faster shipping and gift wrap. Minimums always look at the items total
// before any discount.
(function (root) {
  const cents = v => Math.round(Number(v || "0") * 100) || 0;
  const text = c => (c / 100).toFixed(2);
  const off = (c, percent) => Math.floor((c * (100 - (percent || 0)) + 50) / 100);
  const here = (list, country) => !(list || []).length || list.includes(country);

  /** Shop sale percent at this moment for an order shipped to `country` ("" = nothing is shipped). */
  function saleAt(store, country, now) {
    if (!store || !store.sale_percent) return 0;
    now = now || Date.now();
    if (now < (store.sale_from || 0) || (store.sale_until && now > store.sale_until)) return 0;
    return here(store.sale_countries, country || "") ? store.sale_percent : 0;
  }
  /** What a code gives: {code, percent, amount, free_shipping, min_total, problem, starts}, or null. */
  function codeOf(store, code, now) {
    const c = String(code || "").trim().toUpperCase();
    const d = c && store ? (store.discounts || []).find(x => x.code === c) || (store.offers || []).find(x => x.code === c) : null;
    if (!d) return null;
    now = now || Date.now();
    return { code: c, percent: d.percent || 0, amount: d.amount || "", free_shipping: !!d.free_shipping, min_total: d.min_total || "",
      starts: d.starts || 0, problem: d.starts && now < d.starts ? "early" : d.ends && now > d.ends ? "ended" : "" };
  }
  /** Best buy-more percent for this many items and this items total (cents). */
  const bundleFor = (store, units, total) => Math.max(0, ...(store.bundles || [])
    .filter(b => (b.min_items > 0 && units >= b.min_items) || (b.min_amount && total >= cents(b.min_amount))).map(b => b.percent));
  /** Best buy-together percent for this product, given the product ids in the basket. */
  const setFor = (store, id, ids) => Math.max(0, ...(store.sets || [])
    .filter(s => s.products.includes(id) && s.products.every(x => x === id || ids.includes(x))).map(s => s.percent));
  /** Faster shipping choices for this country. */
  const upgradesFor = (store, country) => ((store && store.ship_upgrades) || []).filter(u => here(u.countries, country));
  const shipsFree = (store, total, country) => !!store.free_ship_over && total >= cents(store.free_ship_over) && here(store.free_ship_countries, country);

  /**
   * lines: [{id, unit, qty, physical, shipping}]: product id, price of one item, how many, and the
   * normal shipping price of the line (texts like "12.50").
   * o: {country, pickup, code (from codeOf or the site's web_code), upgrade (name), wrap, now}
   */
  function quote(store, lines, o) {
    o = o || {};
    const country = o.pickup ? "" : o.country || "";
    const rows = lines.map(l => {
      const qty = l.physical ? Math.max(1, l.qty || 1) : 1, items = cents(l.unit) * qty, ship = !!l.physical && !o.pickup;
      return { id: l.id, qty, items, ship, physical: !!l.physical, sale: saleAt(store, ship ? country : "", o.now), normal: ship ? cents(l.shipping) : 0 };
    });
    const sum = f => rows.reduce((a, r) => a + f(r), 0);
    const total = sum(r => r.items), units = sum(r => r.qty), ids = rows.map(r => r.id);
    const free = r => r.ship && shipsFree(store, total, country);
    for (const r of rows) r.after = off(r.items, r.sale);

    // The offers of the shop itself (no code needed).
    const more = bundleFor(store, units, total);
    const auto = rows.map(r => Math.max(more, setFor(store, r.id, ids)));
    const autoPay = rows.reduce((a, r, i) => a + off(r.after, auto[i]) + (free(r) ? 0 : r.normal), 0);

    // The code, when it can be used.
    let code = o.code || null, problem = code ? code.problem || "" : "", codePay = Infinity, shares = rows.map(() => 0);
    if (code && !problem && total < cents(code.min_total)) problem = "small";
    if (code && !problem) {
      const amount = Math.min(cents(code.amount), total);
      if (amount) {
        // Each order carries its part; the cents left over go to the biggest remainders.
        shares = rows.map(r => Math.floor((amount * r.items) / total));
        const rest = rows.map((r, i) => ({ i, r: (amount * r.items) % total })).filter(x => x.r).sort((a, b) => b.r - a.r || a.i - b.i);
        let left = amount - shares.reduce((a, b) => a + b, 0);
        for (const x of rest) if (left-- > 0) shares[x.i]++;
      }
      codePay = rows.reduce((a, r, i) => a + Math.max(0, off(r.after, code.percent) - shares[i]) + (free(r) || code.free_shipping ? 0 : r.normal), 0);
    }
    const useCode = codePay <= autoPay;

    const up = upgradesFor(store, country).find(u => u.name === o.upgrade) || null;
    const wrap = !!o.wrap && !!store.gift_wrap_price;
    let first = true;
    const out = rows.map((r, i) => {
      const percent = useCode ? code.percent : auto[i], share = useCode ? shares[i] : 0;
      const pay = Math.max(0, off(r.after, percent) - share);
      const shipping = !r.ship || free(r) || (useCode && code.free_shipping) ? 0 : r.normal;
      const upgrade = up && r.ship ? (first ? cents(up.price) + cents(up.extra) * (r.qty - 1) : cents(up.extra) * r.qty) : 0;
      const wrapped = wrap && r.physical && first, wrapPrice = wrapped ? cents(store.gift_wrap_price) : 0;
      const faster = !!(up && r.ship);
      if (r.physical) first = false;
      return { id: r.id, sale: r.sale, items: text(r.items), itemsNow: text(pay), shipping: r.ship ? (shipping ? text(shipping) : "0") : "",
        percent: useCode ? code.percent : 0, bundle: useCode ? 0 : percent, amount: share ? text(share) : "",
        upgrade: faster ? up.name : "", upgradePrice: faster ? text(upgrade) : "", wrap: wrapped, wrapPrice: wrapped ? text(wrapPrice) : "",
        total: text(pay + shipping + upgrade + wrapPrice), cents: [pay, shipping, upgrade, wrapPrice] };
    });
    const part = n => out.reduce((a, l) => a + l.cents[n], 0);
    const min = cents(store.min_order);
    return {
      lines: out, units, items: text(total), products: ids,
      sale: Math.max(0, ...rows.map(r => r.sale)),
      /** Everything taken off the items: sale and discount. */
      off: text(total - part(0)), itemsNow: text(part(0)),
      shipping: text(part(1)), freeShipping: rows.some(r => r.ship && r.normal > 0) && part(1) === 0,
      upgrade: text(part(2)), wrap: text(part(3)), wrapped: out.some(l => l.wrap),
      total: text(part(0) + part(1) + part(2) + part(3)),
      code: useCode ? code.code : "", problem,
      /** Percent of the shop's own offer when it is the one used. */
      bundle: useCode ? 0 : Math.max(0, ...auto),
      /** The shop's own offer gives more than the code that was typed. */
      offerWins: !!code && !problem && !useCode,
      belowMin: total < min, toFreeShipping: rows.some(r => r.ship && r.normal > 0) && store.free_ship_over && here(store.free_ship_countries, country) ? text(Math.max(0, cents(store.free_ship_over) - total)) : "",
    };
  }
  root.PcPrice = { quote, saleAt, codeOf, bundleFor, setFor, upgradesFor, cents, text, off };
})(typeof globalThis !== "undefined" ? globalThis : window);
