const { chromium } = require("playwright");
const path = require("path");
const OUT = process.env.OUT;
const KOMBI = (process.env.KOMBI || "moderne:teply:svetla,kucharka:teply:svetla,zaoblene:more:svetla,kucharka:salvia:tmava").split(",");
const OBR = (process.env.OBR || "domov,planovac,detail,nastavenia").split(",");
(async () => {
  const b = await chromium.launch({ channel: "msedge" });
  const p = await b.newPage({ viewport: { width: 393, height: 850 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const chyby = []; p.on("pageerror", e => chyby.push(String(e)));
  await p.goto("file:///" + path.resolve("kucharka.html").split(path.sep).join("/"));
  await p.waitForFunction(() => typeof otvor === "function" && typeof renderPlan === "function");
  await p.evaluate(async () => { S.profil.onboarded = true; await generujJedalnicek(true); toastSkry(); });
  for (const k of KOMBI) { const [pis, pal, tema] = k.split(":");
    await p.evaluate(([pis, pal, tema]) => { S.profil.pismo = pis; S.profil.paleta = pal; S.profil.temaAuto = false; S.profil.dark = tema === "tmava"; applyVzhlad(); }, [pis, pal, tema]);
    for (const o of OBR) {
      await p.evaluate(o => { zavri(); zavriPick(); toastSkry(); window.scrollTo(0, 0);
        if (o === "detail") { prepni("planovac"); otvor(slotIds(1, "Obed")[0], { di: 1, slot: "Obed" }); }
        else if (o === "nastavenia") { prepni("nastavenia"); const d = document.getElementById("palety-box"); d.closest("details").open = true; d.scrollIntoView({ block: "start" }); window.scrollBy(0, -60); }
        else prepni(o); }, o);
      await p.waitForTimeout(450);
      await p.screenshot({ path: OUT + "/v-" + k.replace(/:/g, "-") + "-" + o + ".png" });
    } }
  console.log("chyby:", JSON.stringify(chyby));
  await b.close();
})();
