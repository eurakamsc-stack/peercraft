// Texts for the safety check in the app (lib/safety.ts). Merged into i18n.ts.
export const EN6 = {
  sfNoOrder: "This listing is not available right now, so it can't be ordered.",
  sfChild: "This text can't be published: it looks like content that exploits children, which is never allowed on PeerCraft. If this is a mistake, change the wording.",
  sfAsk: "Your text may break PeerCraft's rules ({n}). On the website it will wait until a person checks it. Publish anyway?",
  sfRules: "I have read the banned items list and will only sell what is allowed",
  sfRulesNeed: "Please confirm that you have read the banned items list.",
  sfRulesLink: "Banned items",
  sfTopics: "weapons, drugs, adult content or other banned items",
};
export const TR6: Record<keyof typeof EN6, string> = {
  sfNoOrder: "Bu ilan şu an satışta değil, sipariş verilemez.",
  sfChild: "Bu metin yayınlanamaz: çocukları istismar eden bir içerik gibi görünüyor ve bu PeerCraft'ta asla yasak. Bir yanlışlık varsa yazıyı değiştir.",
  sfAsk: "Metnin PeerCraft kurallarına aykırı olabilir ({n}). Sitede bir insan bakana kadar bekleyecek. Yine de yayınlansın mı?",
  sfRules: "Yasak ürünler listesini okudum, sadece izin verilenleri satacağım",
  sfRulesNeed: "Lütfen yasak ürünler listesini okuduğunu onayla.",
  sfRulesLink: "Yasak ürünler",
  sfTopics: "silah, uyuşturucu, yetişkin içerik veya başka yasak ürün",
};

// French (written for both Québec and France: "vous", "courriel", "fiche" for a listing).
export const FR6: Record<keyof typeof EN6, string> = {
  sfNoOrder: "Cette fiche n'est pas disponible pour le moment, elle ne peut donc pas être commandée.",
  sfChild: "Ce texte ne peut pas être publié : il ressemble à un contenu qui exploite des enfants, ce qui n'est jamais permis sur PeerCraft. S'il s'agit d'une erreur, changez la formulation.",
  sfAsk: "Votre texte pourrait enfreindre les règles de PeerCraft ({n}). Sur le site web, il attendra qu'une personne le vérifie. Publier quand même ?",
  sfRules: "J'ai lu la liste des articles interdits et je ne vendrai que ce qui est permis",
  sfRulesNeed: "Veuillez confirmer que vous avez lu la liste des articles interdits.",
  sfRulesLink: "Articles interdits",
  sfTopics: "armes, drogues, contenu pour adultes ou autres articles interdits",
};
