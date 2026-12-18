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

// ── KUSY SA NEDELIA (1. 12. 2026): vajce, plátok chleba, tortilla, ½ avokáda — celé kusy po osobách ─────────
// kusy osoby = round(kusy na porciu × porcia osoby), najmenej jeden krok; zvyšok jedla sa škáluje ďalej
// a kcal zo zaokrúhlenia dorovnajú ostatné jedlá dňa tej osoby.
{
  const { load } = require("./test_harness");
  const PO = "2026-11-30";
  const r = (id, nazov, kcal, extra) => Object.assign({ id, nazov, kategoria: "Hlavné jedlo", kuchyna: "", porcie: 1,
    kcal_na_porciu: kcal, ingrediencie: [{ nazov: "Ryža", mnozstvo: 100, jednotka: "g" }], postup: [], tagy: [] }, extra || {});
  const toast = r("t-vajcia-toast", "Vajcia s toastom a avokádom", 480, { kategoria: "Raňajky", porcie: 2, pevna_porcia: false,
    ingrediencie: [{ nazov: "Celozrnný toastový chlieb", mnozstvo: 4, jednotka: "plátok", kusy_na_tanier: 1 },
      { nazov: "Vajcia", mnozstvo: 3, jednotka: "ks", kusy_na_tanier: 1 },
      { nazov: "Avokádo", mnozstvo: 1, jednotka: "ks", kusy_na_tanier: 0.5 },
      { nazov: "Paradajky", mnozstvo: 200, jednotka: "g" }],
    postup: ["Uvar vajcia natvrdo.", "Na toast polož vajcia a avokádo."] });
  const novy = (hranice, dni) => {
    const a = load({ stav: { viewOd: PO, blokMode: true, hranice, genCfg: { zachovat: false, cielMode: true, filtre: [] },
      profil: { osoby: 2, kcal: 1800, stravnici: [{ nazov: "Ja", kcal: 1800 }, { nazov: "Osoba 2", kcal: 1400 }] } } });
    a.RECEPTY.push(toast, r("t-obed", "Kuracie s ryžou", 650), r("t-vecera", "Šošovicový prívarok", 500),
      r("t-snack", "Skyr", 120, { kategoria: "Snack", typ: "vyrobok" }));
    dni.forEach(di => { a.S.plan[a.datumPre(di)] = { "Raňajky": ["t-vajcia-toast"], "Obed": ["t-obed"], "Večera": ["t-vecera"], "Snack": ["t-snack"] }; });
    a.rescaleDen(dni); return a; };
  let n = 0; const t = (popis, fn) => { fn(); console.log("  ✓ " + popis); n++; };
  const a = novy([true, false, true, false, false, true, false], [2, 3, 4]), [ja, o2] = a.stravniciList();
  const ing = nm => toast.ingrediencie.find(i => i.nazov === nm);
  const kOs = (p, nm) => a.kusyOsobe(toast, ing(nm), a.porciaOsoby(p, 2, "Raňajky"));

  t("každá osoba dostane celé vajcia a plátky, avokádo po ½ (nie 1,29 vajca)", () => {
    [ja, o2].forEach(p => {
      assert.ok(Number.isInteger(kOs(p, "Vajcia")) && kOs(p, "Vajcia") >= 1, p.nazov + " vajcia " + kOs(p, "Vajcia"));
      assert.ok(Number.isInteger(kOs(p, "Celozrnný toastový chlieb")), p.nazov + " toast " + kOs(p, "Celozrnný toastový chlieb"));
      assert.ok(Number.isInteger(kOs(p, "Avokádo") * 2) && kOs(p, "Avokádo") >= 0.5, p.nazov + " avokádo " + kOs(p, "Avokádo"));
    });
  });
  t("nákup = súčet celých kusov po osobách za blok (3 dni)", () => {
    const G = Object.values(a.nakupPolozky().grp).find(g => /^vajc/i.test(g.key) || /vajc/i.test(g.nazov));
    const ocak = 3 * (kOs(ja, "Vajcia") + kOs(o2, "Vajcia"));
    assert.strictEqual(Math.round(Object.values(G.pocty).reduce((x, y) => x + y, 0) * 1e6) / 1e6, ocak);
  });
  t("deň každej osoby ostane v ±10 % cieľa aj so zaokrúhlenými kusmi", () => {
    [ja, o2].forEach(p => { const k = a.slotyDna(2).reduce((x, s) => x + a.mealKcal(a.slotIds(2, s)) * a.porciaOsoby(p, 2, s) + a.kusyKcalDelta(p, 2, s), 0);
      assert.ok(Math.abs(k / p.kcal - 1) <= 0.1, p.nazov + ": " + Math.round(k) + " / " + p.kcal); });
  });
  t("detail z plánu: kusy celými číslami za blok a „na tanier“ po osobách", () => {
    a.otvor("t-vajcia-toast", { di: 2, slot: "Raňajky" });
    const h = a.document.getElementById("ing-body").innerHTML;
    const spolu = 3 * (kOs(ja, "Vajcia") + kOs(o2, "Vajcia"));
    assert.ok(h.includes(">" + spolu + " ks<"), h.slice(0, 400));
    assert.ok(new RegExp("na tanier: Ja " + kOs(ja, "Vajcia") + " · Osoba 2 " + kOs(o2, "Vajcia")).test(h), h);
  });
  t("„Priprav si“ a varenie bloku: celé kusy, nie zlomky", () => {
    const z = a.pripravZoznam([[toast, 1, 1, 0, { di: 2, cid: "t-vajcia-toast" }]]);
    const v = z.find(x => /^Vajcia/.test(x)); assert.ok(/— \d+ ks \(na tanier: Ja \d+ · Osoba 2 \d+\)/.test(v), v);
    const k = a.krokHint("Uvar vajcia natvrdo.", 1, 1, toast, { di: 2, cid: "t-vajcia-toast" }); assert.ok(/Vajcia \d+ ks/.test(k), k);
  });
  t("pevný sendvič s 2 plátkami: 2 osoby × 3 dni = 12 plátkov", () => {
    const b = novy([true, false, true, false, false, true, false], [2, 3, 4]);
    const s = r("t-sendvic", "Sendvič so syrom", 380, { kategoria: "Raňajky", porcie: 1,
      ingrediencie: [{ nazov: "Celozrnný toastový chlieb", mnozstvo: 2, jednotka: "plátok", kusy_na_tanier: 1 }] });
    b.RECEPTY.push(s); [2, 3, 4].forEach(di => { b.S.plan[b.datumPre(di)]["Raňajky"] = ["t-sendvic"]; }); b.rescaleDen([2, 3, 4]);
    assert.ok(b.pevnySlot(2, "Raňajky"));
    assert.strictEqual(b.kusyBloku(s, s.ingrediencie[0], 2, "t-sendvic", "Raňajky"), 12);
  });
  console.log("OK — kusy sa nedelia: " + n + " kontrol.");
}

