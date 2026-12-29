<script lang="ts">
  // Stand-in for "today" screenshots: the real Shop Manager pages with a fake api.
  import MyShop from "../src/views/MyShop.svelte";
  import Dashboard from "../src/views/Dashboard.svelte";
  import { t } from "../src/lib/i18n";
  import { carryDone } from "../src/lib/carry";
  carryDone.set(true);
  const q = new URLSearchParams(location.search);
  const v = q.get("v") || "listing";
  const me = new Uint8Array(39).fill(7);
  localStorage.setItem("peercraft.setup", JSON.stringify({ state: "done", hidden: true }));
  localStorage.setItem("peercraft.lastBackup", String(Date.now()));
  if (v === "listing") sessionStorage.setItem("peercraft.newListing", "1");
  localStorage.setItem("peercraft.shipProfiles", JSON.stringify([{ name: "Standart kargo", shipping_fiat: "120", shipping_hot: "0", ships_to: "TR", processing_days: "3" }]));
  const val: any = { name: "Bohem Boncuk", description: "El yapımı doğal taş takılar", wallet_address: "", logo: "", currency: "TRY", card_link: "https://peer-craft.com/shop/s/x?pay=card", paypal_me: "", pickup: "", location: "İstanbul", sections: [] };
  const store = { hash: me, key: "x", author: me, time: 1, value: val };
  const prod = (n: number, title: string) => ({ hash: new Uint8Array(39).fill(n), key: "p" + n, author: me, time: 1, value: { title, description: "", price_fiat: "450", price_hot: "", cover_image: "", images: [], category: "jewelry", store_hash: me, stock: 4, shipping_fiat: "0", processing_days: 3, ships_to: "TR", more: "" } });
  const products: any[] = [prod(1, "Ametist kolye"), prod(2, "Ay taşı küpe"), prod(3, "Turkuaz bileklik")];
  products[0].value.kind = "physical"; products[1].value.kind = "physical"; products[1].value.stock = 0; products[2].value.kind = "physical"; products[2].value.stock = 1;
  const other = new Uint8Array(39).fill(3);
  const base: any = { me: () => me, allStores: async () => [store], getStore: async () => store, productsForStore: async () => products, latestStoreRecord: async () => null, latestProduct: async () => null, isDelivered: async () => false, fileInfo: async () => null, media: async () => null, myMessages: async () => [{ from: other, hash: new Uint8Array(39).fill(4) }, { from: other, hash: new Uint8Array(39).fill(5) }], createProduct: async (v: any) => { console.log("CREATE " + JSON.stringify({ ...v, cover_image: (v.cover_image || "").slice(0, 15), images: v.images?.length, more: (v.more || "").slice(0, 80) })); return { hash: new Uint8Array(39).fill(9) }; } };
  const api: any = new Proxy(base, { get: (o, k: string) => k in o ? o[k] : async () => [] });
  // Same order as the Shop Manager menu in App.svelte (6 items, the rest under "More").
  const side = ["dashboard", "listings", "ordersNav", "messages", "finances", "settingsNav", "nMore"];
</script>
<header class="hd"><b class="lg">peer<span>craft</span></b><div class="sr">{$t("search")}</div></header>
<div class="sh">
  <nav class="sd"><h3>Shop Manager</h3>{#each side as k, i}<div class="it" class:mo={k === "nMore"} class:on={(v === "dash" && i === 0) || (v === "listing" && i === 1)}>{$t(k as any)}</div>{/each}</nav>
  <main class="mn">
    {#if v === "dash"}<Dashboard {api} go={() => {}} />{:else}<MyShop {api} filter="" editShop={() => {}} nav={() => {}} saved={() => {}} />{/if}
  </main>
</div>
<style>
  .hd { display: flex; align-items: center; gap: 60px; padding: 12px 34px; border-bottom: 1px solid var(--line); }
  .lg { font-size: 26px; letter-spacing: -.04em; } .lg span { color: var(--brand); }
  .sr { flex: 1; max-width: 680px; border: 1.5px solid var(--ink); border-radius: 999px; padding: 10px 18px; color: var(--soft); }
  .sh { display: flex; min-height: calc(100vh - 71px); }
  .sd { width: 290px; background: var(--side); border-right: 1px solid var(--line); padding: 20px 12px; flex: none; }
  .sd h3 { font-size: 24px; margin: 0 12px 16px; letter-spacing: -.03em; }
  .it { padding: 10px 16px; border-radius: 10px; font-size: 16px; } .it.on { background: var(--hover); font-weight: 700; } .it.mo { color: var(--soft); border-top: 1px solid var(--line); border-radius: 0; margin-top: 6px; }
  .mn { flex: 1; padding: 30px 48px; min-width: 0; }
</style>
