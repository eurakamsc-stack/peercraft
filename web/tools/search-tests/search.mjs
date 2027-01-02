// node web/tools/search-tests/search.mjs : the shop search (web/public/shop/search.js).
import "../../public/shop/search.js";
const { search } = globalThis.PCSearch;
const L = [
  ["bead", "Natural stone beaded necklace", "gift, boho", "A long necklace. Comes in a small box."],
  ["ring", "Silver ring", "jewelry", "Handmade ring, goes well with a necklace."],
  ["king", "King of hearts print", "poster", "Wall art"],
  ["tr", "Gümüş kolye", "takı, hediye", "El yapımı ışıltılı kolye"],
  ["fr", "Boîte en céramique", "cadeau", "Une boîte"],
  ["plan", "Daily planner 2027", "pdf, printable", "A digital file"],
  ["box", "Wooden box", "storage", "Oak"],
].map(([id, title, tags, text]) => ({ id, title, tags, text, kind: "", shop: "Ada's Studio" }));
const ids = (q, list = L) => search(list, q, x => x).map(r => r.x.id).join();
let fails = 0; const eq = (q, want) => { const g = ids(q); if (g !== want) { fails++; console.log("FAIL", q, "->", g, "wanted", want); } else console.log("ok  ", q, "->", g); };
eq("necklace", "bead,ring");           // title before description
eq("necklace stone", "bead");          // any order
eq("necklaces", "bead,ring");          // plural
eq("rings", "ring");
eq("ring", "ring");                    // not "king": a word that exists is no typing mistake
L.push({ id: "ear", title: "Gold hoop earrings", tags: "", text: "", kind: "", shop: "" }); eq("ring", "ring"); eq("gold ring", ""); L.pop();
eq("neckalce", "bead");                // swapped letters
eq("nacklace", "bead");
eq("slver rng", "");                   // short words: no guessing
eq("slver ring", "ring");
eq("neck", "bead,ring");               // while typing
eq("gumus kolye", "tr"); eq("GÜMÜŞ KOLYELER", "tr"); eq("isiltili", "tr");
eq("ceramique", "fr"); eq("boite en ceramique", "fr");
eq("box", "box,bead");
eq("necklace with box", "bead");       // small words don't count
eq("2027 planner", "plan"); eq("2026", "");  // numbers are never guessed
eq("ada's", "bead,ring,king,tr,fr,plan,box");
L.push({ id: "ja", title: "手作りの指輪", tags: "", text: "", kind: "", shop: "" }); eq("指輪", "ja"); L.pop();
eq("unicorn", ""); eq("!!!", "");
eq("  ", "bead,ring,king,tr,fr,plan,box");
const many = Array.from({ length: 20000 }, (_, i) => ({ ...L[i % 7], id: i, text: L[i % 7].text + " " + "lorem ipsum dolor sit amet ".repeat(20) })), t0 = Date.now();
search(many, "nacklace stone", x => x); const ms = Date.now() - t0;
console.log("20,000 listings:", ms, "ms"); if (ms > 4000) { fails++; console.log("FAIL too slow"); }
if (fails) { console.log(fails + " failed"); process.exit(1); }
