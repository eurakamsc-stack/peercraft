// Which payment companies work for sellers in each country.
// Sources (read 26 Dec 2026):
//   Stripe: https://stripe.com/global ("Extended network" and "Preview" badges kept as LIMITED)
//   PayPal: https://www.paypal.com/us/webapps/mpp/country-worldwide (country list, 200 markets)
// Update both lists when those pages change. Names come from the browser (Intl.DisplayNames).
window.PC_PAY = {
  checked: "2026-12-26",
  stripe: "AU AT BE BR BG CA HR CY CZ DK EE FI FR DE GI GR HK HU IE IT JP LV LI LT LU MY MT MX NL NZ NO PL PT RO SG SK SI ES SE CH TH AE GB US".split(" "),
  // Extended network (through a Stripe partner) and Preview / invite only.
  stripeLimited: { CI: "ext", GH: "ext", KE: "ext", NG: "ext", ZA: "ext", IN: "invite", ID: "preview" },
  paypal: ("DZ AO BJ BW BF BI CM CV TD KM CG CD CI DJ EG ER SZ ET GA GM GN GW KE LS MG MW ML MR MU YT MA MZ NA NE NG RE RW ST SN SC SL SO ZA SH TZ TG TN UG ZM ZW " +
    "AM AZ BT BN KH GE HK IN ID JP KZ KG LA MY MV MN NP PH SG KR LK TW TJ TH TM VN " +
    "AI AG AW BS BB BM KY DM DO GD GP JM MQ MS AN KN LC VC TT TC BZ CR SV GT HN NI PA " +
    "AL AD AT BY BE BA VG BG HR CY CZ DK EE FO FI FR DE GI GR GL HU IS IE IT LV LI LT LU MT MD MC ME NL MK NO PL PT RO SM RS SK SI ES SJ SE CH UA GB VA " +
    "BH IL JO KW OM QA SA AE YE CA MX PM US " +
    "AU CK FJ PF KI MH FM NR NC NZ NU NF PW PG PN WS SB TO TV VU WF " +
    "AR BO BR CL CO EC FK GF GY PY PE SR UY VE").split(" "),
  // Countries with a PeerCraft guide of their own (cc: path). TR is marked "being tested" in the page;
  // add TR: "/turkiye/" once that page is live.
  guides: {},
  testing: ["TR"],
  all: ("AF AX AL DZ AS AD AO AI AG AR AM AW AU AT AZ BS BH BD BB BY BE BZ BJ BM BT BO BA BW BR VG BN BG BF BI CV KH CM CA KY CF TD CL CN CO KM CG CD CK CR CI HR CU CW CY CZ " +
    "DK DJ DM DO EC EG SV GQ ER EE SZ ET FK FO FJ FI FR GF PF GA GM GE DE GH GI GR GL GD GP GU GT GG GN GW GY HT HN HK HU IS IN ID IR IQ IE IM IL IT JM JP JE JO KZ KE KI XK KW KG " +
    "LA LV LB LS LR LY LI LT LU MO MG MW MY MV ML MT MH MQ MR MU YT MX FM MD MC MN ME MS MA MZ MM NA NR NP NL NC NZ NI NE NG NU NF KP MK MP NO OM PK PW PS PA PG PY PE PH PN PL PT PR " +
    "QA RE RO RU RW SH KN LC PM VC WS SM ST SA SN RS SC SL SG SX SK SI SB SO ZA KR SS ES LK SD SR SJ SE CH SY TW TJ TZ TH TL TG TO TT TN TR TM TC TV UG UA AE GB US UY UZ VU VA VE VN WF EH YE ZM ZW").split(" ")
};
