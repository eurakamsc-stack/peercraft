<script lang="ts">
import type { ActionHash, AgentPubKey, DnaHash, EntryHash, HolochainError, Record } from "@holochain/client";
import { decode } from "@msgpack/msgpack";
import { onMount } from "svelte";
import { getClient } from "../../contexts";
import type { Review } from "./types";

const clientStore = getClient();

interface Props {
  reviewHash: ActionHash;
  reviewDeleted: (reviewHash: ActionHash) => any;
}
let { reviewHash, reviewDeleted }: Props = $props();

let loading = $state(false);
let error: HolochainError | undefined = $state();
let record: Record | undefined = $state();
let review: Review | undefined = $state();

async function fetchReview() {
  if (!$clientStore.client) return;

  loading = true;
  try {
    record = await $clientStore.client.callZome({
      role_name: "marketplace",
      zome_name: "marketplace",
      fn_name: "get_review",
      payload: reviewHash,
    });

    if (record) {
      review = decode((record.entry as any).Present.entry) as Review;
    }
  } catch (e) {
    error = e as HolochainError;
  } finally {
    loading = false;
  }
}

async function deleteReview() {
  if (!$clientStore.client) return;

  try {
    await $clientStore.client.callZome({
      role_name: "marketplace",
      zome_name: "marketplace",
      fn_name: "delete_review",
      payload: reviewHash,
    });

    reviewDeleted(reviewHash);
  } catch (e) {
    alert((e as HolochainError).message);
  }
}

onMount(async () => {
  if (reviewHash === undefined) {
    throw new Error(
      `The reviewHash input is required for the ReviewDetail element`,
    );
  }

  if ($clientStore.client) {
    await fetchReview();
  }
});
</script>

{#if loading}
  <progress></progress>
{:else if error}
  <div class="alert">Error fetching the review: {error.message}</div>
{:else}
  <section>
    <div>
      <span><strong>Rating:</strong></span>
      <span>{review?.rating}</span>
    </div>
    <div>
      <span><strong>Comment:</strong></span>
      <span>{review?.comment}</span>
    </div>

    <div>
      <button onclick={() => deleteReview()}>delete</button>
    </div>
  </section>
{/if}
