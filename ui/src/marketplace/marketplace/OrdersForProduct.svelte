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
import OrderDetail from "./OrderDetail.svelte";
import type { MarketplaceSignal, Order } from "./types";

interface Props {
  productHash: ActionHash;
}

let { productHash }: Props = $props();

const clientStore = getClient();

let hashes: Array<ActionHash> = $state([]);
let loading = $state(false);
let error: HolochainError | undefined = $state(undefined);

async function fetchOrders() {
  loading = true;
  try {
    const links: Array<Link> = await $clientStore.client?.callZome({
      role_name: "marketplace",
      zome_name: "marketplace",
      fn_name: "get_orders_for_product",
      payload: productHash,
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
  if (!(payload.type === "EntryCreated" && payload.app_entry.type === "Order")) return;

  fetchOrders();
}

onMount(async () => {
  if (productHash === undefined) {
    throw new Error(
      `The productHash input is required for the OrdersForProduct element`,
    );
  }

  if ($clientStore.client) {
    await fetchOrders();
    $clientStore.client.on("signal", handleSignal);
  }
});
</script>

{#if loading}
  <progress></progress>
{:else if error}
  <div class="alert">Error fetching orders: ${error.message}.</div>
{:else if hashes.length === 0}
  <div class="alert">No orders found for this product.</div>
{:else}
  <div>
    {#each hashes as hash}
      <OrderDetail orderHash={hash} orderDeleted={fetchOrders} />
    {/each}
  </div>
{/if}
