<script lang="ts">
  // Shipping profiles (Settings): one place to keep shipping price, countries and
  // preparation days, and to push a change to every listing that uses the profile.
  // Profiles and which listing uses which live on this computer (no network change):
  // localStorage peercraft.shipProfiles and peercraft.shipProfileOf {listing id: profile name}.
  import { b64, isPhysical, item, plain, sameHash, type Api, type Item, type Product, type Store } from "../lib/api";
  import { fill, t } from "../lib/i18n";

  let { api }: { api: Api } = $props();
  type ShipProfile = { name: string; shipping_fiat: string; shipping_hot: string; ships_to: string; processing_days: string };
  const readLS = <T,>(k: string, d: T): T => { try { return JSON.parse(localStorage.getItem(k) || "null") ?? d; } catch { return d; } };
  const writeLS = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };

  let profiles = $state<ShipProfile[]>(readLS("peercraft.shipProfiles", []));
  let useOf = $state<Record<string, string>>(readLS("peercraft.shipProfileOf", {}));
  let store: Item<Store> | null = $state(null);
  let products: Item<Product>[] = $state([]);
  let editing: ShipProfile | null = $state(null);
  let oldName = $state("");
  let busy = $state(false);
  let done = $state("");
  let progress = $state("");

  async function load() {
    const mine = (await api.allStores()).filter(x => sameHash(x.author, api.me())).sort((a, b) => a.time - b.time);
    store = mine[0] ?? null;
    if (store) store = (await api.getStore(store.hash)) ?? store;
    products = store ? (await api.productsForStore(store.hash)).filter(x => isPhysical(x.value)) : [];
  }
  $effect(() => { load(); });

  const using = (name: string) => products.filter(x => useOf[b64(x.hash)] === name);
  const fmt = (pr: ShipProfile) => {
    const cur = store?.value.currency ?? "";
    const price = Number(pr.shipping_fiat || 0) ? `${pr.shipping_fiat} ${cur}` : $t("freeShip");
    return `${price} · ${pr.ships_to.trim() || $t("worldwideW")} · ${fill($t("prepDays"), pr.processing_days || 0)}`;
  };

  function startNew() { editing = { name: "", shipping_fiat: "0", shipping_hot: "0", ships_to: "", processing_days: "3" }; oldName = ""; done = ""; }
  function startEdit(pr: ShipProfile) { editing = { ...pr }; oldName = pr.name; done = ""; }
  const valid = (e: ShipProfile) => !!e.name.trim() && /^\d+(\.\d{1,2})?$/.test(e.shipping_fiat.trim() || "0") && /^\d{0,2}$/.test(e.processing_days.trim());

  async function save(push: boolean) {
    if (!editing || !valid(editing)) return;
    const e: ShipProfile = { ...editing, name: editing.name.trim().slice(0, 40), ships_to: editing.ships_to.toUpperCase() };
    profiles = [...profiles.filter(x => x.name !== oldName && x.name !== e.name), e];
    if (oldName && oldName !== e.name) for (const k of Object.keys(useOf)) if (useOf[k] === oldName) useOf[k] = e.name;
    writeLS("peercraft.shipProfiles", profiles); writeLS("peercraft.shipProfileOf", useOf);
    editing = null;
    if (push) await apply(e, using(e.name));
  }
  function remove(name: string) {
    profiles = profiles.filter(x => x.name !== name);
    for (const k of Object.keys(useOf)) if (useOf[k] === name) delete useOf[k];
    writeLS("peercraft.shipProfiles", profiles); writeLS("peercraft.shipProfileOf", useOf);
  }

  // Writes the profile's shipping into each listing, one by one.
  async function apply(pr: ShipProfile, list: Item<Product>[]) {
    busy = true; done = ""; let ok = 0, failed = 0;
    for (const x of list) {
      progress = fill($t("spUpdating"), ok + failed + 1, list.length);
      try {
        const latest = await api.latestProduct(x.hash);
        const v = latest ? item<Product>(latest).value : x.value;
        const value: Product = {
          ...v,
          ships_to: pr.ships_to.toUpperCase().split(/[^A-Z]+/).filter(c => c.length === 2),
          processing_days: Math.min(90, Math.max(0, Number(pr.processing_days) || 0)),
          shipping_fiat: v.price_fiat ? (pr.shipping_fiat.trim() || "0") : v.shipping_fiat,
        };
        await api.updateProduct(x.hash, latest?.signed_action.hashed.hash ?? x.hash, plain(value));
        useOf[b64(x.hash)] = pr.name; ok++;
      } catch { failed++; }
    }
    writeLS("peercraft.shipProfileOf", useOf);
    progress = ""; busy = false;
    done = fill($t("spUpdated"), ok) + (failed ? " " + fill($t("spFailed"), failed) : "");
    await load();
  }
