// Krok 0 pravidla „kusy sa nedelia": nájde kandidátov na `kusy_na_tanier` a zapíše
// export/kusy_kandidati.csv (recept, surovina, ks/porcia, dôvod). DO RECEPTOV NIČ NEZAPISUJE.
// Beh: node scripts/kusy_kandidati.js
//
// Kandidát = surovina z kusového zoznamu, v kusovej jednotke, ≤ 3 ks na porciu, v jedle na tanier
// (nie dezert/nápoj/pečivo/nátierka/kúpený výrobok) a postup ju nekrája/nemixuje/nedáva do cesta.
// Mäso sa nezaokrúhľuje — slanina a šunka len ako plátky.
const fs = require("fs"), path = require("path");
const ROOT = path.join(__dirname, "..");
const { load } = require(path.join(ROOT, "test_harness"));
const app = load({});
const bez = s => app.bezDia(s || "");

// [typ, regex názvu, kmene na hľadanie v postupe, povolené jednotky]
const KS = ["ks", "kus", "rožok", "rozok", "žemľa", "zemla"], PL = ["plátok", "platok"];
const TYPY = [
  ["pečivo", /\b(baget|zeml|rozok|rozk|tortil|pita\b|pity\b|pitu\b|pitou\b|bagel|croissant|kroasan)/, null, KS],
  ["vajce", /\b(vajc|vajic|vajec)/, ["vajc", "vajic", "vajec"], KS],
  ["plátok", /(toastov\w* chlieb|chlieb|chleb|slanin|sunk)/, null, PL.concat(KS)],
  ["ovocie", /\b(banan|jablk|jablc|pomaranc|hrusk|mango|avokad)/, null, KS],
  ["cesto", /(listkov\w* cest|cesto na pizz|pizza cest|cesto na pizzu)/, ["cest"], ["ks", "kus", "plát", "plat", "plátok"]],
];
const NIE_SUROVINA = /(stav|dzus|pyre|susen|lekvar|kompot|ocot|octom|chips|lupienk|bielk|zltk|majonez|cestovin|strúh|struh|muk|omrvin|strudl)/;
const NIE_KATEGORIA = ["Dezert", "Kokteil", "Nápoj", "Pečivo", "Nátierka"];
const DELI = /\b(na|po|roz|pre)kraj|krajat|krajam|rozmix|pomix|vymix|mixer|do cest|cestic|rozslah|vyslah|zaslah|rozsleh|rozmiesa|nastruh|postruh|roztlac|popuc|nasekaj|posekaj|na kock|na platk|na kolies|na mesiac|na stvrt|na polk|pyre|rozmac|rozdrv|nadrv|obal|trojobal|zmes|do misy|vmiesa|zamiesa/;
// jedlá, kde je surovina v hmote (vajce v praženici, rožok v knedli) — kus na tanier tam nie je
const ZMES = /(prazenic|omelet|frittat|knedl|zemlovk|nakyp|lievan|palacin|plack|fasirk|gulk|gulic|kotlet|rezen|smaziak|zapekank|quiche|halusk|nocky|frikad|karbonatk|tortilla espan|spanielsk)/;

const riadky = [], vyradene = {};
const vyrad = d => { vyradene[d] = (vyradene[d] || 0) + 1; };
for (const r of app.RECEPTY) {
  if (app.jeVyrobok(r) || NIE_KATEGORIA.includes(r.kategoria)) continue;
  const por = +r.porcie > 0 ? +r.porcie : 1, kroky = (r.postup || []).map(bez);
  if (ZMES.test(bez(r.nazov))) { vyrad("jedlo zo zmesi (praženica, knedľa, fašírky…)"); continue; }
  for (const i of r.ingrediencie || []) {
    const n = bez(i.nazov), typ = TYPY.find(t => t[1].test(n)); if (!typ) continue;
    if (NIE_SUROVINA.test(n)) { vyrad("nie je kus (šťava, sušené, múka…)"); continue; }
    if (!(i.mnozstvo > 0)) { vyrad("bez množstva"); continue; }
    if (!typ[3].includes(i.jednotka)) { vyrad("jednotka " + (i.jednotka || "prázdna")); continue; }
    if (/slanin|sunk/.test(n) && !PL.includes(i.jednotka)) { vyrad("mäso inak ako plátky"); continue; }
    const ks = i.mnozstvo / por;
    if (ks > 3) { vyrad("> 3 ks na porciu"); continue; }
    if (ks < (typ[0] === "vajce" ? 1 : 0.5)) { vyrad("menej ako kus na porciu (prísada)"); continue; }
    const kmene = typ[2] || [n.match(typ[1])[1].slice(0, 4)];
    const zmienky = kroky.map((k, ix) => [k, ix]).filter(([k]) => kmene.some(km => k.includes(km)));
    const deli = zmienky.find(([k]) => DELI.test(k));
    if (deli) { vyrad("postup delí (" + deli[0].match(DELI)[0] + ")"); continue; }
    const p = app.najdiPotravinu(i.nazov), gks = p && +p.g_za_ks;
    const krok = /avokad/.test(n) || (typ[0] === "pečivo" && gks > 150) ? 0.5 : 1;
    riadky.push([r.id, r.nazov, r.kategoria, i.nazov, i.mnozstvo, i.jednotka, por, Math.round(ks * 100) / 100, krok,
      typ[0] + (zmienky.length ? "; postup ho spomína v kroku " + zmienky.map(z => z[1] + 1).join(", ") + " bez delenia" : "; postup ho nespomína")
        + (krok === 0.5 ? (gks > 150 ? "; " + gks + " g/ks → po ½" : "; po ½") : "")]);
  }
}
const esc = v => { const s = String(v); return /[;"\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
const csv = "﻿" + [["recept", "nazov", "kategoria", "surovina", "mnozstvo", "jednotka", "porcie", "ks_na_porciu", "krok", "dovod"], ...riadky]
  .map(r => r.map(esc).join(";")).join("\r\n") + "\r\n";
fs.mkdirSync(path.join(ROOT, "export"), { recursive: true });
fs.writeFileSync(path.join(ROOT, "export", "kusy_kandidati.csv"), csv);
const typy = {}; riadky.forEach(r => { const t = r[9].split(";")[0]; typy[t] = (typy[t] || 0) + 1; });
console.log("Kandidátov: " + riadky.length + " v " + new Set(riadky.map(r => r[0])).size + " receptoch → export/kusy_kandidati.csv");
console.log("Podľa typu: " + JSON.stringify(typy));
console.log("Vyradené: " + JSON.stringify(vyradene));
