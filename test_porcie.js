// Kontrola: počet porcií pri otvorení receptu z plánu = dni bloku × stravníci (nie kcal-podiel na druhú).
// Spustenie: node test_porcie.js
const fs = require("fs"), vm = require("vm"), assert = require("assert");

const STAV = {
  viewOd: "2026-07-27",                                   // pondelok
  hranice: [true, false, true, false, false, true, false], // bloky A=Po-Ut, B=St-Št-Pi, C=So-Ne
  blokMode: true,
  profil: { kcal: 1450, stravnici: [{ nazov: "A", kcal: 1450 }, { nazov: "B", kcal: 1450 }] },
  plan: { "2026-07-29": { "Obed": "x" } },
  planF: { "2026-07-29": { "Obed": 0.85 } },              // rescaleDen: deň bol o ~18 % nad cieľom
};

// dva „recepty" s pevnými kcal_na_porciu — POTRAVINY sú prázdne, takže vyzivaReceptu vráti 0
// a kcalPorcia spadne na kcal_na_porciu (600 kcal). Deň s 2 slotmi = 1200 kcal základ.
const FAKE = JSON.stringify([
  { id: "r1", nazov: "R1", kategoria: "Hlavné jedlo", porcie: 1, ingrediencie: [], postup: [], kcal_na_porciu: 600 },
]);

const src = fs.readFileSync(__dirname + "/data/app.js", "utf8")
  .replace("__DATA__", FAKE).replace("__FOTO_ZDROJE__", "{}").replace("__POTRAVINY__", "[]").replace("__JEDALNICKY__", "[]")
  // ponytail: capture hneď po inicializácii S — zvyšok skriptu je DOM a padne, funkcie sú už hoistnuté
  .replace("S.blokMode=(S.blokMode!==undefined?S.blokMode:true);",
           "S.blokMode=(S.blokMode!==undefined?S.blokMode:true); globalThis.__S=S;");

const box = { localStorage: { getItem: () => JSON.stringify(STAV), setItem() {} }, console };
try { vm.runInNewContext(src, box); } catch (e) { /* DOM init padne, nezaujíma nás */ }
assert.ok(box.__S, "S sa nezachytilo — zmenil sa init v app.js?");

const di = 2, slot = "Obed";                              // streda = blok B (St-Št-Pi)
const blokLen = box.blokDni(di).length;
const porcie = Math.round(blokLen * box.porcieSlot(di, slot));

assert.strictEqual(blokLen, 3, "blok B má mať 3 dni");
assert.strictEqual(box.pf(di, slot), 0.85, "% veľkosti porcie sa má načítať z planF");
// B9 (audit 2026-08-18): % veľkosti porcie je kalorická korekcia, nie zľava z množstva jedla —
// domácnosť dostane vždy svoj dopyt, len rozdelený na viac menších porcií. 3 dni × 2 stravníci
// pri 85 % porcii = 7 porcií po 85 % (≈ 6 plných) a množstvo surovín na deň zostáva 2 porcie.
assert.strictEqual(porcie, 7, `3 dni × 2 stravníci pri 85 % porcii = 7 porcií, dostal som ${porcie}`);
assert.ok(Math.abs(box.mnozMult(di, slot) - 2) < 1e-9,
  `množstvo/deň = 2 plné porcie (stravníci), dostal som ${box.mnozMult(di, slot)}`);

// bez % faktora sa kcal-korekcia musí naďalej robiť cez pocetPorcii
delete box.__S.planF["2026-07-29"];
assert.strictEqual(box.pf(di, slot), 1);
assert.ok(box.porcieSlot(di, slot) > 0, "fallback na pocetPorcii má stále fungovať");

// --- stravníci s ROZDIELNYMI kcal: navarené množstvo musí pokryť domácnosť, nie len hlavného stravníka ---
// (predtým sa pri zapnutom „Dorovnať dni na cieľ" vrátil čistý počet osôb a druhý stravník ostal hladný)
const S2 = box.__S;
S2.profil.stravnici = [{ nazov: "A", kcal: 1450 }, { nazov: "B", kcal: 2100 }];
S2.plan = { "2026-07-29": { Obed: "r1", Večera: "r1" } };   // 600 + 600 = 1200 kcal základ dňa
S2.planF = { "2026-07-29": { Obed: 0.85, Večera: 0.85 } };

const base = box.baseDayKcal(di);
assert.strictEqual(base, 1200, `základ dňa má byť 1200 kcal, dostal som ${base}`);

const dopyt = 1450 + 2100;
const dodane = base * box.pf(di, "Obed") * box.porcieSlot(di, "Obed");
assert.ok(Math.abs(dodane - dopyt) < 1,
  `navarené kcal (${Math.round(dodane)}) musia sedieť s dopytom domácnosti (${dopyt})`);

// s rovnakými kcal pre všetkých ostáva výsledok pri počte osôb
S2.profil.stravnici = [{ nazov: "A", kcal: 1200 }, { nazov: "B", kcal: 1200 }];
assert.ok(Math.abs(box.porcieSlot(di, "Obed") - 2 / 0.85) < 0.001,
  "pri rovnakých cieľoch = počet osôb / % veľkosti porcie");

console.log("OK — porcie z plánu:", porcie, "× " + Math.round(0.85 * 100) + "%",
  "| domácnosť 1450+2100 kcal dostane", Math.round(dodane), "kcal");