</script>

<div class="panel">
  <h2>{$t("spTitle")}</h2>
  <p class="muted">{$t("spHelp")}</p>
  {#if !store}<p class="muted small">{$t("bkNoShop")}</p>
  {:else}
    {#each profiles as pr (pr.name)}
      <div class="prof">
        <div><b>{pr.name}</b><span class="muted small">{fmt(pr)}</span><span class="muted small">{fill($t("spUsedBy"), using(pr.name).length)}</span></div>
        <div class="row">
          <button class="ghost" disabled={busy} onclick={() => startEdit(pr)}>{$t("edit")}</button>
          <button class="ghost" disabled={busy || !products.length} onclick={() => confirm(fill($t("spAllConfirm"), products.length)) && apply(pr, products)}>{$t("spUseAll")}</button>
          <button class="link danger" disabled={busy} onclick={() => remove(pr.name)}>{$t("delete")}</button>
        </div>
      </div>
    {/each}
    {#if !profiles.length && !editing}<p class="muted small">{$t("noProfiles")}</p>{/if}
    {#if editing}
      <div class="form">
        <label>{$t("spName")}<input bind:value={editing.name} maxlength="40" placeholder={$t("profileNamePh")} /></label>
        <label>{$t("shippingFiat")} ({store.value.currency})<input bind:value={editing.shipping_fiat} inputmode="decimal" placeholder="0" /></label>
        <label>{$t("shipsTo")}<input bind:value={editing.ships_to} placeholder="CA, US" /></label>
        <label>{$t("processing")}<input bind:value={editing.processing_days} inputmode="numeric" placeholder="3" /></label>
        <div class="row">
          {#if oldName && using(oldName).length}
            <button class="btn" disabled={busy || !valid(editing)} onclick={() => save(true)}>{fill($t("spSaveUpdate"), using(oldName).length)}</button>
            <button class="ghost" disabled={busy || !valid(editing)} onclick={() => save(false)}>{$t("spSaveOnly")}</button>
          {:else}
            <button class="btn" disabled={busy || !valid(editing)} onclick={() => save(false)}>{$t("saveProfile")}</button>
          {/if}
          <button class="ghost" onclick={() => (editing = null)}>{$t("cancel")}</button>
        </div>
      </div>
    {:else}
      <div><button class="ghost" disabled={busy} onclick={startNew}>+ {$t("spNew")}</button></div>
    {/if}
    {#if progress}<p class="muted small">{progress}</p>{/if}
    {#if done}<p class="ok small">✓ {done}</p>{/if}
  {/if}
</div>

<style>
  .panel { display: grid; gap: 12px; max-width: 560px; margin-bottom: 28px; }
  .prof { border: 1px solid var(--line); border-radius: 12px; padding: 12px 14px; display: grid; gap: 8px; }
  .prof > div:first-child { display: grid; gap: 2px; }
  .form { border: 1px solid var(--line); border-radius: 12px; padding: 12px 14px; display: grid; gap: 10px; }
  .row { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; }
  .ok { color: #167a3a; }
  p { margin: 0; }
</style>
