<script lang="ts">
import type { ActionHash, AgentPubKey, DnaHash, EntryHash, HolochainError, Record } from "@holochain/client";
import { onMount } from "svelte";
import { getClient } from "../../contexts";
import type { Store } from "./types";

const clientStore = getClient();

let name: string = $state("");
let description: string = $state("");
let walletAddress: string = $state("");

interface Props {
  logo: string;
  storeCreated?: (storeHash: ActionHash) => any;
}

let { logo, storeCreated }: Props = $props();
let isStoreValid = $derived(true && name !== "" && description !== "" && walletAddress !== "");

onMount(() => {
  if (logo === undefined) {
    throw new Error(`The logo input is required for the CreateStore element`);
  }
});

async function createStore() {
  if (!$clientStore.client) return;

  const storeEntry: Store = {
    name: name!,
    description: description!,
    wallet_address: walletAddress!,
    logo: logo!,
  };

  try {
    const record: Record = await $clientStore.client.callZome({
      role_name: "marketplace",
      zome_name: "marketplace",
      fn_name: "create_store",
      payload: storeEntry,
    });

    if (storeCreated) storeCreated(record.signed_action.hashed.hash);
  } catch (e) {
    alert((e as HolochainError).message);
  }
}
</script>

<div>
  <h3>Create Store</h3>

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

  <button disabled={!isStoreValid} onclick={() => createStore()}>
    Create Store
  </button>
</div>
