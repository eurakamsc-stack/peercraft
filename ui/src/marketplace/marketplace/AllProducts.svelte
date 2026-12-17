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
import type { MarketplaceSignal } from "./types";

const clientStore = getClient();

let hashes: Array<ActionHash> = $state([]);
let loading = $state(false);
let error: HolochainError | undefined = $state(undefined);

async function fetchProducts() {
  loading = true;
  try {
    const links: Array<Link> = await client?.callZome({
      role_name: "marketplace",
      zome_name: "marketplace",
      fn_name: "get_all_products",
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
  if (payload.type !== "EntryCreated") return;
  if (payload.app_entry.type !== "Product") return;
  hashes = [...hashes, payload.action.hashed.hash];
}

onMount(async () => {
  if ($clientStore.client) {
    await fetchProducts();
    $clientStore.client.on("signal", handleSignal);
  }
});

let { client } = $derived($clientStore);
$effect(() => {
  if (client) fetchProducts();
});
</script>

{#if loading}
  <progress></progress>
{:else if error}
  <div class="alert">Error fetching the products: {error.message}.</div>
{:else if !hashes.length}
  <div class="alert">No products found.</div>
{:else}
  <div>
    {#each hashes as hash}
      <ProductDetail
        productHash={hash}
        productDeleted={() => fetchProducts()}
      />
    {/each}
  </div>
{/if}
