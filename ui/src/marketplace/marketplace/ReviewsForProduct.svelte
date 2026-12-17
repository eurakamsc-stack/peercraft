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
import ReviewDetail from "./ReviewDetail.svelte";
import type { MarketplaceSignal, Review } from "./types";

interface Props {
  productHash: ActionHash;
}

let { productHash }: Props = $props();

const clientStore = getClient();

let hashes: Array<ActionHash> = $state([]);
let loading = $state(false);
let error: HolochainError | undefined = $state(undefined);

async function fetchReviews() {
  loading = true;
  try {
    const links: Array<Link> = await $clientStore.client?.callZome({
      role_name: "marketplace",
      zome_name: "marketplace",
      fn_name: "get_reviews_for_product",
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
  if (!(payload.type === "EntryCreated" && payload.app_entry.type === "Review")) return;

  fetchReviews();
}

onMount(async () => {
  if (productHash === undefined) {
    throw new Error(
      `The productHash input is required for the ReviewsForProduct element`,
    );
  }

  if ($clientStore.client) {
    await fetchReviews();
    $clientStore.client.on("signal", handleSignal);
  }
});
</script>

{#if loading}
  <progress></progress>
{:else if error}
  <div class="alert">Error fetching reviews: ${error.message}.</div>
{:else if hashes.length === 0}
  <div class="alert">No reviews found for this product.</div>
{:else}
  <div>
    {#each hashes as hash}
      <ReviewDetail reviewHash={hash} reviewDeleted={fetchReviews} />
    {/each}
  </div>
{/if}
