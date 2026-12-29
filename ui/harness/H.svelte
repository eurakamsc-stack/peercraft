<script lang="ts">
  import Setup from "../src/views/Setup.svelte";
  import { setup } from "../src/lib/setup";
  import { t } from "../src/lib/i18n";
  const q = new URLSearchParams(location.search);
  const me = new Uint8Array(39).fill(7);
  const st = q.get("store");
  if (q.get("ship") === "profile") localStorage.setItem("peercraft.shipProfiles", JSON.stringify([{ name: "Standart kargo", shipping_fiat: "120", shipping_hot: "0", ships_to: "TR, DE", processing_days: "3" }]));
  else localStorage.removeItem("peercraft.shipProfiles");
  localStorage.removeItem("peercraft.setup"); setup.set({});
  const val: any = st ? { name: "Bohem Boncuk", description: q.get("desc") ?? "", wallet_address: "", logo: "", currency: "TRY", card_link: q.get("card") ? "https://peer-craft.com/shop/s/x?pay=card" : "", paypal_me: q.get("pp") ?? "", pickup: "", location: "İstanbul" } : null;
  const item = val ? { hash: me, key: "x", author: me, time: 1, value: val } : null;
  const api: any = { me: () => me, allStores: async () => (item ? [item] : []), getStore: async () => item, latestStoreRecord: async () => null, updateStore: async () => {}, createStore: async () => {} };
  const side = ["dashboard", "listings", "messages", "ordersNav", "nVisibility", "stats", "serviceTitle", "reportsNav", "marketing", "finances", "nApps", "help", "settingsNav"];
</script>
<header class="hd"><b class="lg">peer<span>craft</span></b><div class="sr">{$t("search")}</div></header>
<div class="sh">
  <nav class="sd"><h3>Shop Manager</h3>{#each side as k, i}<div class="it" class:on={i === 0}>{$t(k as any)}</div>{/each}</nav>
  <main class="mn"><Setup {api} go={() => {}} /></main>
</div>
<style>
  .hd { display: flex; align-items: center; gap: 60px; padding: 12px 34px; border-bottom: 1px solid var(--line); }
  .lg { font-size: 26px; letter-spacing: -.04em; } .lg span { color: var(--brand); }
  .sr { flex: 1; max-width: 680px; border: 1.5px solid var(--ink); border-radius: 999px; padding: 10px 18px; color: var(--soft); }
  .sh { display: flex; min-height: calc(100vh - 71px); }
  .sd { width: 290px; background: var(--side); border-right: 1px solid var(--line); padding: 20px 12px; flex: none; }
  .sd h3 { font-size: 24px; margin: 0 12px 16px; letter-spacing: -.03em; }
  .it { padding: 10px 16px; border-radius: 10px; font-size: 16px; } .it.on { background: var(--hover); font-weight: 700; }
  .mn { flex: 1; padding: 30px 48px; }
</style>
