<script lang="ts">
import type {
  ActionHash,
  AgentPubKey,
  EntryHash,
  ExternalHash,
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
  agent: AgentPubKey;
}

let { agent }: Props = $props();

const clientStore = getClient();

let hashes: Array<ActionHash> = $state([]);
let loading = $state(false);
let error: HolochainError | undefined = $state(undefined);

function handleSignal(signal: any) {
  if (signal.type !== "app") return;
  if (signal.value.zome_name !== "marketplace") return;

  const payload = signal.value.payload as MarketplaceSignal;
  if (payload.type !== "LinkCreated") return;
  if (payload.link_type !== "AgentToOrders") return;

  hashes = [...hashes, payload.action.hashed.content.target_address];
}

async function fetchLinks() {
  loading = true;
  try {
    const links: Array<Link> = await $clientStore.client?.callZome({
      role_name: "marketplace",
      zome_name: "marketplace",
      fn_name: "get_orders_for_agent",
      payload: agent,
    });
    hashes = links?.map(l => l.target) || [];
  } catch (e) {
    error = e as HolochainError;
  } finally {
    loading = false;
  }
}

onMount(async () => {
  if (!agent) {
    throw new Error(
      `The agent input is required for the OrdersForAgent element`,
    );
  }

  if ($clientStore.client) {
    await fetchLinks();
    $clientStore.client.on("signal", handleSignal);
  }
});
</script>

{#if loading}
  <progress></progress>
{:else if error}
  <div class="alert">Error fetching orders: {error.message}.</div>
{:else if hashes.length === 0}
  <div class="alert">No orders found for this agent.</div>
{:else}
  <div>
    {#each hashes as hash}
      <OrderDetail orderHash={hash} orderDeleted={() => fetchLinks()} />
    {/each}
  </div>
{/if}