// ── v35: PEVNÁ PORCIA (bageta, sendvič, wrap, burger, pita, kúpený výrobok) ─────────────────
// Človek zje celý kus, nie 1,29 bagety. Pevný slot = 1 porcia každému prítomnému, zvyšok dňa osoby
// nesú škálovateľné jedlá (0,7–1,5) a keď sa nezmestí do ±10 %, bunka to prizná.
{
  const { load } = require("./test_harness");
  const PO = "2026-08-17";
  const r = (id, nazov, kcal, extra) => Object.assign({ id, nazov, kategoria: "Hlavné jedlo", kuchyna: "", porcie: 1,
    kcal_na_porciu: kcal, ingrediencie: [{ nazov: "Ryža", mnozstvo: 100, jednotka: "g" }], postup: [], tagy: [] }, extra || {});
  const novy = (stravnici, bagetaKcal = 450) => {
    const a = load({ stav: { viewOd: PO, blokMode: false, genCfg: { zachovat: false, cielMode: true, filtre: [] },
      profil: { osoby: stravnici.length, kcal: stravnici[0].kcal, stravnici } } });
    a.RECEPTY.push(r("t-bageta", "Bageta so šunkou a syrom", bagetaKcal, { kategoria: "Raňajky", ingrediencie: [{ nazov: "Bageta", mnozstvo: 1, jednotka: "ks" }] }),
      r("t-obed", "Kuracie s ryžou", 650), r("t-vecera", "Šošovicový prívarok", 500),
      r("t-vajcia", "Vajcia natvrdo", 160, { kategoria: "Raňajky", pevna_porcia: true }),
      r("t-burger-off", "Burger z panvice", 600, { pevna_porcia: false }),
      r("t-snack", "Skyr", 120, { kategoria: "Snack", typ: "vyrobok" }));
    a.S.plan[PO] = { "Raňajky": ["t-bageta"], "Obed": ["t-obed"], "Večera": ["t-vecera"], "Snack": ["t-snack"] };
    a.rescaleDen([0]); return a; };
  const denOsoby = (a, p) => a.slotyDna(0).reduce((x, s) => x + a.mealKcal(a.slotIds(0, s)) * a.porciaOsoby(p, 0, s), 0);
  let n = 0; const t = (popis, fn) => { fn(); console.log("  ✓ " + popis); n++; };

  const a = novy([{ nazov: "Ja", kcal: 1800 }, { nazov: "Osoba 2", kcal: 1400 }]), [ja, o2] = a.stravniciList();
  t("rozpoznanie: bageta podľa názvu, pevna_porcia true/false, kúpený výrobok", () => {
    assert.ok(a.pevnaPorcia(a.receptById("t-bageta")));
    assert.ok(a.pevnaPorcia(a.receptById("t-vajcia")));
    assert.ok(!a.pevnaPorcia(a.receptById("t-burger-off")), "pevna_porcia:false vypne automatiku");
    assert.ok(a.pevnaPorcia(a.receptById("t-snack")));
    assert.ok(!a.pevnaPorcia(a.receptById("t-obed")));
  });
  t("pevný slot má faktor 1 pre KAŽDÉHO stravníka", () => {
    assert.strictEqual(a.pf(0, "Raňajky"), 1);
    assert.strictEqual(a.porciaOsoby(ja, 0, "Raňajky"), 1);
    assert.strictEqual(a.porciaOsoby(o2, 0, "Raňajky"), 1);
  });
  t("nákup: pevný slot = kusy × prítomní (2 bagety, nie 1,78)", () => {
    assert.strictEqual(a.mnozMult(0, "Raňajky"), 2);
    assert.strictEqual(a.porcieSlotBlok(0, "Raňajky", "t-bageta"), 2);
  });
  t("zvyšok dňa nesú škálovateľné jedlá: obaja v ±10 % cieľa", () => {
    [ja, o2].forEach(p => { const k = denOsoby(a, p); assert.ok(Math.abs(k / p.kcal - 1) <= 0.1, p.nazov + ": " + Math.round(k) + " / " + p.kcal); });
    assert.ok(a.porciaOsoby(o2, 0, "Obed") < a.porciaOsoby(ja, 0, "Obed"), "menší stravník má menší obed");
    assert.strictEqual(a.pevneNesedi(0).length, 0);
  });
  t("mimo domu: pevný slot dostane len prítomný", () => {
    const b = novy([{ nazov: "Ja", kcal: 1800 }, { nazov: "Osoba 2", kcal: 1400, mimo: "Raňajky" }]);
    assert.strictEqual(b.mnozMult(0, "Raňajky"), 1);
  });
  t("keď sa deň nezmestí, bunka to prizná (⚠ meno +X kcal)", () => {
    const b = novy([{ nazov: "Ja", kcal: 1800 }, { nazov: "Malý", kcal: 1000 }], 900);
    const nes = b.pevneNesedi(0); assert.strictEqual(nes.length, 1); assert.strictEqual(nes[0].p.nazov, "Malý"); assert.ok(nes[0].x > 0);
    const h = b.planBunka(0, "Raňajky");
    assert.ok(/⚠ Malý \+\d+&nbsp;kcal za deň/.test(h), h.slice(0, 200));
  });
  t("„⋯ viac“: Celý kus / Škálovať prepne slot a nákup", () => {
    a.prepniPevny(0, "Raňajky");
    assert.ok(!a.pevnySlot(0, "Raňajky"));
    assert.ok(a.mnozMult(0, "Raňajky") < 2, "škálovaná bageta sa delí podľa kcal");
    a.prepniPevny(0, "Obed");
    assert.ok(a.pevnySlot(0, "Obed")); assert.strictEqual(a.mnozMult(0, "Obed"), 2);
  });
  console.log("OK — pevná porcia: " + n + " kontrol.");
}
