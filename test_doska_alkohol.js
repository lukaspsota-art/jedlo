// v35: víkendový večer (doska) a alkohol na stravníkovi. Beh: node test_doska_alkohol.js
// Generátor ich nevidí; idú do súčtu dňa v Pláne a do Výživy (týždenný prehľad na osobu).
const assert = require("assert");
const { load } = require("./test_harness");
let n = 0;
const ok = (popis, fn) => { fn(); console.log("  ✓ " + popis); n++; };

const STRAV = [{ nazov: "Ja", kcal: 2000, doska: 400, alkTyz: 700 }, { nazov: "Jana", kcal: 1600 }];
const novy = (extra = {}) => load({ stav: { profil: { stravnici: STRAV, onboarded: true }, ...extra }, seed: 1 });

ok("odhad bez etikety: pivo 0,5 l 4,5 % = etanol + 57 kcal sacharidov", () => {
  const app = novy();
  const k = app.alkKcal({ ml: 500, pct: 4.5, pivo: true });
  assert.strictEqual(k.kcal, Math.round(500 * 0.045 * 0.789 * 7 + 57)); // 181
  assert.strictEqual(k.odhad, true);
  assert.strictEqual(app.alkKcal({ ml: 40, pct: 40 }).kcal, Math.round(40 * 0.4 * 0.789 * 7)); // panák 88, bez sacharidov
});
ok("etiketa (kcal/100 ml) má prednosť a nie je odhad", () => {
  const k = novy().alkKcal({ ml: 330, pct: 5, kcal: 43, pivo: true });
  assert.deepStrictEqual([k.kcal, k.odhad], [Math.round(43 * 3.3), false]);
});
ok("doska: predvolene Pi a So, len stravník s limitom", () => {
  const app = novy(), [ja, jana] = app.stravniciList();
  assert.deepStrictEqual([0, 1, 2, 3, 4, 5, 6].map(d => app.doskaKcal(ja, d)), [0, 0, 0, 0, 400, 400, 0]);
  assert.strictEqual(app.doskaKcal(jana, 4), 0);
  app.prepniDoskaDen(5, false); app.prepniDoskaDen(6, true);
  assert.deepStrictEqual([...app.doskaDni()].sort(), [4, 6]);
  app.prepniDoskaDen(4, false); app.prepniDoskaDen(6, false);
  assert.strictEqual(app.doskaDni().size, 0, "prázdny zoznam nesmie spadnúť na pondelok");
});
ok("záznam nápoja ide do týždňa vybranej osoby; zlý vstup sa odmietne", () => {
  const app = novy();
  assert.strictEqual(app.pridajNapoj(500, 4.5, 0, true, 4), true);
  assert.strictEqual(app.pridajNapoj(0, 4.5, 0, true, 4), false);
  assert.strictEqual(app.pridajNapoj(200, 150, 0, false, 4), false);
  assert.strictEqual(app.S.napoje.length, 1);
  assert.strictEqual(app.alkTyzden(0), 181);
  assert.strictEqual(app.alkTyzden(1), 0);
});
ok("Výživa: týždeň = jedlo + doska + alkohol oproti súčtu denných cieľov", () => {
  const app = novy();
  const id = app.RECEPTY.find(r => r.kategoria === "Hlavné jedlo").id;
  for (let di = 0; di < 7; di++) app.S.plan[app.datumPre(di)] = { Obed: [id] };
  app.pridajNapoj(500, 4.5, 0, true, 5);
  app.__orig.renderVyziva();
  const h = app.document.getElementById("vyziva-tyzden").innerHTML;
  assert.ok(/doska 800/.test(h), "2 večery × 400 kcal: " + h.slice(0, 300));
  assert.ok(/alkohol 181 \(odhad\)/.test(h), "alkohol s príznakom odhadu");
  assert.ok(/\/14000 kcal/.test(h), "cieľ týždňa 7 × 2000");
  assert.ok(/Alkohol 181 z 700 kcal/.test(h), "rozpočet alkoholu");
  const m = h.match(/<b>(\d+)<\/b>/), jedlo = +h.match(/jedlo (\d+)/)[1];
  assert.strictEqual(+m[1], jedlo + 800 + 181);
});
ok("Plán: súčet dňa obsahuje dosku hlavného stravníka, generátor ju nevidí", () => {
  const app = novy();
  const id = app.RECEPTY.find(r => r.kategoria === "Hlavné jedlo").id;
  app.S.plan[app.datumPre(3)] = { Obed: [id] }; app.S.plan[app.datumPre(4)] = { Obed: [id] };
  assert.strictEqual(app.doskaPlan(4), 400);
  assert.strictEqual(app.doskaPlan(3), 0);
  app.__orig.renderPlan();
  const suma = app.document.getElementById("plan-table").innerHTML.split('class="suma"')[1] || "";
  assert.ok(suma.includes("🧀 +400"), "piatok v súčte dňa ukáže dosku");
  assert.strictEqual((suma.match(/🧀/g) || []).length, 1, "štvrtok dosku nemá, prázdna sobota tiež nie");
  assert.ok(!/doska/i.test(app.generujJedalnicek.toString()), "generátor nesmie čítať dosku");
});
ok("normalizácia: poškodené nápoje a limity sa vynútia", () => {
  const app = load({ stav: { napoje: [{ d: "x", ml: 5 }, { d: "2026-11-20", ml: "500", pct: 999, os: "1);alert(1" , kcal: -3 }, null, "a"],
    profil: { stravnici: [{ nazov: "A", kcal: 2000, doska: "<img>", alkTyz: 99999 }] } } });
  assert.strictEqual(JSON.stringify(app.S.napoje), JSON.stringify([{ d: "2026-11-20", os: 0, ml: 500, pct: 100 }]));
  const p = app.S.profil.stravnici[0];
  assert.strictEqual(p.doska, undefined); assert.strictEqual(p.alkTyz, 20000);
});
ok("odobratý stravník si berie svoje nápoje, ďalším sa posunie index", () => {
  const app = load({ stav: { profil: { stravnici: [{ nazov: "A", kcal: 2000 }, { nazov: "B", kcal: 2000 }, { nazov: "C", kcal: 2000 }] },
    napoje: [{ d: "2026-11-20", os: 1, ml: 500, pct: 5 }, { d: "2026-11-20", os: 2, ml: 40, pct: 40 }] } });
  app.zmazStravnika(1);
  assert.strictEqual(app.S.napoje.map(z => z.os + ":" + z.ml).join(), "1:40");
});
console.log("\nOK — " + n + " kontrol prešlo.");
