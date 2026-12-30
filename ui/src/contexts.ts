import type { AppClient, HolochainError } from "@holochain/client";
import { AppWebsocket } from "@holochain/client";
import { getContext } from "svelte";
import { get, writable } from "svelte/store";
import { IS_WEB, webClient, type Me } from "./lib/webseller";

/** Set by main.ts in the browser version once the seller is signed in. */
export const webMe: { me?: Me } = {};

export const CLIENT_CONTEXT_KEY = Symbol("holochain-client");

interface ClientStore {
  client: AppClient | undefined;
  error: HolochainError | undefined;
  loading: boolean;
}

export function createClientStore() {
  const store = writable<ClientStore>({
    client: undefined,
    error: undefined,
    loading: false,
  });

  const { subscribe, set, update } = store;

  return {
    subscribe,
    connect: async () => {
      update(s => ({ ...s, loading: true }));
      try {
        const client = IS_WEB && webMe.me ? webClient(webMe.me) : await AppWebsocket.connect();
        update(s => ({ ...s, client }));
      } catch (e) {
        console.error(e);
        update(s => ({ ...s, error: e as HolochainError }));
      } finally {
        update(s => ({ ...s, loading: false }));
      }
    },
    getClient: () => {
      const { client } = get(store);
      if (!client) throw new Error("Client not initialized");
      return client;
    },
  };
}

export function getClient() {
  return getContext<ReturnType<typeof createClientStore>>(CLIENT_CONTEXT_KEY);
}
