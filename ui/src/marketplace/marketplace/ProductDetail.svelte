<script lang="ts">
import type { ActionHash, AgentPubKey, DnaHash, EntryHash, HolochainError, Record } from "@holochain/client";
import { decode } from "@msgpack/msgpack";
import { onMount } from "svelte";
import { getClient } from "../../contexts";
import EditProduct from "./EditProduct.svelte";
import type { Product } from "./types";

const clientStore = getClient();

interface Props {
  productHash: ActionHash;
  productDeleted: (productHash: ActionHash) => any;
}
let { productHash, productDeleted }: Props = $props();

let loading = $state(false);
let editing = $state(false);
let error: HolochainError | undefined = $state();
let record: Record | undefined = $state();
let product: Product | undefined = $state();

async function fetchProduct() {
  if (!$clientStore.client) return;

  loading = true;
  try {
    record = await $clientStore.client.callZome({
      role_name: "marketplace",
      zome_name: "marketplace",
      fn_name: "get_latest_product",
      payload: productHash,
    });

    if (record) {
      product = decode((record.entry as any).Present.entry) as Product;
    }
  } catch (e) {
    error = e as HolochainError;
  } finally {
    loading = false;
  }
}

async function deleteProduct() {
  if (!$clientStore.client) return;

  try {
    await $clientStore.client.callZome({
      role_name: "marketplace",
      zome_name: "marketplace",
      fn_name: "delete_product",
      payload: productHash,
    });

    productDeleted(productHash);
  } catch (e) {
    alert((e as HolochainError).message);
  }
}

onMount(async () => {
  if (productHash === undefined) {
    throw new Error(
      `The productHash input is required for the ProductDetail element`,
    );
  }

  if ($clientStore.client) {
    await fetchProduct();
  }
});
</script>

{#if loading}
  <progress></progress>
{:else if error}
  <div class="alert">Error fetching the product: {error.message}</div>
{:else if record && editing}
  <EditProduct
    originalProductHash={productHash}
    currentRecord={record}
    productUpdated={async () => {
      editing = false;
      await fetchProduct();
    }}
    editCanceled={() => {
      editing = false;
    }}
  />
{:else}
  <section>
    <div>
      <span><strong>Title:</strong></span>
      <span>{product?.title}</span>
    </div>
    <div>
      <span><strong>Description:</strong></span>
      <span>{product?.description}</span>
    </div>
    <div>
      <span><strong>Price Hot:</strong></span>
      <span>{product?.price_hot}</span>
    </div>
    <div>
      <span><strong>Category:</strong></span>
      <span>{product?.category}</span>
    </div>

    <div>
      <button
        disabled={!record}
        onclick={() => {
          editing = true;
        }}
      >edit</button>
      <button onclick={() => deleteProduct()}>delete</button>
    </div>
  </section>
{/if}
