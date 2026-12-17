<script lang="ts">
import type { ActionHash, AgentPubKey, DnaHash, EntryHash, HolochainError, Record } from "@holochain/client";
import { decode } from "@msgpack/msgpack";
import { onMount } from "svelte";
import { getClient } from "../../contexts";
import type { Product } from "./types";

const clientStore = getClient();

interface Props {
  currentRecord: Record;
  originalProductHash: ActionHash;
  productUpdated: (productHash: ActionHash) => any;
  editCanceled: () => any;
}

let { currentRecord, originalProductHash, productUpdated, editCanceled }: Props = $props();

let currentProduct: Product = decode((currentRecord.entry as any).Present.entry) as Product;

let title: string | undefined = $state(currentProduct.title);
let description: string | undefined = $state(currentProduct.description);
let priceHot: string | undefined = $state(currentProduct.price_hot);
let category: string | undefined = $state(currentProduct.category);

let isProductValid = $derived(true && title !== "" && description !== "" && priceHot !== "" && category !== "");

onMount(() => {
  if (!currentRecord) {
    throw new Error(`The currentRecord input is required for the EditProduct element`);
  }
  if (!originalProductHash) {
    throw new Error(`The originalProductHash input is required for the EditProduct element`);
  }
});

async function updateProduct() {
  if (!$clientStore.client) return;

  const product: Product = {
    title: title!,
    description: description!,
    price_hot: priceHot!,
    category: category!,
    store_hash: currentProduct.store_hash,
    cover_image: currentProduct.cover_image,
  };

  try {
    const updateRecord: Record = await $clientStore.client.callZome({
      role_name: "marketplace",
      zome_name: "marketplace",
      fn_name: "update_product",
      payload: {
        original_product_hash: originalProductHash,
        previous_product_hash: currentRecord.signed_action.hashed.hash,
        updated_product: product,
      },
    });

    productUpdated(updateRecord.signed_action.hashed.hash);
  } catch (e) {
    alert((e as HolochainError).message);
  }
}
</script>

<section>
  <div>
    <label for="Title">Title</label>
    <input name="Title" bind:value={title} required />
  </div>
  <div>
    <label for="Description">Description</label>
    <textarea name="Description" bind:value={description} required></textarea>
  </div>
  <div>
    <label for="Price Hot">Price Hot</label>
    <input name="Price Hot" bind:value={priceHot} required />
  </div>
  <div>
    <label for="Category">Category</label>
    <input name="Category" bind:value={category} required />
  </div>

  <div>
    <button onclick={() => editCanceled()}>Cancel</button>
    <button disabled={!isProductValid} onclick={() => updateProduct()}>
      Edit Product
    </button>
  </div>
</section>
