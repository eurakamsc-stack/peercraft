<script lang="ts">
import type { ActionHash, AgentPubKey, DnaHash, EntryHash, HolochainError, Record } from "@holochain/client";
import { onMount } from "svelte";
import { getClient } from "../../contexts";
import type { Product } from "./types";

const clientStore = getClient();

let title: string = $state("");
let description: string = $state("");
let priceHot: string = $state("");
let category: string = $state("");

interface Props {
  storeHash: ActionHash;
  coverImage: string;
  productCreated?: (productHash: ActionHash) => any;
}

let { storeHash, coverImage, productCreated }: Props = $props();
let isProductValid = $derived(true && title !== "" && description !== "" && priceHot !== "" && category !== "");

onMount(() => {
  if (storeHash === undefined) {
    throw new Error(`The storeHash input is required for the CreateProduct element`);
  }
  if (coverImage === undefined) {
    throw new Error(`The coverImage input is required for the CreateProduct element`);
  }
});

async function createProduct() {
  if (!$clientStore.client) return;

  const productEntry: Product = {
    store_hash: storeHash!,
    title: title!,
    description: description!,
    price_hot: priceHot!,
    category: category!,
    cover_image: coverImage!,
  };

  try {
    const record: Record = await $clientStore.client.callZome({
      role_name: "marketplace",
      zome_name: "marketplace",
      fn_name: "create_product",
      payload: productEntry,
    });

    if (productCreated) productCreated(record.signed_action.hashed.hash);
  } catch (e) {
    alert((e as HolochainError).message);
  }
}
</script>

<div>
  <h3>Create Product</h3>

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

  <button disabled={!isProductValid} onclick={() => createProduct()}>
    Create Product
  </button>
</div>
