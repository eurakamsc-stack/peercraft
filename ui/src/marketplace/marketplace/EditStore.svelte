<script lang="ts">
import type { ActionHash, AgentPubKey, DnaHash, EntryHash, HolochainError, Record } from "@holochain/client";
import { decode } from "@msgpack/msgpack";
import { onMount } from "svelte";
import { getClient } from "../../contexts";
import type { Store } from "./types";

const clientStore = getClient();

interface Props {
  currentRecord: Record;
  originalStoreHash: ActionHash;
  storeUpdated: (storeHash: ActionHash) => any;
  editCanceled: () => any;
}

let { currentRecord, originalStoreHash, storeUpdated, editCanceled }: Props = $props();

let currentStore: Store = decode((currentRecord.entry as any).Present.entry) as Store;

let name: string | undefined = $state(currentStore.name);
let description: string | undefined = $state(currentStore.description);
let walletAddress: string | undefined = $state(currentStore.wallet_address);

let isStoreValid = $derived(true && name !== "" && description !== "" && walletAddress !== "");

onMount(() => {
  if (!currentRecord) {
    throw new Error(`The currentRecord input is required for the EditStore element`);
  }
  if (!originalStoreHash) {
    throw new Error(`The originalStoreHash input is required for the EditStore element`);
  }
});

async function updateStore() {
  if (!$clientStore.client) return;

  const store: Store = {
    name: name!,
    description: description!,
    wallet_address: walletAddress!,
    logo: currentStore.logo,
  };

  try {
    const updateRecord: Record = await $clientStore.client.callZome({
      role_name: "marketplace",
      zome_name: "marketplace",
      fn_name: "update_store",
      payload: {
        original_store_hash: originalStoreHash,
        previous_store_hash: currentRecord.signed_action.hashed.hash,
        updated_store: store,
      },
    });

    storeUpdated(updateRecord.signed_action.hashed.hash);
  } catch (e) {
    alert((e as HolochainError).message);
  }
}
</script>

<section>
  <div>
    <label for="Name">Name</label>
    <input name="Name" bind:value={name} required />
  </div>
  <div>
    <label for="Description">Description</label>
    <textarea name="Description" bind:value={description} required></textarea>
  </div>
  <div>
    <label for="Wallet Address">Wallet Address</label>
    <input name="Wallet Address" bind:value={walletAddress} required />
  </div>

  <div>
    <button onclick={() => editCanceled()}>Cancel</button>
    <button disabled={!isStoreValid} onclick={() => updateStore()}>
      Edit Store
    </button>
  </div>
</section>
