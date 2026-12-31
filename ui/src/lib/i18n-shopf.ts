// Texts for the shop page's "More filters" side panel and "Best reviews" sort (views/ShopPage.svelte). Merged into i18n.ts.
export const EN11 = {
  sortRev: "Best reviews", sfMore: "More filters", sfTitle: "All filters", sfOffers: "Special offers", sfFree: "Free shipping",
  sfSale: "On sale", sfPers: "Can be personalised", sfReviews: "Customer reviews", sfRev4: "4 stars and up", sfAvail: "Availability",
  sfStock: "In stock only", sfAnyType: "All", sfAnyPrice: "Any price", sfApply: "Show {n} items", sfCancel: "Cancel", sfClear: "Clear all",
};
export const TR11: Record<keyof typeof EN11, string> = {
  sortRev: "En iyi yorumlar", sfMore: "Daha detaylı filtrele", sfTitle: "Tüm filtreler", sfOffers: "Özel fırsatlar", sfFree: "Ücretsiz kargo",
  sfSale: "İndirimde", sfPers: "Kişiselleştirilebilir", sfReviews: "Müşteri yorumları", sfRev4: "4 yıldız ve üstü", sfAvail: "Stok durumu",
  sfStock: "Sadece stokta olanlar", sfAnyType: "Hepsi", sfAnyPrice: "Tüm fiyatlar", sfApply: "{n} ürünü göster", sfCancel: "Vazgeç", sfClear: "Hepsini temizle",
};

// French (written for both Québec and France: "vous", "courriel", "fiche" for a listing).
export const FR11: Record<keyof typeof EN11, string> = {
  sortRev: "Meilleurs avis",
  sfMore: "Plus de filtres",
  sfTitle: "Tous les filtres",
  sfOffers: "Offres spéciales",
  sfFree: "Livraison gratuite",
  sfSale: "En solde",
  sfPers: "Personnalisable",
  sfReviews: "Avis des clients",
  sfRev4: "4 étoiles et plus",
  sfAvail: "Disponibilité",
  sfStock: "En stock seulement",
  sfAnyType: "Tout",
  sfAnyPrice: "Tous les prix",
  sfApply: "Afficher {n} articles",
  sfCancel: "Annuler",
  sfClear: "Tout effacer",
};
