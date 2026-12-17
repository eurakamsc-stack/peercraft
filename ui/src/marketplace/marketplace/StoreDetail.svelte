<script lang="ts">
import type { ActionHash, AgentPubKey, DnaHash, EntryHash, HolochainError, Record } from "@holochain/client";
import { decode } from "@msgpack/msgpack";
import { onMount } from "svelte";
import { getClient } from "../../contexts";
import EditStore from "./EditStore.svelte";
import type { Store } from "./types";

const clientStore = getClient();

interface Props {
  storeHash: ActionHash;
  storeDeleted: (storeHash: ActionHash) => any;
}
let { storeHash, storeDeleted }: Props = $props();

let loading = $state(false);
let editing = $state(false);
let error: HolochainError | undefined = $state();
let record: Record | undefined = $state();
let store: Store | undefined = $state();

async function fetchStore() {
  if (!$clientStore.client) return;

  loading = true;
  try {
    record = await $clientStore.client.callZome({
      role_name: "marketplace",
      zome_name: "marketplace",
      fn_name: "get_latest_store",
      payload: storeHash,
    });

    if (record) {
      store = decode((record.entry as any).Present.entry) as Store;
    }
  } catch (e) {
    error = e as HolochainError;
  } finally {
    loading = false;
  }
}

async function deleteStore() {
  if (!$clientStore.client) return;

  try {
    await $clientStore.client.callZome({
      role_name: "marketplace",
      zome_name: "marketplace",
      fn_name: "delete_store",
      payload: storeHash,
    });

    storeDeleted(storeHash);
  } catch (e) {
    alert((e as HolochainError).message);
  }
}

onMount(async () => {
  if (storeHash === undefined) {
    throw new Error(
      `The storeHash input is required for the StoreDetail element`,
    );
  }

  if ($clientStore.client) {
    await fetchStore();
  }
});
</script>

{#if loading}
  <progress></progress>
{:else if error}
  <div class="alert">Error fetching the store: {error.message}</div>
{:else if record && editing}
  <EditStore
    originalStoreHash={storeHash}
    currentRecord={record}
    storeUpdated={async () => {
      editing = false;
      await fetchStore();
    }}
    editCanceled={() => {
      editing = false;
    }}
  />
{:else}
  <section>
    <div>
      <span><strong>Name:</strong></span>
      <span>{store?.name}</span>
    </div>
    <div>
      <span><strong>Description:</strong></span>
      <span>{store?.description}</span>
    </div>
    <div>
      <span><strong>Wallet Address:</strong></span>
      <span>{store?.wallet_address}</span>
    </div>

    <div>
      <button
        disabled={!record}
        onclick={() => {
          editing = true;
        }}
      >edit</button>
      <button onclick={() => deleteStore()}>delete</button>
    </div>
  </section>
{/if}