// ── NEREÁLNA PORCIA (1. 12. 2026): príloha pod PORCIA_MIN_G (80 g) na osobu sa prizná v bunke aj v „Rozdeliť hrniec“ ─
{
  const { load } = require("./test_harness");
  const a = load({ stav: { viewOd: "2026-11-30", blokMode: true, hranice: [true, false, true, false, false, true, false],
    genCfg: { zachovat: false, cielMode: true, filtre: [] },
    profil: { osoby: 2, kcal: 1800, stravnici: [{ nazov: "Ja", kcal: 1800 }, { nazov: "Osoba 2", kcal: 1400 }] } } });
  [2, 3, 4].forEach(di => { a.S.plan[a.datumPre(di)] = { "Raňajky": ["ranajkovy-toast-s-vajcom-a-avokadom"], "Obed": ["segedin-a-knedla-z-rozkami"],
    "Večera": ["segedinsky-gulas", "prf:zemiaky"], "Snack": ["kup-syrove-nite"] }; });
  a.rescaleDen([2, 3, 4]);
  let n = 0; const t = (popis, fn) => { fn(); console.log("  ✓ " + popis); n++; };
  t("konštanta PORCIA_MIN_G = 80 g; knedľa v segedíne je príloha, zemiak v paprikáši (28 g/porcia) nie", () => {
    assert.strictEqual(a.PORCIA_MIN_G, 80);
    assert.ok(a._prilZlozky(a.receptById("segedin-a-knedla-z-rozkami")).some(z => z.nazov === "knedľa" && z.g >= 80));
    assert.ok(a._prilZlozky(a.receptById("kuraci-paprikas")).every(z => z.g < a.PORCIA_MIN_G), "zemiak v paprikáši sa ráta ako príloha");
    assert.strictEqual(a.malePorcie(2, "Večera").length, 0, "zemiaky 250 g: " + a.malePorcieText(a.malePorcie(2, "Večera")));
  });
  const mp = a.malePorcie(2, "Obed");
  t("Osoba 2 (1400 kcal) dostane knedľu pod 80 g — bunka plánu to prizná (⚠ Osoba 2: knedľa len X g)", () => {
    const kn = a._prilZlozky(a.receptById("segedin-a-knedla-z-rozkami"))[0].g;
    a.stravniciList().forEach(p => assert.strictEqual(mp.some(o => o.p === p), kn * a.porciaOsoby(p, 2, "Obed") < 80, p.nazov + ": " + Math.round(kn * a.porciaOsoby(p, 2, "Obed")) + " g"));
    assert.ok(mp.length === 1 && mp[0].p.nazov === "Osoba 2" && mp[0].g < 80, JSON.stringify(mp.map(o => [o.p.nazov, o.nazov, o.g])));
    assert.ok(/⚠ Osoba 2: knedľa len \d+ g/.test(a.planBunka(2, "Obed")), a.planBunka(2, "Obed").slice(0, 300));
  });
  t("nič sa nemení automaticky — plán aj porcie ostanú", () => {
    assert.strictEqual(a.slotIds(2, "Obed")[0], "segedin-a-knedla-z-rozkami");
  });
  a.promptModal = () => Promise.resolve("2400");
  a.rozdelHrniec("segedin-a-knedla-z-rozkami", 2).then(() => {
    t("„Rozdeliť hrniec“ to prizná ešte pred nákupom", () => {
      const h = a.document.getElementById("pick-modal").innerHTML;
      assert.ok(/⚠ Osoba 2: knedľa len \d+ g — porcia prílohy je malá/.test(h), h.slice(0, 600));
    });
    console.log("OK — nereálna porcia: " + n + " kontrol.");
  }).catch(e => { console.error(e.stack || e); process.exit(1); });
}

