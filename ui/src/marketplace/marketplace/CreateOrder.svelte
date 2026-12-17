<script lang="ts">
import type { ActionHash, AgentPubKey, DnaHash, EntryHash, HolochainError, Record } from "@holochain/client";
import { onMount } from "svelte";
import { getClient } from "../../contexts";
import type { Order } from "./types";

const clientStore = getClient();

let priceHot: string = $state("");
let buyerWallet: string = $state("");
let txHash: string = $state("");

interface Props {
  productHash: ActionHash;
  seller: AgentPubKey;
  orderCreated?: (orderHash: ActionHash) => any;
}

let { productHash, seller, orderCreated }: Props = $props();
let isOrderValid = $derived(true && priceHot !== "" && buyerWallet !== "" && txHash !== "");

onMount(() => {
  if (productHash === undefined) {
    throw new Error(`The productHash input is required for the CreateOrder element`);
  }
  if (seller === undefined) {
    throw new Error(`The seller input is required for the CreateOrder element`);
  }
});

async function createOrder() {
  if (!$clientStore.client) return;

  const orderEntry: Order = {
    product_hash: productHash!,
    seller: seller!,
    price_hot: priceHot!,
    buyer_wallet: buyerWallet!,
    tx_hash: txHash!,
  };

  try {
    const record: Record = await $clientStore.client.callZome({
      role_name: "marketplace",
      zome_name: "marketplace",
      fn_name: "create_order",
      payload: orderEntry,
    });

    if (orderCreated) orderCreated(record.signed_action.hashed.hash);
  } catch (e) {
    alert((e as HolochainError).message);
  }
}
</script>

<div>
  <h3>Create Order</h3>

  <div>
    <label for="Price Hot">Price Hot</label>
    <input name="Price Hot" bind:value={priceHot} required />
  </div>
  <div>
    <label for="Buyer Wallet">Buyer Wallet</label>
    <input name="Buyer Wallet" bind:value={buyerWallet} required />
  </div>
  <div>
    <label for="Tx Hash">Tx Hash</label>
    <input name="Tx Hash" bind:value={txHash} required />
  </div>

  <button disabled={!isOrderValid} onclick={() => createOrder()}>
    Create Order
  </button>
</div>
