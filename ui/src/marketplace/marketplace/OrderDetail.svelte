<script lang="ts">
import type { ActionHash, AgentPubKey, DnaHash, EntryHash, HolochainError, Record } from "@holochain/client";
import { decode } from "@msgpack/msgpack";
import { onMount } from "svelte";
import { getClient } from "../../contexts";
import type { Order } from "./types";

const clientStore = getClient();

interface Props {
  orderHash: ActionHash;
  orderDeleted: (orderHash: ActionHash) => any;
}
let { orderHash, orderDeleted }: Props = $props();

let loading = $state(false);
let error: HolochainError | undefined = $state();
let record: Record | undefined = $state();
let order: Order | undefined = $state();

async function fetchOrder() {
  if (!$clientStore.client) return;

  loading = true;
  try {
    record = await $clientStore.client.callZome({
      role_name: "marketplace",
      zome_name: "marketplace",
      fn_name: "get_order",
      payload: orderHash,
    });

    if (record) {
      order = decode((record.entry as any).Present.entry) as Order;
    }
  } catch (e) {
    error = e as HolochainError;
  } finally {
    loading = false;
  }
}

onMount(async () => {
  if (orderHash === undefined) {
    throw new Error(
      `The orderHash input is required for the OrderDetail element`,
    );
  }

  if ($clientStore.client) {
    await fetchOrder();
  }
});
</script>

{#if loading}
  <progress></progress>
{:else if error}
  <div class="alert">Error fetching the order: {error.message}</div>
{:else}
  <section>
    <div>
      <span><strong>Price Hot:</strong></span>
      <span>{order?.price_hot}</span>
    </div>
    <div>
      <span><strong>Buyer Wallet:</strong></span>
      <span>{order?.buyer_wallet}</span>
    </div>
    <div>
      <span><strong>Tx Hash:</strong></span>
      <span>{order?.tx_hash}</span>
    </div>

    <div></div>
  </section>
{/if}