// 18. 12. 2026: navarí sa presne toľko, koľko sa zje (bolo ceil → +17 % pri 1800+1300 kcal).
// Blok St–Pi: St+Št plné dni, Pi len večera s ručným % porcie 105 %.
{
  const { load } = require("./test_harness");
  const r = (id, kcal, kat) => ({ id, nazov: id, kategoria: kat || "Hlavné jedlo", kuchyna: "", porcie: 1,
    kcal_na_porciu: kcal, ingrediencie: [{ nazov: "Ryža", mnozstvo: 100, jednotka: "g" }], postup: [], tagy: [] });
  const a = load({ stav: { viewOd: "2026-11-30", blokMode: true, hranice: [true, false, true, false, false, true, false],
    genCfg: { zachovat: false, cielMode: true, filtre: [] },
    profil: { osoby: 2, kcal: 1800, stravnici: [{ nazov: "Ja", kcal: 1800 }, { nazov: "Osoba 2", kcal: 1300 }] } } });
  a.RECEPTY.push(r("z-ran", 400, "Raňajky"), r("z-obed", 600), r("z-vec", 550));
  [2, 3].forEach(di => { a.S.plan[a.datumPre(di)] = { "Raňajky": ["z-ran"], "Obed": ["z-obed"], "Večera": ["z-vec"] }; });
  a.S.plan[a.datumPre(4)] = { "Večera": ["z-vec"] };
  a.rescaleDen([2, 3]); a.S.planF[a.datumPre(4)] = { "Večera": 1.05 };
  a.varenieBloku([2, 3, 4]).forEach(x => {
    let zje = 0; [2, 3, 4].forEach(d => x.sloty.forEach(sl => { if (a.slotIds(d, sl).includes(x.cid))
      zje += a.stravniciList().reduce((s, p) => s + a.porciaOsoby(p, d, sl), 0); }));
    // ponytail: tolerancia 2 % — zvyšok je dorovnanie dňa na kcal cieľ (dopyt/base vs pomer kcal), nie zaokrúhlenie
    assert.ok(Math.abs(x.por - zje) / zje < 0.02, `${x.cid}: navarí ${x.por.toFixed(2)}, zje ${zje.toFixed(2)}`);
  });
  console.log("OK — navarí = zje: blok s rôznym % porcie aj dňom s jedným jedlom.");
}
