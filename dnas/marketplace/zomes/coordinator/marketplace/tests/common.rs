use hdk::prelude::*;
use holochain::sweettest::{SweetConductor, SweetZome};
use marketplace_integrity::*;

pub async fn sample_store(conductor: &SweetConductor, zome: &SweetZome) -> Store {
    Store {
        name: Default::default(),
        description: Default::default(),
        wallet_address: Default::default(),
        logo: Default::default(),
    }
}

pub async fn create_store(conductor: &SweetConductor, zome: &SweetZome) -> Record {
    conductor
        .call(&zome, "create_store", sample_store(conductor, zome).await)
        .await
}

pub async fn sample_product(conductor: &SweetConductor, zome: &SweetZome) -> Product {
    Product {
        store_hash: create_store(conductor, zome)
            .await
            .signed_action
            .hashed
            .hash,
        title: Default::default(),
        description: Default::default(),
        price_hot: Default::default(),
        category: Default::default(),
        cover_image: Default::default(),
    }
}

pub async fn create_product(conductor: &SweetConductor, zome: &SweetZome) -> Record {
    conductor
        .call(
            &zome,
            "create_product",
            sample_product(conductor, zome).await,
        )
        .await
}

pub async fn sample_order(conductor: &SweetConductor, zome: &SweetZome) -> Order {
    Order {
        product_hash: create_product(conductor, zome)
            .await
            .signed_action
            .hashed
            .hash,
        seller: AgentPubKey::from_raw_36(vec![0; 36]),
        price_hot: Default::default(),
        buyer_wallet: Default::default(),
        tx_hash: Default::default(),
    }
}

pub async fn create_order(conductor: &SweetConductor, zome: &SweetZome) -> Record {
    conductor
        .call(&zome, "create_order", sample_order(conductor, zome).await)
        .await
}

pub async fn sample_review(conductor: &SweetConductor, zome: &SweetZome) -> Review {
    Review {
        product_hash: create_product(conductor, zome)
            .await
            .signed_action
            .hashed
            .hash,
        order_hash: create_order(conductor, zome)
            .await
            .signed_action
            .hashed
            .hash,
        rating: Default::default(),
        comment: Default::default(),
    }
}

pub async fn create_review(conductor: &SweetConductor, zome: &SweetZome) -> Record {
    conductor
        .call(&zome, "create_review", sample_review(conductor, zome).await)
        .await
}
