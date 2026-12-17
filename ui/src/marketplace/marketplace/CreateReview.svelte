<script lang="ts">
import type { ActionHash, AgentPubKey, DnaHash, EntryHash, HolochainError, Record } from "@holochain/client";
import { onMount } from "svelte";
import { getClient } from "../../contexts";
import type { Review } from "./types";

const clientStore = getClient();

let rating: number = $state(0);
let comment: string = $state("");

interface Props {
  productHash: ActionHash;
  orderHash: ActionHash;
  reviewCreated?: (reviewHash: ActionHash) => any;
}

let { productHash, orderHash, reviewCreated }: Props = $props();
let isReviewValid = $derived(true && true && comment !== "");

onMount(() => {
  if (productHash === undefined) {
    throw new Error(`The productHash input is required for the CreateReview element`);
  }
  if (orderHash === undefined) {
    throw new Error(`The orderHash input is required for the CreateReview element`);
  }
});

async function createReview() {
  if (!$clientStore.client) return;

  const reviewEntry: Review = {
    product_hash: productHash!,
    order_hash: orderHash!,
    rating: rating!,
    comment: comment!,
  };

  try {
    const record: Record = await $clientStore.client.callZome({
      role_name: "marketplace",
      zome_name: "marketplace",
      fn_name: "create_review",
      payload: reviewEntry,
    });

    if (reviewCreated) reviewCreated(record.signed_action.hashed.hash);
  } catch (e) {
    alert((e as HolochainError).message);
  }
}
</script>

<div>
  <h3>Create Review</h3>

  <div>
    <label for="Rating">Rating</label>
    <input name="Rating" type="range" min="0" bind:value={rating} />
  </div>
  <div>
    <label for="Comment">Comment</label>
    <textarea name="Comment" bind:value={comment} required></textarea>
  </div>

  <button disabled={!isReviewValid} onclick={() => createReview()}>
    Create Review
  </button>
</div>
