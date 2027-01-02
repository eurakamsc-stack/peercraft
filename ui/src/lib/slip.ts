// Packing slip: one page to print and put in the parcel. Built as plain text nodes in a hidden
// frame, so nothing a buyer wrote is ever read as code.
export type Slip = {
  shop: string; logo: string; title: string; date: string; to: string; toLabel: string;
  items: { name: string; qty: string; more: string[]; price: string }[];
  /** Faster shipping, gift wrap. */ extra: string[]; gift: string; giftLabel: string; thanks: string; site: string;
};
const CSS = `body{font:14px/1.5 system-ui,sans-serif;color:#111;margin:32px}header{display:flex;gap:16px;align-items:center;border-bottom:2px solid #111;padding-bottom:14px}
header img{width:64px;height:64px;object-fit:cover;border-radius:10px}h1{font-size:22px;margin:0}h2{font-size:13px;margin:22px 0 4px}p{margin:0;white-space:pre-wrap}
.it{display:flex;justify-content:space-between;gap:20px;border-bottom:1px solid #ccc;padding:10px 0;break-inside:avoid}.it small{display:block;color:#444}
.extra{font-weight:700;margin-top:10px}.gift{border:1px solid #111;border-radius:10px;padding:12px 16px;margin-top:22px}footer{margin-top:28px;color:#444;font-size:12px}.pg+.pg{break-before:page}`;

export const printSlip = (s: Slip) => printSlips([s]);
/** Several parcels at once: one page each. */
export function printSlips(all: Slip[]) {
  if (!all.length) return;
  const f = document.createElement("iframe");
  f.setAttribute("aria-hidden", "true");
  f.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0";
  document.body.append(f);
  const w = f.contentWindow!, d = w.document;
  const el = (tag: string, text = "", cls = "") => { const e = d.createElement(tag); if (text) e.textContent = text; if (cls) e.className = cls; return e; };
  d.title = `${all[0].shop} ${all[0].date}`;
  d.head.append(el("style", CSS));
  for (const s of all) {
  const page = el("section", "", "pg");
  d.body.append(page);
  const head = el("header"), names = el("div");
  if (s.logo.startsWith("data:image/")) { const i = d.createElement("img"); i.src = s.logo; head.append(i); }
  names.append(el("h1", s.shop), el("p", `${s.title} · ${s.date}`));
  head.append(names);
  page.append(head);
  if (s.to) page.append(el("h2", s.toLabel), el("p", s.to));
  for (const x of s.items) {
    const row = el("div", "", "it"), what = el("div");
    what.append(el("b", `${x.qty} ${x.name}`), ...x.more.map(m => el("small", m)));
    row.append(what, el("span", x.price));
    page.append(row);
  }
  for (const x of s.extra) page.append(el("p", x, "extra"));
  if (s.gift) { const g = el("div", "", "gift"); g.append(el("b", s.giftLabel), el("p", s.gift)); page.append(g); }
  if (s.thanks) page.append(el("h2", s.shop), el("p", s.thanks));
  page.append(el("footer", s.site));
  }
  w.addEventListener("afterprint", () => setTimeout(() => f.remove(), 500));
  // Give the logo a moment to appear.
  setTimeout(() => { w.focus(); w.print(); }, 150);
}
