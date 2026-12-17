<script lang="ts">
import type {
  ActionHash,
  AgentPubKey,
  EntryHash,
  HolochainError,
  Link,
  NewEntryAction,
  Record,
} from "@holochain/client";
import { onMount } from "svelte";
import { getClient } from "../../contexts";
import ProductDetail from "./ProductDetail.svelte";
import type { MarketplaceSignal, Product } from "./types";

interface Props {
  storeHash: ActionHash;
}

let { storeHash }: Props = $props();

const clientStore = getClient();

let hashes: Array<ActionHash> = $state([]);
let loading = $state(false);
let error: HolochainError | undefined = $state(undefined);

async function fetchProducts() {
  loading = true;
  try {
    const links: Array<Link> = await $clientStore.client?.callZome({
      role_name: "marketplace",
      zome_name: "marketplace",
      fn_name: "get_products_for_store",
      payload: storeHash,
    });
    hashes = links?.map(l => l.target) || [];
  } catch (e) {
    error = e as HolochainError;
  } finally {
    loading = false;
  }
}

function handleSignal(signal: any) {
  if (signal.type !== "app") return;
  if (signal.value.zome_name !== "marketplace") return;
  const payload = signal.value.payload as MarketplaceSignal;
  if (!(payload.type === "EntryCreated" && payload.app_entry.type === "Product")) return;

  fetchProducts();
}

onMount(async () => {
  if (storeHash === undefined) {
    throw new Error(
      `The storeHash input is required for the ProductsForStore element`,
    );
  }

  if ($clientStore.client) {
    await fetchProducts();
    $clientStore.client.on("signal", handleSignal);
  }
});
</script>

{#if loading}
  <progress></progress>
{:else if error}
  <div class="alert">Error fetching products: ${error.message}.</div>
{:else if hashes.length === 0}
  <div class="alert">No products found for this store.</div>
{:else}
  <div>
    {#each hashes as hash}
      <ProductDetail productHash={hash} productDeleted={fetchProducts} />
    {/each}
  </div>
{/if}
