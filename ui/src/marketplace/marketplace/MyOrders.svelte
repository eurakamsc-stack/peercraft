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
import type { MarketplaceSignal } from "./types";

interface Props {
  author: AgentPubKey;
}

let { author }: Props = $props();

const clientStore = getClient();

let hashes: Array<ActionHash> = $state([]);
let loading = $state(false);
let error: HolochainError | undefined = $state(undefined);

async function fetchOrders() {
  loading = true;
  try {
    const links: Array<Link> = await client?.callZome({
      role_name: "marketplace",
      zome_name: "marketplace",
      fn_name: "get_my_orders",
      payload: author,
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
  if (payload.app_entry.type !== "Order") return;
  if (author.toString() !== client.myPubKey.toString()) return;
  hashes = [...hashes, payload.action.hashed.hash];
}

onMount(async () => {
  if (!author) {
    throw new Error(`The author input is required for the MyOrders element`);
  }

  if ($clientStore.client) {
    await fetchOrders();
    $clientStore.client.on("signal", handleSignal);
  }
});

let { client } = $derived($clientStore);
$effect(() => {
  if (client) fetchOrders();
});
</script>

{#if loading}
  <progress></progress>
{:else if error}
  <div class="alert">Error fetching the orders: {error.message}.</div>
{:else if !hashes.length}
  <div class="alert">No orders found for this author.</div>
{:else}
  <div>
    {#each hashes as hash}
      <OrderDetail orderHash={hash} orderDeleted={() => fetchOrders()} />
    {/each}
  </div>
{/if}
