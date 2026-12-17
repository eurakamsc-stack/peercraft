import type {
  ActionHash,
  AgentPubKey,
  Create,
  CreateLink,
  Delete,
  DeleteLink,
  DnaHash,
  EntryHash,
  ExternalHash,
  Record,
  SignedActionHashed,
  Update,
} from "@holochain/client";

export type MarketplaceSignal = {
  type: "EntryCreated";
  action: SignedActionHashed<Create>;
  app_entry: EntryTypes;
} | {
  type: "EntryUpdated";
  action: SignedActionHashed<Update>;
  app_entry: EntryTypes;
  original_app_entry: EntryTypes;
} | {
  type: "EntryDeleted";
  action: SignedActionHashed<Delete>;
  original_app_entry: EntryTypes;
} | {
  type: "LinkCreated";
  action: SignedActionHashed<CreateLink>;
  link_type: string;
} | {
  type: "LinkDeleted";
  action: SignedActionHashed<DeleteLink>;
  link_type: string;
};

/* dprint-ignore-start */
export type EntryTypes =
 | ({ type: 'Review'; } & Review)
 | ({ type: 'Order'; } & Order)
 | ({ type: 'Product'; } & Product)
 | ({  type: 'Store'; } & Store);
/* dprint-ignore-end */

export interface Store {
  name: string;
  description: string;
  wallet_address: string;
  logo: string;
}

export interface Product {
  store_hash: ActionHash;
  title: string;
  description: string;
  price_hot: string;
  category: string;
  cover_image: string;
}

export interface Order {
  product_hash: ActionHash;
  seller: AgentPubKey;
  price_hot: string;
  buyer_wallet: string;
  tx_hash: string;
}

export interface Review {
  product_hash: ActionHash;
  order_hash: ActionHash;
  rating: number;
  comment: string;
}
