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

  // Older listing forms kept profiles under "peercraft.profiles": merged in here.
  const allProfiles = [...readLS<ShipProfile[]>("peercraft.shipProfiles", []), ...readLS<ShipProfile[]>("peercraft.profiles", [])];
  let profiles = $state<ShipProfile[]>(allProfiles.filter((x, i) => x && x.name && allProfiles.findIndex(y => y.name === x.name) === i));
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
    writeLS("peercraft.shipProfiles", profiles); writeLS("peercraft.shipProfileOf", useOf); writeLS("peercraft.profiles", []);
    editing = null;
    if (push) await apply(e, using(e.name));
  }
  function remove(name: string) {
    profiles = profiles.filter(x => x.name !== name);
    for (const k of Object.keys(useOf)) if (useOf[k] === name) delete useOf[k];
    writeLS("peercraft.shipProfiles", profiles); writeLS("peercraft.shipProfileOf", useOf); writeLS("peercraft.profiles", []);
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
  <div class="hd"><h2>{$t("spTitle")}</h2>{#if store && !editing}<button class="btn" disabled={busy} onclick={startNew}>+ {$t("spNew")}</button>{/if}</div>
  <p class="muted">{$t("spHelp")}</p>
  {#if !store}<p class="muted small">{$t("bkNoShop")}</p>
  {:else}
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
    {/if}
    {#if profiles.length}
      <div class="scroll"><table>
        <thead><tr><th>{$t("spName")}</th><th>{$t("spCost")}</th><th>{$t("shipsTo")}</th><th>{$t("processing")}</th><th>{$t("spActive")}</th><th></th></tr></thead>
        <tbody>
          {#each profiles as pr (pr.name)}
            <tr>
              <td><b>{pr.name}</b></td>
              <td>{Number(pr.shipping_fiat || 0) ? `${pr.shipping_fiat} ${store.value.currency}` : $t("freeShip")}</td>
              <td>{pr.ships_to.trim() || $t("worldwideW")}</td>
              <td>{fill($t("prepDays"), pr.processing_days || 0)}</td>
              <td>{using(pr.name).length}</td>
              <td class="acts">
                <button class="ic" title={$t("edit")} aria-label={$t("edit")} disabled={busy} onclick={() => startEdit(pr)}>✎</button>
                <button class="ic" title={$t("spCopy")} aria-label={$t("spCopy")} disabled={busy} onclick={() => { editing = { ...pr, name: `${pr.name} (2)`.slice(0, 40) }; oldName = ""; }}>⧉</button>
                <button class="ic" title={$t("delete")} aria-label={$t("delete")} disabled={busy} onclick={() => remove(pr.name)}>🗑</button>
                <button class="link" disabled={busy || !products.length} onclick={() => confirm(fill($t("spAllConfirm"), products.length)) && apply(pr, products)}>{$t("spUseAll")}</button>
              </td>
            </tr>
          {/each}
        </tbody>
      </table></div>
    {:else if !editing}<div class="emptyp">{$t("noProfiles")}</div>{/if}
    {#if progress}<p class="muted small">{progress}</p>{/if}
    {#if done}<p class="ok small">✓ {done}</p>{/if}
  {/if}
</div>

<style>
  .panel { display: grid; gap: 12px; max-width: 980px; margin-bottom: 28px; }
  .hd { display: flex; justify-content: space-between; align-items: center; gap: 12px; }
  .hd h2 { margin: 0; }
  .scroll { overflow-x: auto; }
  table { width: 100%; border-collapse: collapse; }
  th, td { text-align: left; padding: 12px 8px; border-bottom: 1px solid var(--line); vertical-align: middle; }
  th { font-size: 14px; color: var(--soft); font-weight: 600; }
  .acts { white-space: nowrap; display: flex; gap: 4px; align-items: center; }
  .ic { border: 0; background: none; color: var(--ink); cursor: pointer; font-size: 18px; padding: 4px 6px; border-radius: 8px; }
  .ic:hover { background: var(--hover); }
  .link { all: unset; cursor: pointer; text-decoration: underline; font-size: 14px; margin-left: 6px; }
  .emptyp { border: 1px dashed var(--line); border-radius: 12px; padding: 16px; color: var(--soft); }
  .form { max-width: none; }
  .form { border: 1px solid var(--line); border-radius: 12px; padding: 12px 14px; display: grid; gap: 10px; }
  .row { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; }
  .ok { color: #167a3a; }
  p { margin: 0; }
</style>
