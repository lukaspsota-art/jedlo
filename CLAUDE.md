# CLAUDE.md — projekt „Jedlo" (osobná kuchárka + plánovač jedál)

Tento súbor je pre Claude Code / vývojára. Vysvetľuje architektúru, build a pravidlá projektu.
Používateľský pohľad je v `PRECO_A_AKO.md` a `NAVOD.md`.

> **Čísla označené ⟳ sa ešte hýbu** — do databázy pribúdajú recepty. Premeraj si ich sám:
> `python3 generuj_kucharku.py` (počty a veľkosť) a `node scripts/metriky.js 30` (výživa, cena).
> Stav, z ktorého tento súbor vychádza: 31. 8. 2026, **1995 receptov ⟳ · 1070 potravín ⟳ ·
> fotky pri 1988 receptoch ⟳ (súbory, `recepty/fotky/` 39 MB, stav 5. 10.) · `kucharka.html` 2,19 MB
> bez fotiek ⟳ · `data/app.js` 345 KB / 3874 riadkov**.

## Čo to je
Osobná **offline webová kuchárka** a **meal-prep plánovač** pre domácnosť (po slovensky).
Jeden samostatný súbor `kucharka.html` sa **generuje** zo zdrojov — neupravuje sa ručne.

## Architektúra (dôležité)
`kucharka.html` je **vygenerovaný artefakt** (je v `.gitignore`). Needituj ho priamo. Zdroje:

```
data/sablona.html   HTML kostra + všetok CSS + placeholdery (__APP_JS__, __DATUM__, __POCET__)
data/app.js         VŠETOK JavaScript aplikácie (vanilla JS, žiadny framework)
                    + placeholdery dát (__DATA__, __POTRAVINY__, __JEDALNICKY__, __FOTO_ZDROJE__)
data/potraviny.json  databáza potravín (výživa, ceny, oddelenia, alergény, balenia, mikroživiny)
recepty/*.json       recepty (1 súbor = 1 recept)
recepty/fotky/       fotky receptov (`<id>.webp`) + `ZDROJE.json` (licencie a atribúcia)
jedalnicky/*.json    uložené týždenné jedálničky
dizajn/tema-bloky.css  zdroj dizajnovej témy (do šablóny ju vkladá scripts/vloz_temu.py)
generuj_kucharku.py  BUILD: poskladá vyššie uvedené → kucharka.html (+ docs/ pre GitHub Pages)
```

## Build (spusti po KAŽDEJ zmene zdrojov)
```
python3 generuj_kucharku.py              # na Windows: py generuj_kucharku.py
python3 generuj_kucharku.py --data=json  # nekomprimované dáta — čitateľný, o ~2,7 MB väčší súbor na ladenie
python3 generuj_kucharku.py --striktne   # varovanie o množstvách sa berie ako chyba (do CI)
```

**Build je brána, nie prekladač.** Padá s nenulovým kódom a slovenskou hláškou pri: pokazenom
JSON-e receptu, recepte bez `id`, duplicitnom `id`, neznámej/chýbajúcej jednotke, pokazenej
potravine, jedálničku s neexistujúcim receptom, chýbajúcej šablóne alebo `app.js`, literáli
`</script>` v dátach aj v `app.js`, placeholderi v dátach a pri syntaktickej chybe vo
vygenerovanom JS. Keď padne, **`kucharka.html` sa neprepíše** — starý build zostane funkčný.

## Ako overiť
- Syntax JS: `node --check data/app.js`
- Celá sada (po každej zmene `app.js`) — **10 sád, 377 pomenovaných kontrol** (4. 10. 2026):
  ```
  node test_vypocty.js && node test_generator.js && node test_nakup.js && node test_ux.js \
    && node test_prepocty.js && node test_porcie.js && node test_jednotky.js \
    && node test_parovanie.js && node test_pravidla.js && node test_odolnost.js \
    && node test_doska_alkohol.js
  node test_regresie.js     # 12 kontrol, MUSÍ hlásiť 0 otvorených chýb
  ```
  (vypocty 37 · generator 19 · nakup 88 · ux 91 · jednotky 15 · parovanie 23 · pravidla 73 ·
  odolnost 31 · prepocty ✓ · porcie ✓)
- **`test_regresie.js` je zoznam už opravených chýb**, nie bežný test. Každá kontrola vie,
  či má prejsť alebo padnúť; keď sa stav zmení, test to povie. Nulu treba udržať.
- **`test_harness.js`** spúšťa SKUTOČNÝ `app.js` s reálnymi dátami v `node:vm` (fake DOM,
  localStorage v pamäti, deterministický `Math.random`). Všetky testy stoja na ňom:
  `const app = require("./test_harness").load({stav:{...}, seed:42}); app.vyzivaReceptu(...)`.
  Pozn.: harness číta `const`-y cez export na konci súboru — nové konštanty, ktoré má vidieť test,
  dopíš do `EXPORT_TAIL`.
- **E2E v prehliadači:** `./e2e/spusti.sh` (Playwright + Chromium, ~400 kontrol; `e2e/testy/`
  je 13 skupín od smoke po tlač). `e2e/screenshoty/` je výstup behu a je v `.gitignore`.
  Na Windows bez stiahnutého Chromia: `PW_CHANNEL=msedge PY=py ./e2e/spusti.sh` (systémový Edge
  + `py` namiesto `python3`). Pozn.: Edge nepreklápa `navigator.onLine` po `context.setOffline`,
  takže jedna kontrola v `11-pwa.js` na ňom padne — vecné offline kontroly hneď za ňou prechádzajú.
- Merania pred/po (výživa, cena, pravidlá generátora): `node scripts/metriky.js 30`
  — jeden seed je ilustrácia. **Na rozhodovanie používaj `node scripts/kvalita.js 24 8`**
  (N seedov × W týždňov), inak meriaš šum ±3 body.
- Kontrola párovania surovín: `node scripts/kontrola_parovania.js [--nenapar|--vsetko]`
- Kontrast farieb: `python3 scripts/kontrast_bloky.py` (padne pri poklese pod WCAG AA)
- Tajomstvá v repozitári: `python3 scripts/kontrola_tajomstiev.py`
- QA sondy (`scripts/qa/`): `nakup_vs_plan.js`, `kcal_deklarovane_vs_suroviny.js`,
  `audit_mnozstva.js`, `nakup_hmotnost.js`, `snacky_10_seedov.js`, `snacky_30tyzdnov.js`,
  `bezpecnost.js` (XSS + poškodený stav), `build_bezpecnost.sh`, `overenie_slubov.js`,
  `vykon_hranice.js`, `dotykove_ciele.js`, `tlac_probe.js`, `prehliadka.js`.
- Otvor `kucharka.html` v prehliadači. Pre PWA/service worker/synchronizáciu spusti lokálny server:
  `python3 -m http.server 8000` a otvor `http://localhost:8000/kucharka.html`.

## Konvencie a nástrahy
- **Offline, single-file:** appka nesmie závisieť od CDN/siete (okrem voliteľnej Supabase
  synchronizácie). Všetko sa vkladá inline — fonty ako `data:` URI. **Výnimka od v32: fotky
  receptov sú súbory** `recepty/fotky/<id>.webp` vedľa HTML (build ich zrkadlí do
  `docs/recepty/fotky/`). Inline by ~2200 fotiek nafúklo HTML z 2 na ~40 MB. `sw.js` ich
  cachuje pri prvom zobrazení (cache-first), takže videná fotka je offline; nevidená offline
  chýba a ostane emoji (`thumbHTML` / `onerror` v detaile). `--fotky=inline` stále existuje.
- **`app.js` nesmie obsahovať literál `</script>`** (rozbil by inline vloženie).
- Po úprave `app.js`/`sablona.html`/dát **vždy** spusti generátor.
- Stav používateľa je v `localStorage` pod kľúčom **`kucharka_v2`** (obľúbené, hodnotenia, poznámky,
  plán, špajza, profil/stravníci, váhy, história varenia…).
- `sync-config.js` je **voliteľný a tajný** (Supabase kľúče) — je v `.gitignore`, needituj do neho
  verejné dáta. Vzor: `sync-config.example.js`, postup: `HOSTING.md`.

## Dáta v súbore sú skomprimované (od v25)
`generuj_kucharku.py` vkladá recepty, potraviny, jedálničky a zdroje fotiek ako **raw DEFLATE
(RFC 1951) + base64** (recepty 4,32 → 1,89 MB, potraviny 0,23 → 0,03 MB; súbor 5,35 → 2,52 MB,
prvé načítanie na 4 Mbit/s 13,5 → 6,0 s).
- Rozbaľuje `_rozbal()` + `_zlInflate()` na začiatku `app.js`. Musí to byť **SYNCHRÓNNE**:
  `RECEPTY` je top-level `const`, od ktorého závisí zvyšok súboru, takže `DecompressionStream`
  (async) sa použiť nedá. `_zlInflate` (~55 riadkov, postup „puff" zo zlib) je **jediná pridaná
  závislosť** — žiadne CDN, žiadna knižnica, `file://` funguje.
- `_rozbal` prepustí hotové pole/objekt bez zmeny → `test_harness.js` aj `--data=json` fungujú.
- Fotky ostávajú inline; base64 WebP sa nekomprimuje, ale ani nezväčší.
- Kontroluje to `test_ux.js` (`_zlInflate` proti `zlib`, 6 vzoriek × 5 nastavení).
- **Placeholder (`__DATA__`, `__POTRAVINY__`, `__JEDALNICKY__`, `__FOTO_ZDROJE__`) smie byť
  v `app.js` PRÁVE RAZ — aj v komentári.** Generátor nahrádza všetky výskyty jedným prechodom;
  druhý výskyt (aj zakomentovaný) vloží dáta druhýkrát a súbor narastie o ~1,9 MB. Build na to
  padne. To isté platí pre `__APP_JS__`, `__DATUM__`, `__POCET__` v šablóne.
- Cena, ktorú treba poznať: JS heap tesne po štarte narástol z 20 na 38 MB (dočasné
  medzivýsledky rozbaľovania). Na telefóne to nie je problém; ak by raz bol, ďalší krok je
  rozbaľovať po častiach.

## Dátové modely
**Recept** (`recepty/*.json`): `id, nazov, kategoria, kuchyna, zdroj, zdroj_url?, porcie, cas,
kcal_na_porciu?, kcal_zdroj?, popis, ingrediencie[{nazov, mnozstvo|null, jednotka, poznamka?,
vsiaknutie?}], postup[], tipy, foto, tagy[], typ?`.
- `zdroj_url` = odkaz na pôvodný recept; detail ho vykreslí ako aktívny odkaz (Varecha aj
  CC BY-SA to vyžadujú).
- **`vsiaknutie` (0–1) na INGREDIENCII** = podiel suroviny, ktorý sa naozaj dostane do jedla.
  Olej na vyprážanie, nálev v pohári, marináda. Do **výživy** ide len zjedená hmota
  (`g × vsiaknutie`), do **ceny a do nákupu vždy plné množstvo** — 600 ml oleja musíš kúpiť celé.
  Je to na ingrediencii, nie na recepte: musaka má 600 ml oleja na vyprážanie (vsiakne ~25 %)
  **aj** 170 g masla v bešamele (zje sa celé). Chýbajúce/neplatné = 1 (dnešné správanie).
  Používané koeficienty: 0,12 nálev · 0,15 cestíčko · 0,18 trojobal · 0,20 kaluž na panvici ·
  0,25 plátky zeleniny · 0,30 marináda. Restovanie, zásmažka a nátierka príznak **nedostávajú**.
  Mäso s kosťou dostane jedlý podiel (USDA refuse): 0,5 hovädzí chvost · 0,55 krídla · 0,7 rebrá
  a paličky · 0,8 stehná s kosťou (zatiaľ len recepty z `scripts/import_knihy.js`).
- `kcal_zdroj` má tri hodnoty: `"vypocet"` (dopočítané zo surovín, nekurátorované),
  `"korekcia_olej"`, prípadne chýba (kurátorované číslo).
- `typ: "vyrobok"` = hotový kúpený výrobok (snacky, viď nižšie).
- Kategórie: Raňajky, Hlavné jedlo, Cestoviny, Polievka, Šalát, Nátierka, Príloha, Pečivo, Snack,
  Dezert, Kokteil, Nápoj.
- **Fotka sa neviaže cez pole `foto`, ale konvenciou súboru.** Ak je `foto` prázdne, build skúsi
  `recepty/fotky/<id>.webp` a do `foto` zapíše názov súboru (`--fotky=subor`, predvolené od v32).
  59 fotiek patrí receptom, ktoré vypadli pri čistke dát vo vlne 3 — `recepty/fotky/` aj
  `ZDROJE.json` by sa mali od nich vyčistiť. `FOTKY_ROZPOCET_MB` platí len pre `--fotky=inline`.
- **Odkiaľ sú fotky:** `scripts/stiahni_fotky.py` — TheMealDB/TheCocktailDB, Wikibooks a od v32
  **full-text Commons (`--zdroj hladaj`)** podľa `scripts/foto_dopyty.json` (`{id: [konkrétny
  anglický/domáci dopyt, záložný]}`, písané ručne — strojový preklad SK názvu na Commons nesadne).
  Len voľné licencie (`VOLNE_LICENCIE`), jeden súbor = jeden recept (okrem kúpených výrobkov
  a behu s `--zdielat`), na šírku má prednosť.
  Fotka je **ilustračná** (druh jedla, nie tento recept). **Od 6. 10. 2026 detail popis/atribúciu
  fotky NEukazuje** (voľba používateľa; `FOTO_ZDROJE` sa ďalej vkladá, len sa nekreslí) a fotku
  ukazuje celú, bez orezu na 16:9. Vybrané
  fotky treba **prezrieť zrakom**; zlú vyhodí `--zamietni id,…` (zapíše súbor do
  `scripts/foto_zamietnute.json`) a ďalší beh `hladaj` vezme ďalšieho kandidáta. Nové fotky
  sú 480×270 WebP q62 (~19 KB), staršie 320×180. Varecha, BBC GF, Allrecipes sú zakázané.
  **Namerané v októbri 2026:** prvé kolo dalo 2128 fotiek, zrakom vyradených 483 (22 %);
  náhrady (`--zdielat`) 492, z nich vyradených 220. Výsledok 1988 receptov s fotkou (88 %).
  Najslabšie sú kúpené výrobky (77 %) — Commons nemá fotky „skyr mango" ani „proteínový nápoj"
  a vracia ľudí v kuchyni či regály.
  **Pixel art (9. 10. 2026): každý recept má obrázok.** Kontrola všetkých 3862 fotiek
  (kontaktné hárky, 8 agentov + ručné overenie) vyradila 151 zlých (ľudia, regály, mapy,
  surové mäso pri hotovom jedle, iné jedlo) cez `--zamietni`; 18 osirelých fotiek zmazaných.
  Recept bez fotky (509: 358 bez fotky + 151 vyradených, väčšinou herné kuchárky bez fotky
  v knihe a kúpené výrobky) dostal **`scripts/pixel_art_fotky.py`**: 96×54 px ×5 = 480×270,
  bezstratové WebP, druh obrázka z názvu (`druh()` — hlavné podstatné meno pred „s/v/na“,
  `hlava_nazvu`), farby zo surovín vážené množstvom, koktaily na bare v správnom pohári.
  V `ZDROJE.json` má `pixelart: true`. Skutočnú fotku namiesto neho: `stiahni_fotky.py
  --zamietni id` a potom `--zdroj hladaj` (pixel art súbor `hladaj` inak nechá tak).

**Potravina** (`potraviny.json`): `kluc`, `oddelenie`, `alergeny[]`, `kcal/bielkoviny/tuky/sacharidy`
na 100 g, `cena100` €/100 g (**`null` = neznáma cena, `0` = naozaj zadarmo**), `g_za_ks?`
(hmotnosť kusa), `g_za_platok?`, `hustota`, `meso`, `balenie_g?`, `balenie_popis?`, `vlaknina?`, `sodik?`.

**Matchovanie (`najdiPotravinu`)**: kľúč musí sadnúť na súvislú postupnosť SLOV názvu; skloňovanie
sa rieši kmeňom kľúča + prefixom slova; pri rovnako dlhom kľúči vyhráva ten bližšie k začiatku
názvu. Výsledok je cachovaný.

**Jedálniček** (`jedalnicky/*.json`): `id, nazov, od, ciel_kcal, plan{ "0".."6": {slot: id|[ids]} }`.
`DNI[0] = "Pondelok"` — jedálniček uložený s nedeľou na indexe 0 sa načíta posunutý.

## Kľúčové koncepty v app.js
- `komponent(id)` / `slotIds` — slot v pláne môže mať viac komponentov (hlavné + príloha).
  Príloha-tokeny `prf:*` (PRILOHY) sú virtuálne recepty. **Snackový slot môže mať dvojicu**
  (jablko + orechy), ale oba komponenty sú **skutočné kúpené výrobky**, nie `prf:` tokeny —
  majú vlastnú kartu, vlastný riadok v nákupe aj vlastnú cenu.
  **Príloha sa nedá rozkliknúť, preto jej gramáž aj postup nesie detail hlavného jedla**:
  každý záznam v `PRILOHY` má vlastný `postup[]`, `otvor()` si cez `_prilohySlotu` vytiahne
  `prf:` súrodencov zo slotu do `aktPrilohy` a `renderIng`/`renderPostup`/`spustiCook` ich
  pripoja za hlavný recept. Nový `prf:` token bez `postup[]` je preto polovičný — používateľ
  uvidí gramáž bez prípravy. Kryje `e2e/testy/03-detail.js`.
  **Príloha škáluje cez `aktPorcie`, nie cez vlastné porcie** — inak sa po prepnutí porcií
  2→4 zdvojnásobí hlavné jedlo a ryža ostane na dvoch.
  **Príloha môže byť aj skutočný recept z kategórie Príloha.** `prilohaPre` strieda základné
  `prf:` tokeny (index 0 = doterajšia voľba) s **ručným zoznamom `PRILOHY_RECEPTY`** — 29 receptov
  v 5 rodinách; k ázijskej kuchyni len ryža, knedľa a kapusta len k stredoeurópskej
  (`kuchynaPrilohy`). Zoznam, nie filter: kategória Príloha je zmes (omáčky, nakladačky, chipsy,
  pečivo, celé jedlá ako sviečková) a `diety().veg` je na nej nespoľahlivé — **nový recept-príloha
  sa do generátora dostane až zápisom do zoznamu.** Recept-príloha je varený recept: ide do
  `ctx.pouzite` (bez opakovania naprieč blokmi; `vratSlot`/`prehodSlot` ho uvoľňujú cez
  `_uvolniKomp` pre KAŽDÝ slot, nie len snack), rešpektuje najkratší stupeň pamäte (~2 týždne),
  má vlastný riadok v bunke a `_prilohySlotu` ho pripojí aj do detailu hlavného jedla.
  Druh prílohy je memo na recept (`_prilohaDruh`), profil sa overuje až na vybranom kandidátovi
  (`_prilohaPrejde` cez `_genCache.pril`) — `prilohaPre` je v kľúči cache `jedloVyziva` a
  `receptById` je lineárne. Jedlo so sacharidom (`maCarb`) prílohu nedostane vôbec, preto je
  recept-príloha len pri ~5 % hlavných jedál (28 % poolu potrebuje prílohu, generátor ich berie
  menej). Kryje `test_pravidla.js` D3.
  **Dlaždice `#nutri` sú za SAMOTNÝ recept, `#nutri-spolu` pripočíta prílohu** („S prílohou:
  618 kcal/porcia"). Bunka plánu sčítava `kcalPorcia` za celý slot, takže bez toho riadku
  svieti v pláne 618 a v detaile 420 — dve čísla za to isté jedlo. `porcie` prílohy je 1
  (`komponent()`), takže `vyzivaReceptu(p)` je rovno „na jednu porciu" ako `kcalPorcia`.
  E2E to porovnáva s `mealKcal(slotIds(...)) × pf(...)`, teda nad vykresleným textom.
- `stravniciList()`, `baseDayKcal`, `pocetPorcii` — prepočet množstiev pre viacerých stravníkov
  s rôznymi kalóriami.
- **„%" faktor (`S.planF`, `rescaleDen`, `pf()`) existuje** — jemné dorovnanie dňa na cieľ,
  zovreté na **0,85–1,15**. Množstvá ním NEklesajú: `pocetPorciiDna` ním delí, takže domácnosť
  dostane vždy svoj kalorický dopyt, len rozdelený na viac menších porcií.
- Bloky (meal-prep): `S.hranice[7]`, `bloky()`, `blokDni()`; default A=Po-Ut, B=St-Št-Pi, C=So-Ne;
  varný deň = deň pred blokom. **Rozvrh je nastaviteľný** — 6 predvolieb + vlastné rozdelenie
  (`otvorRozdelenie`), vlastný rozvrh sa dá uložiť.
- Generátor: `generujJedalnicek` → `vyberDoSlotu` (pool + kcal-okno `cielSlotu`/`poolVOkne`
  + turnaj 24 kandidátov podľa `skoreJedla`) → `zlozSlot` → `opravDen` (kcal → poradie jedál →
  bielkoviny) → `zlepsiBielkoviny` / `zlepsiVlakninu` (hill-climb) → `snackyPoDnoch` → faktor.
  - **Bielkoviny aj vláknina sa optimalizujú PO škálovaní** (`denBielkovinyPoSkal`,
    `denVlakninaPoSkal`) — deň so 100 g v 1700 kcal má po zmenšení porcií reálne 85 g.
  - **`vratSlot(denPlan, slot, ctx, zaloha)` je JEDINÉ miesto, ktoré vracia zamietnutú výmenu.**
    Vracia `denPlan`, `ctx.pouzite` **aj `ctx.stopa`**. Keď sa stopa nevrátila, blok si
    zaregistroval bázu/kuchyňu receptu, ktorý v ňom nakoniec nebol — a pool ďalších blokov sa
    tým zbytočne zúžil (to bola príčina R6). Nikdy nevracaj slot ručne.
  - `_pravidlaRanajok(pool, ctx)` — doménové pravidlo raňajok sa uplatňuje aj na **zálohu poolu**
    (`sirsi`). Uvoľniť sa smie len *voliteľné* zúženie (kuchyňa dňa, mäso za sebou),
    nikdy doménové pravidlo.
  - Pamäť medzi týždňami: `nedavneRecepty`, `TYZDNE_PAMATE` 22, `TYZDNE_PAMATE_SNACK` 14.
    `_uplatniPamat` prijme stupeň pamäte, len ak v poole nechá aspoň ~35–40 % receptov —
    dlhšia pamäť, než katalóg unesie, sa **ticho neuplatní**.
  - **Rozpočet / cenový strop:** `_cenovyStrop(p, slot)` s `CENA_LUX = 3,0` je mäkký strop na
    luxus. V bežnom slote sa meria €/100 kcal; **v snackovom slote na PORCII** a s mediánovou
    poistkou — hotový výrobok má 60–150 kcal, takže €/100 kcal mu vyjde vysoké aj pri bežnej
    cene a strop by vyhodil presne skyr, šunku a tuniak, kvôli ktorým slot existuje.
  - **Ceny sa od v31 NEZOBRAZUJÚ nikde** (výslovná voľba používateľa) — ani karta, detail, bunka
    plánu, Nákup, Domov, Výživa, ani kolekcia „Lacné". Cenová mašinéria generátora ostáva
    (`cenaRef`, `_cenovyStrop`, `zlacniDen`, `cenaTyzdna`), ovláda ju jediný prvok: **4 úrovne
    „Rozpočet"** v „✨ Zostaviť jedálniček" (`CENA_UROVNE` → `S.profil.cenaCiel`, bez €):
    Úsporne 2,6 · Bežne 4,2 · Voľnejšie 9 · Na cene nezáleží 0. Kalibrované 4 seedy × 8 týždňov:
    medián týždňa 101 / 107 / 114 / 122 €, výživa na každej úrovni rovnaká (0 % dní pod 80 g).
    Brzda sa nasycuje (3,2 ≈ 2,6 a 5,5 ≈ 4,2), preto tie hodnoty — nemeň ich bez merania.
  - **Filter zdrojov (v26, TVRDÝ od v31):** `S.profil.zdrojeOff` je „|"-oddelený zoznam vypnutých **rodín**
    zdrojov (vedľa toho je v Receptoch obyčajný filter `#f-zdroj` „Všetky zdroje", plní ho
    `naplnKuchyne` len zapnutými rodinami); rodinu vyrába `zdrojRodina(r)` (prvý segment pred pomlčkou, bez zátvorky a bez
    rímskeho dielu — z 2200 rôznych polí `zdroj` vypadne 23 rodín), zoznam pre Nastavenia
    `zdrojeList()`. **Gate je v `prejdeProfil`** (v31, používateľ chcel „nikde"): vypnutý zdroj
    nie je v Receptoch, hľadaní, pickeri, návrhoch, 🎲, generátore ani na Domove. Recept, ktorý
    už je v pláne, ostáva (plán číta cez `receptById`, ako pri skrytých). Poistka je
    v `zdrojeOffAktivne()`: vypnuté VŠETKO = filter neplatí (inak prázdne Recepty aj plán).
    **Kúpené výrobky (`jeVyrobok`) sú z filtra vyňaté** a `zdrojeList` ich nepočíta — rodina
    „Kaufland" je 187 snackov a jej vypnutie by nechalo snackový slot bez výrobku (generátor
    by doň dal guláš). UI = chipy v sekcii
    „📚 Zdroje receptov" **v Nastaveniach** (`renderZdrojeBox` / `ulozZdroje`, vzor je
    `renderSlotyBox`). **Nesmú to byť chipy:** v generátorovom okne znamená `.chip.active`
    u „Dni bez varenia" VYPNUTÝ deň, takže tá istá tmavá bublina by u zdrojov znamenala presný
    opak — a používateľ nevedel, či označená = povolená. Zaškrtnuté políčko so štítkom je
    jednoznačné. Zapisuje sa hneď pri kliknutí, nie až na „Uložiť nastavenia".
  - **`genUniverzum()`** je pool, z ktorého vyberá slot, a Nastavenia z neho hlásia počet
    (`zdrojeStav()`) — jedna funkcia, takže číslo pod prepínačmi nemôže klamať. Bez tej vety sa
    nedalo overiť, či filter vôbec zabral. Hlásenie zvlášť pomenúva stav „vypnuté je všetko":
    filter sa vtedy neuplatní a počet neklesne, čo treba priznať.
- Hľadanie (`hladaSedi`): najprv celý dopyt ako **frázu** nad haystackom (názov + popis + tagy +
  ingrediencie + kuchyňa + kategória + rodina zdroja), potom **AND cez tokeny** — `kura ryza`
  aj `cicer, paradajka` vracia recepty, ktoré majú OBE suroviny.
  **Od v32 (audit 30. 9.) sa páruje TVAR SLOVA, nie voľný prefix** (`_tvarSlova`: kmeň +
  skutočná koncovka z `_TV_OK`, od 4 znakov aj začiatok slova pre písanie po písmenkách).
  Voľný prefix 3–5 znakov chytal maslo pri „mäso“ (579 z 872 výsledkov) a zeleninu pri „zeler“.
  `SYNONYMA` (vajce/vajíčko, kinoa/quinoa, zeler/celer…) platia obojsmerne aj pre zákazy,
  `DRUHY` (huby → šampiňóny…) len v hľadaní. Dopyt rozumie **„bez X“ a „-X“** (`_dotaz`);
  „bez mäsa“ = 🌱 veg. `hladaSkore` radí podľa poľa zhody (názov 3 > tag/kuchyňa/kategória 2 >
  surovina 1 > popis/zdroj 0) v mriežke aj v pickri a `hladaSuroviny` píše na kartu „🥕 sedí: …“.
  Kúpené výrobky sú v kolekciách a pri radení (okrem A–Z) skryté za prepínačom `#vyrobky-prep`.
  Prázdny výsledok (`prazdnyHTML`) radí a priznáva zhody vo vypnutých zdrojoch/skrytých.
- **„🍳 Čo uvarím z toho, čo mám" (v32)** — okno z Domova (`otvorCoUvarim`, zo Špajze
  `otvorCoUvarim(true)` pripíše platné zásoby). Zoznam sa pamätá v **`S.mamDoma`** a je zámerne
  NEZÁVISLÝ od `S.domaNakup` („Mám doma" v Nákupe) — čo napíšeš sem, nákup nezmenší.
  `coUvarim(tok)`: bez kúpených výrobkov a nápojov, `chyba ≤ 2 && mame > chyba`, radenie
  chýba ↑ → využité ↑ → obľúbenosť. **Soľ, korenie (≤ 25 g), voda a olej** (okrem oleja na
  vyprážanie) sú `_samozrejme` — nerátajú sa ani do „mám", ani do „chýba". Kryje `test_ux.js` v32
  a `e2e/testy/01-smoke.js`.
- **„🍸 Môj bar" (v33, ako appka My Cocktail Bar)** — okno `otvorBar()` z Domova (⋯ Viac),
  globálneho „⋯ Viac" a z Receptov pri chipe Kokteil (`#bar-cta`). Zaškrtnuté suroviny sú
  v **`S.bar`** („|"-zoznam KĽÚČOV potravín, nie textu). Checklist (`barKatalog`) aj skóre
  (`barSkore`) idú z jedného `barKluc` = `kanonKluc(najdiPotravinu())`, takže sa nerozídu.
  Surovina bez množstva = ozdoba a nepočíta sa; ľad/voda/cukor/soľ sú samozrejmosť.
  Sekcie: namiešaš hneď · chýba 1 vec · `coDokupit` (vec, ktorá ako JEDINÁ chýba najviacerým
  drinkom). Chipy podľa `zakladDrinku` (alkohol s najväčším množstvom; Campari/vermút/bitter =
  „Aperitívy a bitter"). `BAR_NAHRADY`: všeobecnú „Whisky"/„Rum" v recepte splní konkrétny druh
  (bourbon, škótska, biely/tmavý rum), opačne nie; biely a tmavý rum sú dve fľaše. Do nákupu cez
  `pridajDoNakupu` (spoločné s „Čo uvarím"). **Nový kokteil musí mať každú tvoriacu surovinu
  s číselným množstvom a názov, ktorý sadne na potravinu** — inak ho bar nevidí. Kryje `test_ux.js` v33.
- Špajza: `S.spajza`, expirácie, min. zásoby → nákup, `odpisRecept` (FIFO podľa expirácie),
  `zasobaPlatna` (expirovaná ani záporná zásoba nezmenšuje nákup, nepočíta sa do odpisu ani do
  `chybaDoMinima` — „🧊 Doplniť zásoby“, Domov, riadok špajze).
  **Od v32 sa špajza páruje jedine cez `spajzaSedi`** (nákup, `mamVSpajzi`, odpis cez
  `spajzaKandidati`): pri známej potravine rozhoduje zhodný kanonický kľúč a `jeDoma` odmietne
  prídavné meno na -ový/-ová („Cesnakový dresing“ ≠ cesnak, „Kokosové mlieko“ ≠ mlieko). Dovtedy
  `includes` nechal kokosové mlieko nekúpiť. `nakupItems` rozdelí každú zásobu medzi riadky raz
  (mapa `zost` v `spajzaGramy`). Odpis po varení berie porcie bloku × veľkosť porcie (do v32
  porovnával objekt `aktualny` s id, takže vždy odpísal porcie receptu).
- **Synonymá potravín (v32):** potravina môže mať `kanon` v `potraviny.json` (120 záznamov —
  vajíčk→vajc, kmín→rasca, rožky/rohlík…). Nákup, špajza aj „Mám doma“ zoskupujú cez
  `kanonKluc`, výživa ostáva na vlastnom kľúči. Dovtedy kúpil 30 vajec na 16 (dva riadky).
- **Nákup po várkach (v32):** výber „Nakupujem na: A · B · C“ (`S.nakupVarky={od,bl}`, viazaný na
  týždeň, len pri `blokMode`). `nakupPolozky` nesie `G.po[blok]`, `nakupItems(sel)` (null =
  celý týždeň) ráta len zvolené bloky. `S.nakupCheck[týždeň|kľúč]` je `{blok: kúpené množstvo}`
  (staré `true` = kúpené celé); keď plán narastie nad kúpené, riadok sa vráti ako „dokúpiť +X“.
  Obrazovka aj kopírovaný text idú z jedného `nakupZoznam` — jeho `spolu/hotovo` je JEDINÉ
  pravidlo pre počítadlo, prúžok aj 🎉 (dochucovadlá a to, čo kryje špajza, sa nerátajú).
  „📥 Kúpené do špajze“ (`kupeneDoSpajze`) presunie odškrtnuté s balením a odhadom expirácie.
  Ručná položka má `tyzden`. Od 24. 11. riadok ukazuje presné množstvo, nie balenie (viď „v35 — nákup bez balení“).
- Nedeliteľné jednotky (ks/rožok/žemľa/plátok) sa zaokrúhľujú **nahor** (`ceil`, od v32 —
  `round` kupoval 1 ks namiesto 1,32), a to až na **súčte** v nákupe, nie po receptoch.
- Jednotky → gramy: `gZaJednotku` (jediné miesto), `gramy` a `gramyNaJed` sú navzájom inverzné.
- Ceny: **jedna funkcia `cenaTyzdna(mode)`** — `"spotreba"` (domácnosť), `"balenia"` (celé
  balenia), `"osoba"`. `dovodBezCeny(G)` je jediné miesto, kde sa rozhoduje, či je cena neznáma.
  Obe slúžia generátoru a testom — na obrazovku sa od v31 nevypisujú (ani „? cena").
- **Hodnotenie a obľúbené (v31) sú váha výberu, nie len štítok.** `S.hodn[id]` 0,5–5 (polhviezdy),
  `S.fav[id]` ∈ {0,5; 1} — ★ na karte má tri stavy ☆ → ½ → ★ (`toggleFav`, `favStupen`; staré
  `true` = 1, polovica je `aria-pressed="mixed"`). `oblubenostVaha(id)` = `3^(h−3)` × {1; 1,3; 1,8}:
  nehodnotené = 3★ = 1, 5★ = 9, 1★ = 0,11. Násobí `_vahaVypocet` (generátor, 🎲 slot aj blok),
  radí „Čo variť dnes" a posúva 4 návrhy v „Aké jedlo?". Do v30 bolo `w=1+hodn`, takže aj 1★
  bolo zvýhodnené oproti nehodnotenému. Od v32 má aj člen `GEN_SK.hodn` (0,3) v `skoreJedla` — keď
  kcal-okno a kotvy zúžia výber, samotná váha pri vstupe do turnaja nerozhodla (lift klesol na
  1,2×). Namerané 4. 10.: 5★ obed 2,5–2,9× častejšie, 1★ 0,3×, bielkoviny bez zmeny; „nie stále"
  drží pamäť (žiadny 5★ obed dvakrát za 12 týždňov). Kryje `test_generator.js` H1.
- **„🚫 Už nezobrazovať" = `S.skryte`** (v31 premenované z „Skryť z generátora", ktoré klamalo —
  `prejdeProfil` skrytý recept vylučuje VŠADE: Recepty, hľadanie, návrhy, generátor). Dá sa aj
  z plánu cez „⋯ viac" (`nezobrazovatVSlote` — skryje a v bloku hneď vymení). Vracia sa
  v Receptoch cez filter „🚫 Skryté"; toast to pri skrytí hovorí.
- **V detaile receptu je pod popisom LEN ⚠ alergény** (v31). Bielkoviny/100 kcal, podiel dňa,
  sezóna, akcia, diéty ani „priprav vopred" tam nie sú — diéty a sezóna ostávajú na karte.
  Od v32 je alergén neutrálny `.badge.alerg`; `--signal`, ⚠ a text („máš bez lepku“) dostane až
  `.zrazka` = zrážka s profilom (lepok, mlieko, ryby, zakázaná surovina).
- **↩ Späť a zámky (v32).** Akcia, ktorá mení plán (🎲 jedla/bloku, odobrať, ✎ zmeniť, už
  nezobrazovať, generovať/Zamiešať, vyprázdniť, skopírovať, zjednotiť bloky), volá pred zmenou
  `zapamatajTyzden()` a na konci `toastSpat(msg)` — jedna úroveň, toast má skutočný `<button>`.
  `S.zamky[iso][slot]` drží **id jedla** (iné jedlo v slote zámok automaticky zruší; je
  v `SHARED_FIELDS`). Kotva (🔒 alebo „Zachovať“) je v generátore `ctx.pevne` a každý opravný
  prechod si ju vyradí cez `_pevny(ctx,s)` vo VOLAJÚCOM, nikdy nie v `prehodSlot`/`vratSlot` —
  nový prechod musí stráž dostať tiež. 🎲 vyberá ako generátor (`_ctxSlotu` + `_cielSlotuVDni`
  + `_poolVyberu` + doplnok snacku). Pravidlo pre rozsah dní platí pre celý blok, ak ho má
  ktorýkoľvek deň, kedy sa je doma (`pravidloPreDni`); „Dorovnať dni na cieľ“ vypína už len faktor.
- **Vlastný recept (v32)** sa ukladá surový (migrácia `escV` 3) a upravuje sa tým istým formulárom
  (`novyRecept(id)` / `ulozNovyRecept(id)`, v detaile „✏️ Upraviť“). `normalizujStav` cez
  `normVlastnyRecept` vynúti tvar (id `[\w-]`, ingrediencie objekty so string `nazov`, `zdroj_url`
  len http(s)); poškodený recept appku nezloží. Načítaná šablóna / „Skopírovať minulý týždeň“
  (= predchádzajúci kalendárny týždeň) vymení cez `_vymenNevhodne` jedlá, ktoré neprejdú
  `prejdeProfil`, a povie to.
- **Hodnotenie (v32)** je `role="slider"` (šípky po 0,5) s cieľmi 44 px: ťuk = celá hviezda,
  druhý ťuk na tú istú = pol. `hodnot()` mení detail aj karty NA MIESTE, bez `otvor()`.
- Nákup po oddeleniach: `PORADIE_ODDELENI` je len **predvoľba Kauflandu**. Skutočné poradie dáva
  `poradieOddeleni()` podľa `S.obchod` (`kaufland` / `lidl` / `vlastne`); vlastné poradie sa
  prestavuje šípkami ↑↓ v paneli „🏪 Trasa obchodom" a `ozdravPoradie` ho dopĺňa a čistí voči
  `PORADIE_ODDELENI`, takže nové oddelenie nikdy nevypadne.

## Bezpečnosť a odolnosť (nerozbi to)
- **Normalizácia stavu podľa typov.** `STAV_TYPY` popisuje očakávaný typ každého kľúča a
  `normalizujStav(o)` z neho vyrobí platný stav. Appka sa **nedá zložiť poškodeným
  `localStorage`** — overených 28 druhov poškodenia (nevalidný JSON, prázdny reťazec, `null`,
  pole, číslo, boolean, `plan` ako reťazec, `spajza` s NaN, 50 kB reťazec v profile, **pokus
  o prototype pollution**, poškodené vlastné recepty). Vždy: mriežka sa vykreslí, `kcal` sa vráti
  na predvolenú hodnotu, stav sa prepíše validným JSON-om, **0 chýb v konzole**.
  Keď pridávaš nový kľúč do `S`, pridaj ho do `STAV_TYPY`. Kryje to `test_odolnost.js`.
- **Escapuje sa pri VYKRESĽOVANÍ, nie pri zápise** — `escHtml()`. Escapovanie pri zápise kedysi
  deformovalo dáta (uložené „Kuracie &amp; ryža" sa nedalo nájsť podľa vlastného názvu a vo
  varení sa doslova svietilo `&amp;`); `unescHtml` beží raz nad starými stavmi (`S.escV`).
  Overené: 0 prienikov zo 16 XSS pokusov cez 8 vstupov (meno stravníka, názov jedálnička,
  poznámka, vlastná položka nákupu, vlastný recept, špajza, watch-list, názov rozvrhu).
- **`uloz()` zlyhanie neprehltne** — pri plnej kvóte alebo v súkromnom okne ukáže toast
  a appka kreslí ďalej.
- Build padá na **všetkých 6 nebezpečných vstupoch** (`scripts/qa/build_bezpecnost.sh`).
- V repozitári, v `kucharka.html` ani v `docs/` nie sú tajomstvá
  (`scripts/kontrola_tajomstiev.py`, 2045 súborov, 0 nálezov).

## Vzhľad — dizajnový systém „Bloky" (v24, koncepcia B)
Paleta stojí na jednej myšlienke: **farba = varný blok**. Týždeň má tri bloky a každý má
vlastnú farbu, ktorá ide cez plán, nákup, domov aj varenie — v pláne aj v nákupe hneď vidieť,
na ktorú várku položka patrí. `--signal` je len na STAV (nad cieľom, odobrať, po expirácii),
nikdy nie na identitu. Podklad je teplá šeď `--zem`, nie krém.

Celá téma je JEDEN blok na konci `<style>` v `data/sablona.html` medzi
`/* Bloky theme — start */` a `/* Bloky theme — end */`. Blok pôvodné CSS iba **prebíja**,
nič v ňom nemaže — odstránenie témy = zmazať blok.
- Zdroj témy je **`dizajn/tema-bloky.css`**; do šablóny (aj s base64 fontmi) ju vloží
  **`python3 scripts/vloz_temu.py`** (od v32 píše LF). Medzi v26 a v31 sa téma upravovala
  priamo v šablóne a zdroj zastaral; **4. 10. 2026 je `tema-bloky.css` opäť zhodný so šablónou**.
  Kto mení tému priamo v šablóne, musí CSS dorovnať do `tema-bloky.css` — inak ho `vloz_temu.py`
  pri ďalšom behu zmaže.
- Fonty **Archivo** (nadpisy a čísla, premenlivá váha 400–800) a **Instrument Sans** (text)
  sú base64 `data:` URI, 4 súbory / 106 KB (latin + latin-ext pre každý). Appka musí zostať
  jeden offline súbor — nepridávaj `@import` ani CDN. **Slovenskú diakritiku nesie latin-ext**
  (č ď ľ ň ŕ š ť ž), latin nesie á é í ó ô ú ý a €; bez oboch podmnožín text ochorie.
- **Tokeny:** `--zem --doska --tint --text --text2 --linka --okraj --tlac/--na-tlaci`,
  bloky `--blok-a` (slivka) `--blok-b` (more) `--blok-c` (oliva) + `--na-bloku`,
  `--signal`, `--zlato`, `--akcent`/`--akcent-tlac` (= farba práve zobrazeného bloku),
  `--skala --cil --cil-in --r --r-mala --r-btn`.
  Staré tokeny (`--bg --panel --ink --muted --line --chip --accent --accent-fill
  --accent-dark --warn --gold`) sú na ne **premapované** — pôvodné CSS sa tým prefarbí naraz.
  **Odvodené tokeny (aj `--akcent/--akcent-tlac`) sú deklarované na `:root,body`, nie len na
  `:root`** (v32): `var()` sa dosadí na prvku, kde je vlastnosť deklarovaná, a tmavá téma
  prepisuje bázové tokeny až na `body`. Na samotnom `:root` sa aliasy vyhodnotili zo SVETLEJ
  sady — v systémovej tmavej téme bolo 154 textov pod AA (súčet kcal 1,03:1). Preto aj
  `nastavAkcent` píše inline na `document.body`, nie na `<html>`.
- **Téma má TRI stavy** (`S.profil.temaAuto` + `S.profil.dark`, prepínač „Farebná téma"
  v Nastaveniach): *podľa systému* (predvolené) nedá na `<body>` ANI JEDNU triedu, takže
  rozhoduje `@media(prefers-color-scheme:dark){ body:not(.svetla) }` — a rozhoduje aj keď si
  používateľ prepne tému telefónu neskôr. *Svetlá* a *tmavá* pečiatkujú `svetla` / `dark`
  a systém tým prebijú. Do v26 bol `dark` iba boolean, takže `svetla` sa nastavilo každému,
  kto si tmavú výslovne nezapol — systémová voľba sa preto uplatnila len pri úplne prvom
  spustení a pri každom načítaní bol vidieť blik z tmavej do svetlej.
  Migrácia: kto mal `dark:true`, ostáva na výslovnej voľbe.
  Obe sady tokenov musia byť identické; kontroluje to `scripts/kontrast_bloky.py`.
- **Tmavá téma je LEN tokeny** (v32): pôvodné pravidlá `body.dark X` spred Blokov (zelená paleta,
  `body.dark .btn.primary`) sú zmazané, takže „Tmavá“ a „Podľa systému“ sa vykresľujú zhodne.
  Hodnotu závislú od témy nepíš ako `body.dark X`, ale cez token (vzor:
  `color-mix(in srgb,var(--na-bloku) 28%,transparent)`). Dôsledok: bez bloku témy Bloky by
  výslovná „Tmavá“ nemala paletu — pravidlo „odstránenie témy = zmazať blok“ pre tmavý režim neplatí.
- `python3 scripts/kontrast_bloky.py` číta tokeny priamo zo šablóny a **padne**, ak niektorý
  pár klesne pod WCAG AA (obe témy + natrvalo tmavá plocha varenia). Spusti po každej zmene farieb.
  Tokeny ale nestačia — **`e2e/testy/09-pristupnost.js` meria kontrast VYKRESLENEJ stránky**
  (`meraj()`: 3 stavy témy × 8 obrazoviek na 393×850, vrátane `::placeholder`); tá chytila
  chybu aliasov, ktorú `kontrast_bloky.py` nevidel.
- **Farba nikdy nesmie byť jediný nosič informácie** (WCAG 1.4.1): ku každej farbe bloku patrí
  písmeno A/B/C — `znakBloku(bi)` vyrába `<span class="znak blok-x">A</span>`. Používa sa
  v hlavičke plánu, v riadku nákupu, na Domove, v páse týždňa, v grafe výživy aj vo varení.
  Položka nákupu môže patriť do viacerých blokov naraz — vtedy má viac znakov (**A B C**).
- **Znak bloku NA ploche bloku sa musí obrátiť** (`background:var(--na-bloku);color:var(--text)`),
  inak splynie — týka sa `.dnes-varenie-hero`, `table.plan th.blok-*` a `td.blok-hlava`.

## Štyri režimy hustoty (jadro koncepcie B)
Prepínač **Kompakt / Plánovanie / Obchod / Kuchyňa** je v bočnom paneli (`#rezimy`, na mobile
vlastný riadok pod značkou). Voľba žije v `S.profil.rezim` (je v `STAV_TYPY`, takže prežije aj
poškodený stav), prežije reload a nastavuje na `<html>` atribút `data-rezim`, ktorý mení dva tokeny:

| režim | `--skala` | `--cil` | situácia |
|---|---|---|---|
| Kompakt | 0,82 | 44 px | malý telefón, prehľad — čo najviac obsahu na obrazovku |
| Plánovanie | 1,0 | 44 px | v pokoji, hustejšia informácia, tabuľka týždňa |
| Obchod | 1,22 | 56 px | jedna ruka, košík v druhej, rýchle odškrtávanie |
| Kuchyňa | 1,5 | 64 px | mastné ruky, telefón opretý, veľké písmo |

- `--skala` je nasadená ako **`zoom` na `.content` a `.modal`** — pôvodné CSS má stovky pevných
  px a prepísať ich všetky by bola iná úloha. Pevná navigácia (`.side`, `.botnav`, `.cook`)
  sa nezoomuje, aby fixed-position prvky nezmenili súradnicovú sústavu.
- Preto sú vnútri zoomovanej plochy dotykové ciele `max(44px, var(--cil-in))`, kde
  `--cil-in = var(--cil) / var(--skala)`; mimo nej sa používa `--cil` priamo.
- **Kompakt je jediný režim so `--skala` pod 1,0 a to obracia logiku dotykových cieľov.**
  Čo stojí na `max(44px, var(--cil-in))`, je v poriadku samo (`--cil-in` = 44/0,82 = 53,6 px
  → po zoome naspäť 44 fyzických px). Ohrozené je to, čo tam nestojí a má natvrdo 24 px:
  text a ✕ v bunke plánu (`.pc-btn`, `.plan-cell .pc-x`) a odkazy-tlačidlá (`.lnk`).
  Tie majú v Kompakte vlastnú podlahu **30 px** (30 × 0,82 = 24,6 fyzických px), a to
  `min-height` **aj `min-width`** — zoom zmenšuje obe osi. Selektor tejto podlahy **musí
  ostať úzky**: širšie `.content button` prebije `max(44px, var(--cil-in))` a chipy sa
  ZMENŠIA zo 44 na 25 px. Ak by ju niekto prebil inline štýlom z `app.js`, selektorom sa to
  už opraviť nedá — preto v `app.js` žiadne inline `min-height` nie je.
  Kryje to `e2e/testy/08-mobil.js` (každý zo 4 režimov × 4 obrazovky, podlaha 24 px).
- **Kuchyňa NEPREBÍJA režim varenia** — dopĺňa ho. Varenie sa otvára ako doteraz.
- Režim Obchod skrýva na Nákupe nadpis, podtitul, riadok „+ Pridať / ⋯ Viac", panely
  „Mám doma"/„Trasa obchodom" a poznámku o pokrytí kalórií. V Plánovaní sú späť.
- `h2.h` a `.sub` na Pláne a Nákupe skrýva **Kompakt, Obchod aj Kuchyňa** — jediný režim,
  ktorý ich ukazuje, je Plánovanie. Ktorá obrazovka je otvorená, hovorí spodná lišta.

## Mobilné UI (mobil je hlavné zariadenie)
Cieľové zariadenie: **Nothing Phone (3a) Pro** → CSS viewport **393×850**, breakpoint je `820px`.

**Meradlo (v26, premerané v29):** na 393×870 s naplneným plánom musí byť **prvé jedlo v Pláne
a prvá položka v Nákupe viditeľné bez skrolovania vo všetkých štyroch režimoch hustoty**
(`.botnav` začína na y ≈ 798). Prvé jedlo v Pláne po v29 (blokový zoznam + skrytá horná lišta):
Kompakt **215** · Plánovanie **405** · Obchod **494** · Kuchyňa **575** (pred v29 to bolo
315 / 483 / 621 / 704 v dennom pohľade s hornou lištou). Položiek nákupu nad prehybom: **9 / 5 / 3 / 1** — to je jediný dôvod, prečo
Kompakt existuje, a `08-mobil.js` to drží ako tvrdú kontrolu (`kompakt > plan`).
V Kompakte sú nad prehybom **štyri jedlá naraz** a celý týždeň je 12 jedál na jedno skrolovanie,
nie 28 buniek za siedmimi klikmi.

**Kompakt je informačný režim, nie zmenšenina (v26, zúžené v29).** Dovtedy to bol iba `zoom:.82`
a skrytý nadpis — tie isté informácie, menšie písmo. Miesto, ktoré zoom ušetrí, sa vracia ako DÁTA.
**Od v29 si Kompakt drží už len tesnejšie bunky a skrytý pás `#rozvrh-pas`** (nastavovanie, je
v `⋯ Viac → 🍳 Rozvrh varenia`). `.pc-data` (bielkoviny na porciu; cena od v31 nie je) a skrytý odkaz
„plán varenia →" dostali **všetky režimy** — skrývať dáta pred Plánovaním znamenalo ukázať
v „hustejšom" režime o riadok MENEJ než v zmenšenine. **Hlavička bloku si drží písmeno, názov
aj varný deň — to je obsah**, len už na jednom riadku. Ak pridávaš do bunky ďalší údaj,
patrí do `.pc-data`.

**Horná lišta na telefóne NIE JE (v29).** V26 sa značka a prepínač hustoty zmestili na jeden
riadok; vo v29 zmizli oba — `.side{display:none}` na mobile. Prepínač hustoty zaberal celý pruh
na KAŽDEJ obrazovke, hoci sa režim prepína párkrát za deň (pred obchodom, pri sporáku): cena
trvalá, úžitok príležitostný. Presunul sa do **„⋯ Viac"** (`otvorViac`, dlaždice s názvom aj
popisom situácie, cieľ 76 px), odkiaľ je dostupný z ktorejkoľvek obrazovky na dve ťuknutia.
Ušetrených **66 px na každej obrazovke** — prvé jedlo v Pláne 281 → 215 px (Kompakt).
`h1.brand` ostáva v DOM-e kvôli čítačkám a štruktúre nadpisov. Na počítači je bočný panel
aj s prepínačom bez zmeny.
- `p.sub` je na telefóne na Pláne a Nákupe skrytý; `h2.h` navyše v Obchode a Kuchyni.
- `.plan-topline` drží navigáciu týždňa a prepínač Týždeň/Kalendár;
  `#plan-kontext` má `flex:1 1 190px`, aby sa zalomil prepínač, nie navigácia. **Od v29 majú
  oba chipy textovú menovku** (`.tl` sa už na mobile neskrýva), takže v Plánovaní je riadok
  zalomený na dva — vo voľných 8 px sa menovky nezmestili a holé 📋 / 📆 nikto nevysvetlí.
- `#rozvrh-pas` je na telefóne zbalený na jeden riadok (`prepniRozvrhPas()`, trieda `otvoreny`);
  v Kuchyni je na telefóne skrytý celý (pri sporáku rozvrh nenastavuješ).
- `tr.ctrl-row` (👥 stravníci + ikonky jedál dňa) je na telefóne skrytá, otvára ju
  `prepniPlanCtrl()` z „⋯ Viac" (`body.plan-ctrl`).
- **Na telefóne je Plán BLOKOVÝ ZOZNAM, nie tabuľka dní (v29).** Týždeň má 28 naplnených
  buniek, ale len **16 rôznych jedál**: v bloku je raňajky, obed aj večera jeden variant (to je
  zmysel batch cookingu — navaríš raz, ješ 2–3 dni) a od v29 aj snack. Denný pohľad teda nútil
  preklikať 7 dní, aby človek videl 16 vecí, z ktorých sa 9 opakuje dva- až trikrát.
  `renderPlanBloky()` kreslí 3 karty (`#plan-bloky`), CSS ich prepína cez `body.plan-bloky-on`.
  **Tabuľka ostáva v DOM-e** — kreslí sa na počítači a na papieri, kde je vidieť všetkých 7 dní.
  Keď je `S.blokMode` vypnutý, bloky neexistujú a mobil sa vracia k dennému pohľadu
  (`#plan-den-nav` + `#plan-den-hlava`).
- **Bunku kreslí `planBunka(di,slot)` — jedna funkcia pre obe cesty.** Tabuľka si ju obalí do
  `<td>`, blokový zoznam ju vloží priamo. Bez toho by mal telefón druhé, samostatne sa
  rozchádzajúce správanie. `test_ux.js` preto reže zdroj od `function planBunka(`.
- **Nejednotný blok sa PRIZNÁ.** Keď si človek ručne vymení jedlo v jeden deň bloku, blokový
  zoznam ukáže oba varianty s menovkou dní (`.bk-vynimka`), nie len prvý deň.
- **🎲 pri každom bloku** (`regenerujBlok`) prehodí len ten blok. Dovtedy sa dalo prehodiť buď
  jedno jedlo (`⋯ viac → znova`), alebo celý týždeň (`⋯ Viac → Zamiešať`) — blok, teda to, na čo
  sa človek pozerá, sa prehodiť nedal bez preklikávania slot po slote. Tlačidlo **nesmie mať
  triedu `pc-btn`**: tá má v Kompakte vlastnú podlahu 30 px (= 25 fyzických po zoome).
- **Menovka jedla je v KARTE, nie vo vlastnom stĺpci (v29).** `renderPlan` vkladá do každej
  `.plan-cell` `<span class="pc-slot">` a na mobile sa skrýva celý prvý stĺpec
  (`td.slotname` aj `td.rohova`). Stĺpec bral 88 z 361 px (24 %) na jedno slovo, hoci na
  telefóne je vidieť jediný deň; názov jedla tým narástol zo 197 na 261 px v Plánovaní.
  **Skrývať treba celý stĺpec naraz** — keby ostala jediná bunka bez `data-d`, riadky sa
  navzájom rozídu. Na papieri (A4 = 794 px, teda POD breakpointom) sa stĺpec vracia
  a `.pc-slot` sa skrýva — je tam sedem dní, menovka patrí do stĺpca.
- **`#plan-den-hlava` (v29)** nad tabuľkou hovorí, ktorý deň pozeráš: názov, dátum, odznak
  „dnes" a súčet dňa voči cieľu. Čísla sú tie isté, ktoré ráta riadok `tr.suma` — ten je na
  mobile skrytý (v DOM-e ostáva, čítajú ho testy aj tlač). Dovtedy sa deň dal vyčítať len
  z tmavého chipu „Po" a súčet bol až za štyrmi jedlami. Dnešok má v páse dní aj bodku
  (`.chip.je-dnes`) — **trieda `je-dnes`, nikdy `dnes`** (kolízia s panelom `.dnes`).
- **V Nákupe je `#nakup-list` v DOM-e PRED ovládaním** — pole „Pridať vlastnú položku"
  a panely „Mám doma"/„Trasa obchodom" sú za ním. Do v26 to robilo CSS `order:8/9`, čím sa
  tab rozišiel s vizuálnym poradím o ~5400 px (WCAG 1.3.2): klávesnica prešla cez štyri
  ovládacie prvky skôr, než sa dostala k prvej položke. **`order` sem už nepridávaj** —
  ani pre desktop, kde by to zaviedlo tú istú chybu, len o pár stoviek px.
  Cena: „Mám doma" je pod zoznamom aj na počítači.
- Súhrn nákupu má sekundárne údaje v `<details class="suhrn-viac">`; `renderNakup` mu dáva
  `open` len na počítači (`jeMobil()`). Súhrn od v31 nehovorí cenu, len počet položiek.
- **„🧂 Dochucovadlá a základné veci" (`details.odd.zaklady`) sú ROZBALENÉ** (v31, používateľ
  ich chce mať na očiach). Po každom prekreslení Nákupu sa otvoria znova.
- **Nič sa neskrýva bez náhrady.** Všetko skryté je dosiahnuteľné z „⋯ Viac" alebo rozbaľovacím
  `▾`. Priznaná výnimka: v režime Kuchyňa (1,5×) je nad prehybom názov jedla a začiatok bunky,
  ale nie jej spodok — získať ďalších ~100 px sa dá len skrytím primárneho tlačidla
  „✨ Zostaviť jedálniček", čo je proti pravidlu „jedna primárna akcia na obrazovku".

Ďalšie mobilné pravidlá:
- **Jedna primárna akcia na obrazovku**, zvyšok do `.menu-wrap` + `.menu` („⋯ Viac"). Na mobile je
  `.menu` spodný panel (`position:fixed`), na počítači dropdown. **`.menu`/`.menu-wrap` musia byť
  v CSS definované PRED `@media(max-width:820px)`** — inak prebijú mobilné pravidlá.
- **`<details class="panel mob-zbal">`** = sekundárny panel: na počítači otvorený (`open` v HTML),
  na telefóne ho zavrie `zbalNaMobile()` pri starte. `<details class="panel">` bez `mob-zbal` je
  zbalený všade. Polia vnútra zostávajú v DOM, takže `ulozProfil()` ich vidí aj zavreté.
- **Filtre v Receptoch:** selecty sú v `.f-body`, na mobile ich odomkne `prepniFiltre()`
  (`.controls.f-open`); počet aktívnych filtrov píše `renderGrid` do `#f-cnt`.
- **`app.js` píše farby do INLINE štýlov a inline štýl sa nedá prebiť žiadnym selektorom.**
  Jediné miesto opravy je hodnota tokenu, preto tam smú byť **len tokeny, nikdy hex**.
  Je to **26 miest** (prázdny stav Receptov, prstenec podielu, „Zmazať recept", dátum v páse
  týždňa, súčet kcal v pláne, onboarding, filtre generátora, `stavCiel`, `makroBar`, `ring`,
  dlaždice Výživy, graf, makrá, účet, špajza, graf váhy) — presné riadky sa posúvajú, nájdi ich
  `grep -n "style=.*var(--" data/app.js`.
  Jediné hexy, ktoré v `app.js` smú zostať, sú **`COOK_BLOKY`** — plocha varenia je natrvalo tmavá
  a potrebuje SVETLÉ varianty farieb blokov (svetlá slivka `#6E2A55` by na `#141210` dala 2,3:1
  a tlačidlo „Ďalej" by zhaslo) — a záložná farba manifestu.
- **`--akcent` sa počíta na `<html>`** (`nastavAkcent(bi)` cez `setProperty`), takže sa
  vnútri `.cook` NEprefarbí sám: `var()` v hodnote vlastnej vlastnosti sa substituuje na prvku,
  kde je deklarovaná. Preto `spustiCook()` nastavuje `--akcent` priamo na `#cook`.
- **Dotykové ciele ≥44 px na mobile, nikdy nie pod 24 px** — a to aj na počítači.
  Výnimka: hustá mriežka plánu (`#plan-den-nav`).
- **Nové ovládanie píš ako `<button class="btn">`.** `<span onclick>` nie je dosiahnuteľný
  klávesnicou; chipy/kolekcie/menu to dorovnáva `zpristupniKliky(root)` — **vždy jej dávaj
  koreň prekresleného kontejnera**, nie `document`. `zpristupniKliky` preskakuje skutočné
  `<button>` (nepečiatkuje na ne rolu druhýkrát).
- Karta receptu je **jeden obal** `.card-open[role="button"][tabindex="0"]`, `★` je jej
  **súrodenec**-`<button>` (skutočný button vnútri `role="button"` by bol vnorený button).
- Fokus: po otvorení modálu ide na `✕` (`_fokusDoModalu`), po zavretí sa vracia na prvok,
  z ktorého sa otváralo (`_vratFokus` v `zavri`, `zavriPick`, `zavriCook`, `dlgZavri`).
- **Detail receptu a výber jedla sú na telefóne PANEL ZDOLA (v32)** — `#overlay`/`#pick-overlay`
  v bloku `@media screen and (max-width:820px)` na konci témy. Hore 48 px stlmeného plánu (ťuk
  zatvára), skroluje panel, nie prekrytie (lišta akcií sa lepí na jeho spodok). `max-height` je
  `(100dvh − 48px) / var(--skala)`, lebo `.modal` má `zoom` — bez delenia by v Kuchyni pretiekol.
  Nábeh je `translate` 220 ms **bez fill-mode**: trvalý transform by z panela urobil containing
  block pre `position:fixed` menu `#m-det`. `screen` je nutné — A4 (794 px) spadá pod mobilnú MQ.
  `#dlg-overlay` ostáva v strede, počítač bez zmeny.
- Štýly viaž na **triedu, nie na element** (`select.f` nechalo `input.f` bez štýlu).
- **V bunke plánu je 1 primárna akcia + `⋯ viac`** (`akcieSlotu`), rozdelenie blokov je v `⋯ Viac`
  (`otvorRozdelenie`). Nepridávaj ďalšie mini-linky do bunky — bolo ich 5 a plán vyzeral rozbito.
  **Výnimka od v31: 🎲 `.pc-znova` hneď vedľa názvu hlavného jedla** (výslovná požiadavka) —
  okamžitá výmena cez `regenerujSlot` (celý blok, výber ako generátor, „↩ Späť“). Len na
  telefóne (na počítači `display:none`), 44 px dotyk pri ~26 px v rozložení (záporný okraj
  + `z-index`), raz na slot, v tlači skrytá. Zamknutý slot má namiesto 🎲 značku 🔒.
  **Nemá triedu `rm`** — testy rátajú v bunke presne 2× `.rm`.
  **✕ v bunke od v32 NIE JE** (24 px tesne vedľa 🎲, mazalo celý blok bez návratu) — odobrať
  slot aj prílohu/doplnok je v „⋯ viac“ s rozsahom bloku a „↩ Späť“. kcal a B sú v jednom
  riadku `.pc-riadok` (jedlo 106–114 px namiesto 143–156).
- **„Použiť na celý blok" JE predvolene zaškrtnuté** (v31, výslovná voľba; audit 6. 9. ho
  vypol). Bez toho „✎ zmeniť" v blokovom zozname rozbilo blok na výnimky.
- **Prechod z okna na obrazovku (`zavriPick();prepni(v)`) rieši `prepni`**, nie volajúci:
  `zavriPick` naplánuje `history.back()` na záznam okna, a keby `prepni` pridal nový hash,
  ten back() vrátil predošlú obrazovku. Do v31 sa preto na telefóne **nedali otvoriť
  Nastavenia** (Viac → Nastavenia bliklo a zmizlo, keď bol v URL hash). `prepni` teraz záznam
  okna nahradí (`history.replaceState`). Kryje `08-mobil.js`.
- **Okná sú vrstvy (v32)** v pevnom poradí `dlg-overlay > cook > pick-overlay > overlay`
  (`VRSTVY`), otvorené „⋯ Viac“ je navrchu. História má **práve jeden záznam na každú otvorenú
  vrstvu** (`_zladHistoriu` ju zladí po dobehnutí kliku); Späť aj Escape volajú `zavriVrchnu()`
  = zatvorí len najvrchnejšiu (dialóg = Zrušiť). Všetky okná majú `role="dialog"
  aria-modal="true"`; `_syncModal` doplní `aria-labelledby`, `inert` pod oknom a pascu fokusu.
  Nový typ okna pridaj do `VRSTVY`. Ovládanie prekresľované cez `innerHTML` obaľ do
  `drzFokus(fn)` (nestabilnému prvku daj `data-fokus`) — inak fokus padne na `BODY`.
- **`table.plan` má `<colgroup>`** — `table-layout:fixed` inak berie šírky z riadku s `colspan`
  a stĺpec s názvami jedál zabral 718 px. Na mobile je `table-layout:auto` (jeden viditeľný deň).
- **Mriežka receptov sa kreslí po dávkach 60** (`_gridZoz`, `#grid-viac`, `IntersectionObserver`
  s `rootMargin:600px` + plnohodnotné tlačidlo „Načítať ďalších 60"). Filtre, hľadanie, `#pocet`
  aj `#f-cnt` počítajú nad **celým** výsledkom, nie nad vykreslenou dávkou. Stráž
  `if(!r.width && !r.height) return;` je nutná — Recepty sa kreslia aj keď je obrazovka skrytá.
- **Poradie vrstiev (z-index):** dropdown 20 < menu 40 (70 na mobile) < spodná lišta 50 < prekrytie 60
  < režim varenia 80 < **dialóg 90** < **toast 100**. Dialóg MUSÍ byť nad varením — inak sa „➕ Časovač"
  v kuchyni otvorí neviditeľne a appka čaká na odpoveď. Kontroluje to test v `test_ux.js`.
- **Zakázané suroviny párujú tvar slova (v32)** ako hľadanie (`zakazaneChyta` → `_tvarVSlovach`
  + podreťazec) — voľný prefix zakazoval pri „zeler“ 443 receptov, z toho 344 bez zeleru (dnes 99).
  Zakázané „mäso“ blokuje všetko, čo nie je 🌱 veg. Diétny filter radšej blokuje viac;
  nepridávaj tam čisté `includes` na celý názov, prepustí skloňovanie.
  „🍳 Čo uvarím z toho, čo mám" (`skoreReceptu`, v32) páruje cez **`jeDoma`** — to isté prísne
  pravidlo ako „Mám doma" v Nákupe; `pridajChybajuceDoNakupu` berie jeho `chyba`, vlastnú kópiu nemá.
- **Testuj obrazovky s dátami** — prázdny plán skryl 5 ovládacích prvkov na bunku aj malé ciele.

## Tlač (v25)
V tlači sa rozlišujú **dva druhy tlačidiel**:
- **len akcia** (`.pc-x`, `.pc-ed`, `.nak-i`, `.plan-varenia`, `.rozvrh-upr`, `.rozvrh-bloky`,
  `.plan-zbal`, `.nak-pruh`, panely nákupu) → `display:none`
- **nesie obsah** (`.plan-cell .nm.pc-btn`, `.plan-cell .kc.pc-btn`) → **`display:contents`**:
  schránka tlačidla zmizne z rozloženia, text sa vytlačí. **Skryť ich cez `.plan-cell .pc-btn`
  by vytlačilo PRÁZDNY plán** — názov jedla je tiež `.pc-btn`.

Aby sa dala z `.kc` odstrániť ceruzka bez straty čísla, má vlastný obal
`<i class="pc-ed" aria-hidden="true">✎</i>`.

**A4 na výšku je 794 px, teda POD breakpointom 820 — v tlači platí MOBILNÁ media query.**
Preto `TLAC_CSS` musí vrátiť všetko, čo mobil skrýva preto, že je vidieť jediný deň:
`.plan-grid` (na mobile ju nahrádza blokový zoznam), `td.slotname` a `td.rohova`
(`display:table-cell`), `tr.suma` (`display:table-row`) a `tr.dni-hlavicka`;
naopak skrýva `.plan-bloky`, `.pc-slot` a `#plan-den-hlava` — na papieri je sedem dní,
takže menovka patrí do stĺpca a jednodenná hlavička by klamala. Tieto pravidlá **nie sú viazané
na `body.tlac-plan`**, lebo plán tlačí aj „Tlačiť týždeň". Pozor: `12-tlac.js` beží na 1440 px,
kde mobilná MQ NEPLATÍ — túto cestu tá sada nekryje a treba ju merať zvlášť na 794 px.
`tlacPriprav()` na čas tlače otvára zbalené `#v-nakup details.odd` (inak by 14 položiek
dochucovadiel na papieri chýbalo) a `tlacUprac()` ich na `afterprint` vracia — obrazovka sa
pod rukami nezmení. Plán a Týždeň sa tlačia **A4 na šírku** (`TLAC_PAGE_SIROKO`), recept a nákup
na výšku. Zaškrtávacie políčka v nákupe sa na papieri **nechávajú** — odškrtáva sa perom.
Stav: **0 ovládacích prvkov** v tlači plánu, nákupu, receptu aj týždňa; kontroluje
`node scripts/qa/tlac_probe.js` a E2E `12-tlac.js` (vrátane poistky, že každá bunka plánu má názov).

## PWA a offline
- `sw.js` beží v režime **stale-while-revalidate**: appka sa otvorí okamžite z cache a na pozadí
  sa **podmieneným** requestom (`cache:"no-cache"`) overí novšia verzia. Bez `no-cache` Chrome
  odpovedá service workeru z vlastnej HTTP cache a nový build sa nikdy nedotiahne.
- Precache nie je natvrdo zapísaný názov súboru — appka pošle SW-u `{typ:"precache", url:location.href}`,
  takže to funguje pre `kucharka.html` (Netlify) aj `index.html` (GitHub Pages).
- `sync-config.js` a `sw.js` sú z cache natrvalo vylúčené.
- `VERZIA` v `sw.js` sa **nemusí** bumpovať pri každom builde (obsah rieši SWR) — len keď treba
  vynútiť vyhodenie celej cache.
- Generátor kopíruje do `docs/` aj `sw.js` (bez neho GitHub Pages nemá offline).
- Synchronizácia je voliteľná (Supabase). Push posúva timestamp **až po overenom úspechu**,
  inak sa stav označí ako nenahratý (`_dirty`) a dotlačí sa pri `online`. Konflikt rieši
  „posledná úprava vyhráva" nad celým blokom `SHARED_FIELDS` — je to vedomý dizajn, viď `HOSTING.md`.

## Doménové pravidlá (batch cooking)
3 bloky/týždeň (A: Ne večer→Ut, B: Ut večer→Pi, C: Pi večer→Ne — **nastaviteľné**),
1 variant/slot/blok, bez opakovania VARENÉHO receptu naprieč blokmi, bez carryover C→A,
4 jedlá (raňajky/obed/snack/večera), poradie kcal **obed > večera > raňajky > snack**,
obed ≠ večera, raňajky sendvič/wrap vo všedný blok a iná báza na blok.
Cieľ ~1400–1450 kcal/os./deň. Pantry staples vždy do nákupu. RecipeTinEats obmedzene.

**Snack je výnimka a nesmie sa do batch cookingu vtiahnuť.**
- **Snack = hotový kúpený výrobok** z Kauflandu. Nič, čo sa varí, mixuje alebo váži.
  Jedno balenie alebo kus = jedna porcia, výživa reálna **na balenie**, nie na 100 g.
  Formát: `kategoria: "Snack"`, `typ: "vyrobok"`, `porcie: 1`, `ingrediencie` jedna položka
  `1 ks`, `postup` jeden krok („Otvor balenie a zjedz."), `cas: "1 min"`, `zdroj: "Kaufland"`,
  tagy `kúpené` a `bez prípravy`. Každý výrobok potrebuje záznam v `data/potraviny.json`
  s reálnou slovenskou cenou 2026.
- **Snack sa VIAŽE na blok, rovnako ako varené jedlá (v29 — OTOČENÉ oproti v26).** Do v29 sa
  losoval na každý deň zvlášť (`snackyPoDnoch`, `_inySnack`), lebo „1 variant na slot a blok"
  je pravidlo *varenia* a tri rôzne jogurty sa navaria rovnako ľahko ako tri rovnaké. Lenže
  **nakupujú sa rovnako ľahko len na papieri**: sedem rôznych výrobkov na týždeň namiesto troch
  znamená sedem otvorených balení a drahší nákup. Cena zmeraná na 30 týždňoch: unikátnych
  výrobkov 119 → **81**, najčastejší výrobok **6× v oboch** prípadoch, dvojíc 31 → **39 %**,
  snackov s čerstvým ovocím 19 → **25 %**. `snackyPoDnoch` dnes už len registruje druh
  základného snacku do `ctx` (pestrosť MEDZI blokmi), per-denné varianty nevyrába.
  Beží stále **až po dogenerovaní všetkých blokov** — keby bežala vnútri bloku, jej voľby by
  cez `ctx.pouzite` zúžili pool nasledujúcich blokov a zaplatili by to hlavné jedlá.
  Pripína to `test_pravidla.js` („snack je v rámci bloku ROVNAKÝ", musí byť 100 %).
- **Snack smie byť dvojica** (jablko + orechy, jogurt + banán). Doplnok dostane výrobok, ktorý
  nie je snack sám o sebe: príliš malý (< 85 kcal) alebo výživovo chudobný (< 4 g bielkovín /
  100 kcal — sem padá holý rožok, holý chlieb, popcorn aj čokoláda). Bielkovinový doplnok
  k ovociu/zelenine/pečivu/orechom, ovocie k mliečnym/syrom/mäsu/sladkému. Voľba je
  **deterministická** (hash id + poradie týždňa) — keď závisela od priebežného `ctx.pouzite`,
  optimalizátor rátal s inou dvojicou, než sa do plánu zapísala.
- `nejednotneBloky()` snackový slot **ignoruje** — „nejednotný blok" je varovanie o tom, že sa
  v bloku varí viackrát, a snack sa nevarí. (Od v29 je snack v bloku aj tak jednotný, takže to
  varovanie by nevyvolal; blokový zoznam na telefóne ale nejednotnosť **prizná** pri každom
  slote vrátane snacku — viď `.bk-vynimka`.)
- Pestrosť snackov sa neriadi kuchyňou (výrobky žiadnu nemajú), ale **druhom regálu**
  (`snackDruh`: ovocie / zelenina / mliečne / syr / mäso / orechy / sušené / pečivo / tyčinka /
  sladké / slané / nápoj).
- Doménové pravidlá stráži `test_pravidla.js` (53 kontrol) na viacerých seedoch:
  `SEEDS=1,2,3,7,42,99,555,20260818 TYZDNOV=6 node test_pravidla.js`.

**Pozor na „soft constraints".** Filtre vo `vyberDoSlotu` majú tvar `if(p.length) pool=p` —
pri prázdnom výsledku sa voliteľné zúženie ticho zahodí (radšej vyplnený deň než prázdny slot).
Doménové pravidlá (raňajková báza, snack = výrobok) sú z tohto vyňaté a vynucujú sa aj na zálohe
poolu. Keď pridávaš pravidlo, rozhodni sa vedome, do ktorej skupiny patrí.

## Nápady na ďalší vývoj
Backlog a inšpirácia z 25 aplikácií: `INSPIRACIA.md`. Otvorené (treba backend/dáta): OCR bločkov,
živé viac-reťazcové letáky, plné mikroživiny, komunitné zdieľanie, AI import z videa,
denník skutočného príjmu (nie plánu), `.ics` export plánu do kalendára.

## Zdroje receptov
**Každý recept má dohľadateľný zdroj** — žiadny `vlastný recept` ani prázdne pole (⟳ dnes 1995):
Varecha.sk 1282 · Fitrecepty (kniha) 303 · Kaufland 235 (z toho 187 kúpených snackov) ·
Wikibooks Cookbook (CC BY-SA) 116 · BBC Good Food 17 · TheCocktailDB 12 · TheMealDB 10 ·
RecipeTin Eats 5 · iné ~15.
- **Kokteily (6. 10. 2026): 217** — IBA Official Cocktails 97 (Unforgettables, Contemporary
  Classics, New Era; `zdroj_url` na iba-world.com, robots.txt povoľuje) a TheCocktailDB 111
  (ručne prepísané: slovenský text, okrúhle ml, vlastný popis — strojový import z roku 2026
  sa musel celý zmazať, `scripts/oprav_napoje.js`). Pridaných 57 potravín (likéry, bittery,
  džúsy, sirupy). Fotky: TheCocktailDB z API, IBA z Commons — `stiahni_fotky.py --zdroj hladaj
  --len id1,id2,…|predpona*` obmedzí beh na vybrané recepty; bez `--len` ide `hladaj` na VŠETKY
  recepty bez fotky.
- **Knihy a časopisy, ktoré používateľ prepíše do JSON** (Jamie Oliver – fritéza, Kaufland FOOD
  5/2026): `import_knihy/*.json` + doplnky v `import_knihy/meta.js` (kategória, popis, premenovanie
  surovín na kľúče `potraviny.json`) → `node scripts/import_knihy.js [--suroviny] [--zapis]`.
  Jednotku zdroja necháva, ak sedí ±25 % s jeho `g_odhad`, inak píše gramy. kcal z knihy sa
  preberá, chýbajúce sa dopočíta (`kcal_zdroj: "vypocet"`).
- **EPUB herné kuchárky (Insight Editions, `Downloads\Kuchárky`, v33):** `py scripts/zber_epub.py
  <kniha.epub> --kod=x` → `import_knihy/epub/x_raw.jsonl` + fotky (gitignore) → preklad agentmi
  podľa `import_web/PREKLAD.md` (sekcia „Knihy“) → `node scripts/import_web.js --staging
  import_knihy/epub/x_staging.jsonl --check|--import` (import skopíruje fotku do `recepty/fotky/`
  a zapíše `ZDROJE.json` s `© vydavateľ`). Fotka = **skutočná fotka receptu z knihy**, nie voľná
  licencia — publikovanie v `docs/` je výslovná voľba používateľa. Fotka sa páruje podľa
  **dvojstrany tlačenej knihy** (značky `page_N`), textúry a herné ilustrácie (< 150 KB) sa
  vyraďujú. Fotka z knihy sa NEoreže (`na_webp(..., orez=False)`, celá do 480×480). Kategória
  `Snack` je pre knihy zakázaná (len kúpené výrobky). **Hotových všetkých 26 kníh (8. 10. 2026)**,
  1 750 receptov; zdroj = „<kniha> – <anglický názov>“. Hearthstone je PDF — raz vyťažený
  jednorazovým skriptom (pypdf: text strany + portrétny obrázok z predošlej strany bez textu), raw
  má pole `text` namiesto `ing/kroky`. Pri importe sa pridávajú potraviny cez kontrolu dopadu:
  nový kľúč nesmie bez overenia zmeniť párovanie starších receptov (`harmanček` je zamietnutý —
  „Harmančekový sirup“ by sa napároval na sušený čaj). Olej na vyprážanie: objem knihy (2–3 l)
  × 0,12 dáva nereálne kcal — píše sa reálna náplň fritézy (~1 l) a pôvodné číslo do poznámky.
- **Varecha.sk:** `robots.txt` povoľuje `Claude-User` (user-initiated fetch), zakazuje `ClaudeBot`
  (training). Content Policy vyžaduje **atribúciu + aktívny odkaz** → preto `zdroj` aj `zdroj_url`
  v každom recepte. Recepty sa parsujú z `application/ld+json` (schema.org Recipe), množstvá sú
  v `recipeIngredient` ako `„názov, 250 g"`.
- **Wikibooks Cookbook (CC BY-SA):** licencia vyžaduje odkaz na zdroj — **všetkých 116 receptov
  má `zdroj_url`** (doplnené vo vlne 3, stránky overené cez API).
- **Anglické portály:** kanonické medzinárodné jedlá berieme z **BBC Good Food**
  (`robots.txt` blokuje len `GPTBot`; JSON-LD má aj výživu) a **TheMealDB** (otvorené dáta,
  kanonické názvy — „Spaghetti alla Carbonara", nie varecha „Carbonara so špenátom").
- **Allrecipes / Serious Eats / Simply Recipes / Bon Appétit (People Inc.) sa POUŽIŤ NEDAJÚ.**
  V `robots.txt` majú `anthropic-ai` aj `Claude-SearchBot` → `Disallow: /` a v hlavičke výslovný
  zákaz TDM, trénovania **aj RAG**. Šesť receptov, ktoré sa cez to prepašovali, bolo vo vlne 3
  prepísaných; **dnes je zo zakázaných zdrojov 0 receptov** — over si to pred každým importom.
- Párovanie SK názvu na anglický index: len **konkrétne názvy jedál** (`dish_query`), generické
  slová („nátierka", „šalát") dávajú nezmysly. Ďalej penalizuj varianty (`vegan`, `keto`,
  `air-fryer`) a zmenu hlavnej suroviny („Kuracie fajitas" ≠ „Chickpea Fajitas").
- Kľúčové filtre proti zlým zhodám: druh jedla (posledné slovo pred predložkou), jadro názvu,
  zhoda bielkoviny a **zhoda kurzu podľa varecha `keywords`** (`Polievky`/`Šaláty`/`Nápoje`…).

## Kvalita dát receptov — čo sa už raz pokazilo
- **„N ks" × celé balenie je chyba, nie prevod.** `scripts/oprav_jednotky_ks.js` kedysi previedol
  „Olivový olej 5 ks" (= 5 lyžíc) na 5 × 920 g = 4600 g. Bežalo to 425× naprieč 307 receptami
  a nákup potom pýtal **2,4× viac jedla, než plán hlásil**. Opravených 252 receptov / 349 zmien
  (`scripts/oprav_mnozstva.js`, dôvod ku každej zmene v `export/opravy_mnozstva.json`).
  **Váha kusa nikdy nesmie byť celé balenie** — `g_za_ks` / `g_za_platok`, nie `balenie_g`.
- **Poistka v builde: `skontroluj_mnozstva`**, prah **700 g jedla na porciu** (bez vody, vývaru,
  bujónu, nálevu, marinády a oleja na vyprážanie; nápoje a kokteily vyňaté). Vypisuje aj jednu
  surovinu nad 700 g na porciu, aj keď celý recept prah nepresiahne. Nie je to tvrdý pád
  (legitímne prípady existujú) — pád si vyžiadaš cez `--striktne`.
- **Nákup vs. plán je dnes 1,15×** (bolo 2,4×). Zvyšok **nie sú poškodené množstvá**: nákup
  nekupuje nič navyše (0,99 voči surovinám), rozdiel je medzi *deklarovaným* `kcal_na_porciu`
  a dopočtom zo surovín — a generátor vyberá podľa deklarácie, takže uprednostňuje recepty
  s podhodnotenou deklaráciou. **Hromadné prepisovanie deklarácií je zamietnuté** (skúšané:
  pomer 1,15 → 1,11, ale medián bielkovín 118,5 → 116,1 g a dní pod 80 g 0 → 2,9 %).
  Otvorená cesta je zúžiť pásmo výberu v `_poolPreSlotVypocet` z ⟨0,5; 2⟩ na ⟨0,7; 1,4⟩.
- **B4 platí:** kurátorovanému `kcal_na_porciu` sa verí; makrá a cena sa škálujú faktorom
  `k = deklarované / dopočítané`, **vláknina a sodík nie** (ich chyba je z chýbajúcich dát,
  nie z hmoty). Rozdiel > 10 % appka priznáva značkou „≈ odhad".
- **Vláknina 22,9 g/deň bola chyba merania, nie méta.** Ťahal ju jeden recept s kilogramom
  chleba na porciu. Skutočnosť je ~18,5 g ⟳ proti odporúčaným 25–30.

## Audit 8. 10. 2026 — 5 rolí (dizajnér, bežný používateľ, výživa, kuchár, kritik) — v34
Appku používajú aj iní ľudia: výživa sa meria podľa EFSA/WHO, nie podľa čísel autora.
- **Diéty platia aj na prílohy:** `prilohaPre` pustí `prf:` token aj recept-prílohu len cez
  `_prilohaPrejde` (→ `prejdeProfil(komponent(id))`); polievka/šalát majú v `_prilohaDruh` POLE
  náhrad (`prf:vajcia`, `prf:zelenina`), nátierka ide cez `natierkaPriloha()`. Šalát s ≥ 20 g
  bielkovín na porciu bielkovinový doplnok nedostane (Niçoise + kuracie).
- **Vegetarián = zakázané „mäso"** (`jeBezMasa`/`bezMasaNastav`, prepínač v uvítaní aj v
  Nastaveniach `#p-veg`) — žiadny nový kľúč stavu. Zakázaná surovina, ktorá je názvom alergénu EÚ
  (orechy, horčica, zeler, sezam, sója…), platí podľa `alergenyReceptu`. Hľadanie „bez lepku" /
  „bez laktózy" je diétny príznak (`_dotaz` → `p.lepok`/`p.mlieko`), nie slovo.
- `potraviny.json`: pšeničná múka už nesadá na `pšeno`; `meso:true` majú aj masť, želatína,
  mäsový vývar/bujón; nové alergény horčica, zeler, siričitany…
- **Predvolený cieľ bielkovín 20 % E** (`B_PODIEL_DEF`, predtým 30 % ≈ 2,4 g/kg). Hustotný bonus
  v `skoreJedla` ostal, takže reálne ~27 % E. Kto chce viac, nastaví „Min. bielkovín".
- **Ryba:** strop ceny 2× vyšší + `GEN_SK.ryba` 0,06 → 0,9–2 rybacie jedlá/týž (bolo 54–67 %
  týždňov bez ryby). 0,3 dalo 3–4,5/týž — batch naťahuje jedlo na 2–3 dni.
- `hodnVaha`: recept so `zdroj` = `ZDROJ_NAVRH` („Jedlo — návrh (neoverený)", 207 receptov
  napísaných strojovo) má polovičnú váhu, kým ho niekto neohodnotí.
- **Plán varenia** delí jedlá cez `skladovanie(k)` na *navar dopredu* (od najdlhšieho) / *priprav
  v deň jedenia* (sendviče, šaláty, surová ryba, pečivo) / *len kúpiť* a hovorí o skladovaní.
- Varenie: `parseCasSek` vie hodiny, „1 hodinu 30 minút", „pol hodiny"; `krokHint` páruje tvar
  slova (`_krokSlovo`). Výživa: dlaždica **Soľ g /5 g** (WHO) namiesto sodíka /2300 mg.
- Nákup: voda a dochucovadlo s spotrebou ≤ 60 g a < 10 % balenia idú medzi „základné veci";
  riadok píše „(do jedál X)" v jednotke balenia; „Nakupujem na:" má viditeľnú menovku.
- Poistky: varovanie pod 1200 kcal, `navigator.storage.persist()`, pripomienka zálohy raz za
  30 dní bez synchronizácie (`kucharka_zaloha_t` / `kucharka_pripomienka_t` mimo `S`).
- Opravené: v `_masoTypVypocet` boli namiesto `\b` znaky backspace (0x08) — „kura" a „ryba"
  sa ako slovo nikdy nechytili. **Pozor pri úpravách cez Bash heredoc: `\b` sa zmení na 0x08.**
- Dáta receptov (651 súborov): 22 názvov podľa zdroja, 100 falošných „vegetariánske", 178
  generických tipov preč, 63 chýbajúcich surovín, 18× „navariť na celý blok" pri surovom/čerstvom.
  Zoznam zmien: scratchpad relácie `fix-recepty/zmeny.json` (nie v repe).
- **Vedome NEZMENENÉ (rozhodnutie používateľa):** repo ostáva verejné (licencie fotiek z kníh),
  herné kuchárky zapnuté, registrácia Supabase ostáva.
- **Akcent je neutrálny:** `--akcent`/`--akcent-tlac` = `--text` (primárne tlačidlo tmavé, v tmavej
  téme svetlé; `kontrast_bloky.py` kontroluje `na-bloku` na `text`). `nastavAkcent()` už nič
  nenastavuje. Farbu bloku nesú len hlavičky blokov, znaky A/B/C, pás dňa a varenie (lokálne).
- **„✨ Zostaviť jedálniček" generuje rovno** (`generujTlacidlo`); dotazník (`otvorGen`) je
  v „⋯ Viac → ⚙️ Nastavenie generovania" na Domove aj v Pláne.
- **Import receptu** vo formulári „+ Nový recept": `parseReceptImport(text,url)` (JSON-LD schema.org
  vrátane `@graph`/`HowToSection`, inak text s nadpismi Suroviny/Postup alebo heuristika),
  `parseIngRiadok` (oboje poradie, zlomky, jednotky → g/ml/ks/PL/ČL…). Odkaz skúsi `fetch` (CORS
  väčšinou nedovolí → hláška). Zdroj a odkaz sa zapíšu do receptu (`_nrZdroj`).
- **Stravník má `typ`** ("" | `dieta` | `tehotna`) a **`veg`** (bool) — `TYP_STRAV`. Citlivá
  domácnosť (`domacnostCitliva`) vyradí z `genUniverzum` aj z príloh jedlá `nevhodneCitlivym`
  (alkohol = oddelenie Alkohol, tatarák/sushi/tiramisu/pečienky/paštéta/plesňové syry/káva); Recepty
  ich ukazujú ďalej. Vegetarián medzi mäsožravcami: `vegPodiel` (kcal), generátor bezmäsité ×3 vo
  váhe + `GEN_SK.vegMix` (54 % bezmäsitých hlavných), nákup cez `ingrediencieNaNakup` (mäso ×
  (1 − podiel) + Tofu), plán a detail píšu `vegNahradaText`.
- **Porcia má KAŽDÉ JEDLO zvlášť** (`faktorySlotov`, rozsah `FAKTOR_SLOT_MIN/MAX` 0,7–1,5; snack 1).
  Generátor vyberá jedlá pre `genCiel(ciel)` (1300–2100 kcal) a skutočný cieľ dorovnajú porcie;
  `rescaleDen` používa tú istú funkciu. `pocetPorciiDna` pri automatike delí **priemerným
  faktorom dňa** (`priemernyFaktorDna`) — deň spolu = dopyt domácnosti, jedlo úmerne svojmu
  faktoru. Namerané (3 seedy × 4 týž.): muž 2500 tuk 37 → 28 % E, červené+spracované 1249 → 714 g
  surového/týž., týždne bez ryby 88 → 25 %; 1200 kcal vláknina ≥ 25 g 37 → 65 % dní; kcal ±10 %
  100 % dní pri všetkých profiloch. Kryje `test_pravidla.js` D9. Bunka plánu píše „väčšia/menšia
  porcia", nie percentá.

### Kolo 2 (8. 10. 2026, 14 audítorov + 3 prieskumy konkurencie) — doplnené vo v34
- **Bunka plánu** = názov + 🎲 + jediné „⋯ viac" (kcal je len text `.kc`); v ponuke `akcieSlotu` navrchu
  🎲 Vymeniť / ✎ Vybrať zo zoznamu / 🍽 Veľkosť porcie / 🔁 Iná príloha (`inaPriloha`).
- **Veľkosť porcie ručne** = `S.planM[iso][slot]` (násobok automatiky, celý blok, ↩ Späť), `pf = auto × planM`;
  `priemernyFaktorDna` počíta z `pfAuto`, takže ručne väčšia porcia nezmenší ostatné jedlá. `rescaleDen` po dňoch.
- **Kusy sa škálujú porciou** (`skalovanaHodnota` = mn × fPocet × fVelkost); zaokrúhľuje sa až zobrazenie/súčet.
- `vhodnyPrePlan(r)` = prejdeProfil + dieťa/tehotná + zmiešaná domácnosť + 🧂 `menejSoli` (> 1,5 g soli/porcia,
  snack > 1 g). Po zmene diéty/stravníka `opravPlanPoZmene` (prílohy aj doplnky), ⚠ v bunke.
- **Stravník** sa normalizuje v `normalizujStav` (nazov ≤ 40, kcal 1000–5000, typ z `TYP_STRAV`, veg bool) —
  `CIEL_DEF`, `KCAL_DEN_MIN/MAX`, `TYP_STRAV` sú preto PRED `let S = normalizujStav(…)` (TDZ!).
- **Dva režimy písma** (`REZIMY=["plan","obchod"]` = Normálne / Veľké písmo); kompakt/kuchyna/„Väčšie písmo" sa migrujú.
  CSS pre kompakt/kuchyna ostáva (staré stavy). Voľba písma je aj v uvítaní.
- **Nastavenia sa ukladajú hneď** (delegovaný `change` → `ulozProfil`), tlačidlo „Uložiť" je preč; kalkulačka,
  váha a okno 16:8 sú v zbalenom `#pokrocile`. **Rozpočet zrušený** (`cenaCiel` = `CENA_CIEL_DEF` pri štarte).
- **Jeden zoznam „mám doma"**: `S.domaNakup` (Nákup aj „Čo uvarím") + platné zásoby Špajze (`mamDomaTok`);
  `S.mamDoma` sa pri štarte prilepí k `domaNakup` a vyprázdni.
- 🏡 `S.profil.domaca` (váha ×3 + `GEN_SK.domaca`) → ~57 % domácich hlavných jedál; `dueSkore` (Grocy 20/10/1 bodov
  za zásobu ≤ 2/5/7 dní) v `expBoost` aj `skoreJedla` (`GEN_SK.dojed`) → zásoby využité 48 → 71 %.
- **Import**: dkg, „pol/štvrť/poldruha", čajová/polievková lyžica, obaly (sáčok, plechovka) s „(400 g)", poznámka za
  čiarkou, `_impNominativ` (2. pád → tvar z `potraviny.json`), v texte navigácia webu preč, „Porcie:", „Čas:", „Postup:".
- **Pocit**: téma „teplý stôl" (svetlejšia `--zem`, 1 px rámy, tóny hlavičiek blokov), `th-mini` fotky v Pláne a na
  Domove, `animuj()`/`vibruj()`/`USPECH`, zdieľané `AudioContext` (3 pípnutia), `body.generujem` + `.gen-pas`,
  „Ako chutilo?" po uvarení, krok „🧺 Priprav si" na začiatku varenia, toast podľa dĺžky textu (so Späť 20 s, Ctrl+Z).
- **Plán varenia**: súčet času, „📅 Deň vopred", „🧊 … v chladničke najviac 2 dni" (`kratkaTrvanlivost`);
  `skladovanie` vie burgre/vyprážané/vaječné → v deň jedenia, strukovinové šaláty → dopredu.
- Otvorené z kola 2: „jem mimo domu" (slot znižuje cieľ), 1 osoba obed = večera, výživa po stravníkoch, týždenný
  strop červeného mäsa, dieťa podľa veku, varenie celého bloku naraz, „Rozdeľ hrniec".

### Kolo 3 (8. 10. 2026, 13 audítorov, známky 6,5–8) — opravené
Správy sú v scratchpade relácie (`audit3/VSETKO.md`). Čo sa zmenilo a na čo nezabudnúť:
- **Jedlo sa v bloku varí raz** — `varenieBloku(dni)` je JEDINÉ miesto, ktoré zbiera jedlá bloku zo VŠETKÝCH dní
  doma a všetkých slotov a sčíta porcie po slotoch ako nákup (`porcieSlotBlok × pf`). Používajú ho plán varenia,
  „Variť celý blok", karta varného dňa na Domove aj detail z plánu (`otvor` → `aktPorcie`). Do kola 3 brali prvý
  deň a prvý slot: jeden hrniec navaril polovicu, víkendový obed pri „mimo domu" chýbal.
- **Jeden hrniec + 🎲**: `_zrkadliHrniec` drží obed = večeru po 🎲 jedla (len dni, kde boli rovnaké) aj bloku.
- **„Mimo domu" je na stravníkovi** (`p.mimo` "Obed|Snack"; `S.profil.mimo` = stará voľba pre toho, kto vlastnú
  nemá). `mimoSloty()` = PRIENIK — slot zmizne z Po–Pi, len keď je preč každý; inak `vahaPritomnych(di,slot)`
  zmenší porcie slotu (kcal pri dorovnaní, hlavy bez neho) a bunka napíše „🏢 Peter je mimo domu". Vypnutý slot
  pre všetkých kreslí `.plan-cell.mimo-domu`, nie „vyp.". `podielOsoby(p,di)` = cieľ dňa osoby vo Výžive.
- **Generátor**: blok s rôznymi cieľmi dní (menza Št–Pi, víkend doma) sa po zostavení dorovná `rescaleDen` po dňoch.
  Čerstvo zostavený týždeň už nehlási „Vymenil som N jedál" — doplnok snacku ide cez `vhodnyPrePlan`.
- **Výživa**: cieľ = `kcal osoby × podielOsoby` (jedlo mimo domu sa nepočíta), rozpad dňa v porciách vybranej osoby,
  `cieloveMakra(kcal, osoba)` (dieťa `TYP_BIEL`), vláknina `TYP_VL` a soľ `TYP_SOL` podľa veku; makrá slovami.
- **Deti**: `maleDieta()` (do 6 r.) vyradí kúpené snacky s celými orechmi, jerky, proteínové (`nevhodneMalym`),
  pálivé jedlá majú váhu ×0,2. Filter pre dieťa/tehotnú chytá `tatar(?!sk)`, pho, mirin. `diety()` pozná mäso aj
  z NESPÁROVANEJ suroviny (`_MASO_NAZOV`). Typ stravníka prepíše kcal len vtedy, keď boli predvolené.
- **Zákazy** rozumejú „bez lepku", „celiakia", „tree nuts" (`zakazaneTokens` odreže „bez"). Zmena diéty v okne
  generovania aj v uvítaní volá `opravPlanPoZmene`, ktorá opraví aj ďalšie už vygenerované týždne.
- **Varenie**: „🧺 Priprav si" je zaškrtávací zoznam (`pripravZoznam`: `kanonKluc` + jednotka, poradie oddelení),
  krok bloku má meno jedla ako menovku a množstvá len z textu kroku (`cookZdroje[i][2]`). Koniec bloku: toast
  o bloku, odpis každého jedla, `akoChutilo([ids])` pre všetky neohodnotené. Štart varenia zavrie toast.
- **Rozdeliť hrniec** (`rozdelHrniec(id,di)`) delí nezaokrúhleným pomerom (deň × slot × kcal osoby), súčet = hrniec;
  je aj v pláne varenia (⚖️).
- **↩ Späť je zásobník 5 snímok** (`_undoZ`) a je v „⋯ Viac → ↩ Vrátiť poslednú zmenu"; Ctrl+Z volá akciu
  PRÁVE SVIETIACEHO toastu (`t._akcia`), nič iné. `toastSkry()`.
- **Bunka**: „⋯ viac" v riadku kcal (`.pc-viac`, 44 px), príloha a 2. výrobok „+ názov" (`.pc-pril`), miniatúra len
  s fotkou, štítok porcie až od ±15 %. Menu Plánu má skupiny Týždeň / Varenie / Tlač (`.menu-sk`).
- **Nákup**: toast po odškrtnutí 4 s, posledné odškrtnutie = `_nakupDokonceny` (🎉, vibrácia, posun na banner).
- **Import**: kilo/„pol kila", KL, „2 x 400 g" = 800 g, „vrecko", porcie kdekoľvek v riadku, ≥ 1, koláč bez údaja
  = 8 (`porcieOdhad` → pole zvýraznené), komentáre/prihlásenie preč, 1. pád podstatného mena len na slovo potraviny.
- **Strop bielkovín** = max(cieľ, min(30 % energie, `B_STROP_G` 115 g)) — bielkoviny sa potrebujú podľa hmotnosti,
  nie energie. Namerané (3 seedy × 4 týždne): 2000 kcal 27,4 → 22,4 % energie, 2500 kcal 21,7 %, kcal 100 % dní v ±10 %;
  profil 1450 kcal / 80 g (test_generator A2) bez zmeny. D7 v `test_pravidla` kontroluje faktor JEDLA v 0,7–1,5.
- Ručná porcia zo zálohy/syncu je zovretá na 0,5–2 (`rucnyMult`). Testy: `test_ux.js` sekcia „Kolo 3".
- **Ostáva z kola 3** (väčšie): strop času varného dňa, desiata do školy so sendvičmi, tlač nákupu na 2 stĺpce,
  stopy orechov v potravinách, lenivé načítanie herných kuchárok (súbor 3,6 MB).

### Kolo 4 (9. 10. 2026) — príprava pred auditom 11 rolí (cieľ ≥ 9/10)
Roly od kola 4: dizajn, používateľ, výživa, kuchár, QA, rodič, prístupnosť, ovládanie, vizuál, pocit, **diabetik 2. typu**
(študent, alergik a senior sú vyradení — rozhodnutie používateľa).
- **🩺 Diabetes 2. typu** (`S.profil.diabetes`, Nastavenia → Diéta + uvítanie): `nevhodneDiabetu` vyradí dezerty,
  sladkosti (`_SLADKE`), jedlo s > 60 % energie zo sacharidov a kúpený snack nad 20 g sacharidov; príloha
  (`_priloha`) ostáva. `skoreJedla` tlmí sacharidy nad 40 % energie jedla (`GEN_SK.dia`) a pridá váhu vlákniny;
  `jedloVyziva` nesie `s` aj s prílohou. Bunka ukáže „X g sach.", Výživa dlaždicu Sacharidy. Namerané 2000 kcal:
  sacharidy 46,5 → 36 % E, jedál nad 75 g sacharidov 75 → 23 z 252, kcal 100 % dní, dezerty 0.
- **🎨 Farebné témy** (`S.profil.paleta`, `PALETY`, `renderPalety`, `data-paleta` na `<html>`): Teplý stôl
  (predvolená), Šalvia, More, Levanduľa, Vysoký kontrast — každá svetlá aj tmavá, mení LEN plochy a text, farby
  blokov A/B/C ostávajú. CSS v `tema-bloky.css` („FAREBNÉ TÉMY"); `kontrast_bloky.py` kontroluje každú paletu.
  Vzorky v `PALETY` sú jediné hexy v app.js mimo `COOK_BLOKY` (náhľad palety, nie farba rozhrania).
- **Soľ a spracované mäso v skóre generátora** (`GEN_SK.sol` 0,5 nad 5 g/deň prepočítané na 100 kcal; rybacie jedlo
  vyňaté; `GEN_SK.maso` aj pre raňajky a snack): 2000 kcal soľ 6,5 → 4,6 g/deň, dni nad 5 g 58 → 33 %,
  spracované mäso 88 → 14 g/týž., týždne bez ryby 3 → 0 z 12.
- **Plán na telefóne:** nadpis, Týždeň/Kalendár (→ ⋯ Viac „📆 Mesačný kalendár", späť „← Týždeň") a rozvrh (→ ⋯ Viac)
  skryté; nad plným týždňom je „✨ Zostaviť" len v ⋯ Viac (`body.plan-plny`) a „⋯ Viac" stojí vpravo pri šípkach
  týždňa. Prvé jedlo 436 → 179 px. **Jeden hrniec = jedna karta** „Obed aj večera · 🍲 jeden hrniec"
  (`planBunka(di,slot,menovka)`).
- **Emoji majú jeden význam:** ☕ raňajky, 🗓️ rozvrh, 👨‍🍳 varenie/plán varenia, 🥕 Čo uvarím, ✎ upraviť.
- **Nákup:** jednotky sa skloňujú (`jednotkaSklon`, `JED_SKLON`: 1 hrsť · 3 plátky · 6 hrstí · 1,5 strúčika),
  balenie z kusov „7 balení po 2 ks", riadok je jedna karta aj s ⓘ, tlačidlo „Len od dneška" (`nakupVyberOdDnes`,
  `nakupOdDnes`) — predvolene ostáva celý týždeň (7 E2E kontrol na tom stojí a ticho skryť várku je horšie).
- **Domov:** deň pred varným dňom karta „📅 Zajtra večer varíš blok X" (príprava vopred, nákup na blok), od piatku
  „🗓️ Budúci týždeň ešte nemáš naplánovaný"; podtitul je dnešok a blok, nie dátum buildu.
- **Kuchár:** `skladajVDen` (burger/tacos/pita s náplňou 45+ min = náplň dopredu, skladá sa v deň jedenia),
  `_CERSTVE` pozná carbonaru, tempuru, fish & chips; `pripravaVopred` číta „24 h", „8–12 hodín", „šesť hodín",
  namáčanie/marinádu; `parseCasSek` vie slovné číslovky, „1–1½ hodiny", „hodinu", „2 a 1/2 hod.". Vegetarián: tofu
  ×1,5, za rybu cícer, veta „pred mäsom odober časť základu" v detaile, pláne varenia aj vo varení bloku.
- **Pocit a ovládanie:** zatváranie okien „duchom" (`_odchodDuch`: stav sa mení hneď, odchádza len kópia bez id
  a ovládania), gestá na dotyk (vo varení potiahnutie = krok, hlavička okna nadol = zavrieť), vstup do varenia
  nábehom, `generujTlacidlo` sa počas zostavovania nespustí druhýkrát, prázdna Špajza a Nákup radia ďalší krok.
- **Prístupnosť:** `_vratFokus` nájde aj prekreslený spúšťač (podľa `_fokusKluc`), 🎲 a 🎲 bloku cez `drzFokus`,
  nový stravník dostane fokus do mena, polia receptu majú čísla riadkov, ✕ okien má meno „Zavrieť".
- **QA:** druhá záložka — `storage` udalosť → táto záložka prestane zapisovať a ponúkne „↻ Načítať"
  (`_cudziStav`); `sw.js` VERZIA = v34; 40 názvov výrobkov bez zátvorky v zátvorke; 5 falošných „vegetariánske".
- Tehotná: pri voľbe typu toast o trimestroch a o tom, čo appka nesleduje. Malé dieťa: exotické kuchyne ×0,5.

### Kolo 5 (9. 10. 2026) — opravy po audite kola 4 (známky 7–8,5), priorita VIZUÁL na telefóne
- **Písmo je voľba** (Nastavenia → Zobrazenie → Písmo, `S.profil.pismo`, `PISMA`, `data-pismo` na `<html>`): Moderné
  (Archivo + Instrument Sans), **Kuchárka** (nadpisy a názvy jedál Lora, zvyšok bezpätkový), Zaoblené (Nunito).
  Téma používa TRI tokeny: `--pismo-nadpis` (nadpisy, názvy jedál), `--pismo-text` (text), `--pismo-ui`
  (tlačidlá, čipy, lišta, čísla, varenie). **Nový font-family píš cez token, nie literálom.** Lora a Nunito sú
  OFL, `dizajn/fonty/`, vkladá ich `vloz_temu.py` (fonty 106 → 235 KB).
- **Témy výraznejšie:** svetlé palety majú farebný podklad, tón aj kartu (`--doska` s nádychom) a vlastný tieň;
  Vysoký kontrast bez tieňa, s rámom a nevyblednutými ikonami lišty. Výber tém ukazuje miniatúru obrazovky
  vo svetlej/tmavej podľa práve zobrazenej (`PALETY[i][2|3]`, `jeTmava()`).
- **Karta varného dňa** = tón bloku + prúžok (ako karta bloku), hlavné tlačidlo vo farbe bloku, vedľajšie obrysové.
  Znak A/B/C sa v nej už NEobracia. Karta sa vyberá podľa toho, koľko dní zostáva do začiatku bloku, aj
  z BUDÚCEHO týždňa (nedeľa = blok A budúceho týždňa); prázdny blok ponúkne „✨ Zostaviť", nie „0 jedál".
- **Bunka plánu** ~112 px: kcal, bielkoviny a „⋯ viac" na jednej osi, bez medzier prázdnych riadkov mriežky;
  štítok porcie len pri RUČNEJ veľkosti (`rucnyMult`); ⚠ povie dôvod (`dovodNevhodne`); po 🎲 zmenená bunka
  zabliká (`data-bunka`, `.vymenene`), posledných 6 hodov sa nevracia (`_hody`), ručná porcia sa zmaže.
  🎲 bloku z tlačidla ide cez `regenerujBlokTlacidlo` (odozva + výpočet po snímke); `regenerujBlok` ostáva synchrónny.
- **Diabetes:** ciele makier 40 % E sacharidy / tuk ≤ 35 % E (`cieloveMakra`), `pridanyCukor` > 10 g a sacharidy
  > 90 g na porciu von, širší `_SLADKE` (s medom, palacinky, granola…), výrobok nad 60 % E zo sacharidov von
  (okrem ovocia), dvojica snackov ≤ 25 g, pokuta za tuk nad 35 % E a za sacharidy nad 45 % cieľa slotu,
  v detaile „🩺 Sacharidy ≈ X g (≈ Y SJ)". Namerané 1800 kcal: sacharidy 40 % E, tuk 34 % E, jedál > 75 g 17/252.
- **Mimo domu v delení:** `jeDomaVSlote(p,di,slot)` — „Na tanier" a „Rozdeliť hrniec" delia len medzi prítomných.
- **Výber jedla zo zoznamu** (picker) ide cez `vhodnyPrePlan`, nie len `prejdeProfil` (dieťa, diabetes, soľ).
- Jedlo nad 5 g soli na porciu generátor neponúkne nikomu; pri 🧂 smie ryba do 2 g.
- **Nákup:** `nakupPolozky` si pamätá výsledok podľa podpisu vstupov (`_npPodpis`: plán týždňa, porcie, domácnosť,
  rozvrh, vlastné recepty) — nový vstup, od ktorého nákup závisí, PATRÍ do podpisu. Voda z vodovodu v nákupe nie je.
- Systémové Späť na prázdny hash = Domov; Plán sa po > 6 h vráti na tento týždeň (`kucharka_view_t`);
  toast pri prepnutí obrazovky zmizne, so Späť trvá 10 s; vo varení je svetlý.
- Kuchár: `krokHint` páruje krátke názvy len ako celé slovo, časovač nad 3 h sa neponúka, súčet času bez čakania
  cez noc, mrazenie od 3. dňa, gramy v „Priprav si" na päťky, ⚖️ s textom a nie pri pečive. Vegetarián: detail,
  „Priprav si" aj kroky idú cez `ingrediencieNaNakup`; pod 40 g mäsa na porciu sa mäso len vynechá.
- Import: „šťava z 1 citróna", „špetka soli", „2 ks vajec", „Názov - 400 g", výzvy webu („Páčil sa ti…") preč.
- **Gestá sledujú prst** (okno nadol, krok vo varení do strán); prah je dráha (120 / 80 px), rýchly švih stačí kratší.
  Spodný panel má úchyt (`.hero::before`, len mobil).
- **Generátor tlačí na kratší varný večer:** `GEN_SK.cas` (0,4) pokutuje jedlo nad 60 min (čakanie cez noc sa ráta
  najviac 2 h). Namerané: bloky nad 3 h 16 → 4 z 36, priemer 176 → 125 min.

### Kolo 6 (9. 10. 2026) — vizuál na telefóne po audite kola 5 (známky 8–9)
- Veľké písmo: „⋯ Viac" Plánu je len ikona (`.viac-tx`), ▶ týždňa sa zmestí. Riadok kcal v bunke je na jednej
  základnej línii, nezalamuje sa a „⋯ viac" (`margin-block` záporný) nepridáva výšku.
- Kuchárka dôsledne: karta varného dňa, názvy jedál na Domove a vo Výžive idú cez `--pismo-nadpis`; príloha/doplnok
  v bunke 13,5 px písmom textu; polia formulárov `font-family:var(--pismo-text)`; popis receptu bez umelej kurzívy.
- **Domov:** karta prázdneho bloku a „Zajtra varíš" sú tá istá karta ako varný deň (`dnes-varenie-hero` + blok);
  povie „budúceho týždňa", akcia je primárna a robí to, čo sľubuje (prázdny blok = `regenerujBlokTlacidlo`, celý
  prázdny týždeň = bez tlačidla, nesie ho hlavné tlačidlo Domova).
- **Nastavenia → 🎨 Vzhľad a zobrazenie** (`#nast-vzhlad`) má farby, písmo, svetlú/tmavú aj veľkosť (`#velkost-box`);
  „⋯ Viac → 🎨 Vzhľad" ho otvorí (`otvorVzhlad`). `renderPalety` pri zmene len prepína `checked` — prekreslenie
  vyhadzovalo fokus zo skupiny rádií. Písmo sa ukazuje vlastným rezom so vzorkou s diakritikou. Tmavé Šalvia/More/
  Levanduľa majú výraznejší nádych (aj vzorky v `PALETY`).
- **Pixel art** (`jePix` = autor fotky „Jedlo — pixel art" v `FOTO_ZDROJE`): trieda `.pix`, v tmavej stlmený,
  v predvolenom radení Receptov za skutočnými fotkami.
- **Nákup:** riadok = názov + znaky A/B/C ZA ním, množstvo na vlastnom riadku (`.nak-nazov` / `.nak-mn`, pre
  čítačku „ — " v `.sr-only`). Výživa: soľ červená až nad limitom, „blízko limitu" slovom. Čas „100 min" = „1 h 40 min".
- Potvrdenia pomenúvajú akciu (žiadne „OK"); okno akcií jedla má znak bloku; Plán na telefóne otvorí dnešný blok
  (`prepni` → `scrollIntoView`); Späť vo varení dá toast „↩ Pokračovať" (`_cookSpat`).
- Import: tvar, ktorý sám sedí na potravinu, sa nemení — 1. pád od 2. odlíši frekvencia tvaru v surovinách receptov
  (`_impTvarFq`: „klobása" ostane, „citróna" → Citrón). JSON-LD ide cez `_impTxt` (entity, značky, `<p>` = krok).
- Diabetes: kúpená zelenina sa podľa % energie nevyhadzuje, ovocie do 25 g; „sladké podľa názvu" len s pridaným
  cukrom ≥ 5 g / pečivo / sladený výrobok; 🩺 v detaile ráta aj prílohu; náhradný doplnok snacku ≤ 25 g spolu.
- Malé dieťa: `susen\w*( \w+)? mas`, „pikant" je pálivé, `nevhodneMalym` platí aj pre prílohy.

### Kolo 7 (9. 10. 2026) — po audite kola 6 (dizajn 9, používateľ 9, výživa 8,5, kuchár 8,5, QA 8,5, rodič 9,
diabetik 9, prístupnosť 8,5, ovládanie 8,5, vizuál 9,5, pocit 9)
- **Nákup:** odškrtnutý riadok OSTANE na mieste (prečiarknutý, `--text2` na `--tint` — nie opacita, tá padla pod AA)
  a zoznam sa preusporiada až **1,2 s po poslednom ťuku** (`_nakupPrekresli(fokus,val,hot)`); počítadlo a prúžok sa
  menia hneď, posledná položka = hneď 🎉. Druhý rýchly ťuk predtým trafil susednú položku. E2E čaká 1,5 s.
- **Plán:** posun na dnešný blok len pri príchode z inej obrazovky a nad naplneným týždňom; ťuk na otvorený Plán = hore.
  `.pc-riadok` sa smie zalomiť (údaje majú `&nbsp;`, takže sa nelámu „16 g / sach."). Prázdny blok má „✨ Zostaviť",
  toast hovorí „zostavený"; 🎲 bloku maže ručnú porciu len prehodeným slotom.
- **Domov:** pri prázdnom TOMTO týždni sú karty budúceho týždňa tiché (obrysové / skryté) — primárnu akciu nesie
  hlavné tlačidlo; „🥪 V deň jedenia" je oddelené od „🛒 Len kúpiť"; „Zajtra varíš" vymenuje jedlá a má primárny Nákup.
  Pás týždňa: deň hore, kcal pod ním + „kcal na deň".
- **Vzhľad:** svetlá/tmavá sú tri karty (`input[name=p-dark-r]`, id `p-dark-*`), nie select. Téma, písmo aj veľkosť
  sa prelínajú cez `_plynule(fn)` (View Transition s ošetreným preskočením; bez nej / pri zníženom pohybe hneď).
- **Okná na hodnotu** (`promptModal(msg,def,inputmode,okLabel)`) pomenúvajú akciu: Spustiť, Nastaviť, Uložiť, Rozdeliť.
- **Varenie:** zámok displeja `_drzDisplej()` aj po „Pokračovať" a po návrate do appky; Ctrl+Z nespúšťa „Pokračovať"
  (`akcia.nieZ`); skok na jedlo drží fokus; varenie z plánu varenia nechá plán pod sebou.
- **Skladovanie:** šakšuka/shakshouka, huevos, „v pite", šalát s avokádom/ceviche („ryžový ocot" nie je ryža),
  postup s vyprážaním = v deň jedenia; vajce navrch = základ dopredu + „🍳 vajce urob čerstvé pri jedení" (`vajceCerstve`).
  Čakanie (namáčanie, marináda) od 3 h sa do času varného večera neráta („~45 min + vopred").
- **Vegetarián:** tofu/cícer sa sľubuje len pri ≥ 40 g mäsa na porciu, inak „porciu bez mäsa odober pred pridaním X".
- **Výživa/diabetes:** `rybaChyba` 0,25 → 0,5 (týždne bez ryby 33 → 11 % pri 2000 kcal, tehotná 33 → 6 %);
  pokuta za tuk pri 🩺 1,4 od 32 % E, ryba len 0,4; jedlo so ≥ 35 g sacharidov dostane pri 🩺 len `prf:zelenina`
  (`_prilohaDruh` memo s kľúčom `id|d`) — jedál nad 75 g 78 → 35 z 378 (2000 kcal). Tuk pri 🩺 ostáva ~36 % E.
- **Malé dieťa:** šunka, saláma, párky, klobása ako snack nie; `zadusenieText` pridá aj „🌶 porciu odober pred korením",
  je v detaile, v „Priprav si" NAD zoznamom aj v pláne varenia; arašidové maslo a mandľové mlieko ju nespúšťajú.
- **Import:** `_impTxt` najprv dekóduje entity, potom zahodí značky; 1. pád sa porovnáva len s tvarom = kľúč potraviny
  („2 citróny" ostane). Kcal receptu-prílohy v detaile = na porciu × porcie.
- **Prístupnosť:** položka s `.mi` dostane meno z textu (bez emoji), akcia z toastu vráti fokus (`_fokusPoToaste`),
  stĺpec grafu hlási `aria-pressed` aj v Priemere, „Recept: názov" v pláne varenia, 320 px s Veľkým písmom bez posunu.

### Kolo 8 (9. 10. 2026) — po audite kola 7 (dizajn 9, používateľ 9, výživa 8,5, kuchár 9, QA 8,5, rodič 9,
diabetik 9, prístupnosť 8,5, ovládanie 9, vizuál 9, pocit 9)
- **`prepni` číta `_curView` PRED zmenou hashu** — Chromium pri `location.hash` synchrónne spustí `popstate` →
  `zobrazView`, takže Plán si myslel, že už bol otvorený, a nešiel na dnešný blok. Kryje E2E 08-mobil (ťuk v lište).
- **Strata dát (QA):** počas zostavovania `posunTyzden` a 🎲 nič nerobia a generátor po každej prestávke vráti
  `S.viewOd` na týždeň, v ktorom začal (`_od0`). Uvítanie generuje cez `generujTlacidlo` (pás, prestávky, prelínanie).
- **Nákup:** tón odškrtnutého riadku na celom `.nak-row`, sekcia „v košíku" bez opacity; ďalší dotyk v zozname počas
  čakania čakanie predĺži (`_nakHotovo`); klávesnica ostane na ďalšej položke; odznačenie zhasne toast; zoznam má dole
  miesto pre toast.
- **Domov:** hlavné „✨ Zostaviť" je primárne len nad prázdnym týždňom (`renderDnesPlan` prepína triedu); budúci týždeň
  obrysovo, keď je na Domove iná karta; príloha ide s jedlom (šakšuka v deň jedenia → aj jej príloha); pečivo = len kúpiť.
- **Generátor:** úľava rybe (soľ ×1,5 prahu, tuk 0,4) len pre neprážanú rybu do 2,5 g soli a nie pri malom dieťati;
  `rybaChyba` 0,75; 🩺 syrový snack −0,4; 🩺 hlavné jedlo nad 55 % E z tuku von; `_SPRAC` „údené" len pri mäse (nie
  tofu, losos, syr). Vaječné jedlá dostanú pečivo/zeleninu. Namerané (3 seedy × 6 týž.): 🩺 2000 soľ 4,5 g, dni nad
  5 g 30 %, týždne bez ryby 0 %; 2000 kcal bez ryby 11 %, tehotná 6 %.
- **Detail:** „S prílohou" je tvoja porcia (× `aktVelkost`) — to isté číslo ako bunka a 🩺; zoznam na výber pri 🩺 píše
  sacharidy. **Import:** `_impNominativ(n,mnoz)` — pri kusoch ≥ 2 ostane množné číslo, pri gramoch sa 2. pád zmení
  („300 g klobásy" → Klobása); viacslovný kľúč kontroluje aj prvé slovo („smotany na varenie").
- **Vegetarián:** jedna veta celými slovami („odober pred pridaním: klobása, slanina"), náhrada raz; vo varení bloku
  s menom jedla; ingrediencia s odobratou porciou má poznámku „bez porcie pre Jana".
- **Ovládanie:** mesačný kalendár má záznam v histórii (`_kalHist`) — systémové Späť vráti týždeň; menu na telefóne
  skroluje; bodky krokov varenia majú medzeru medzi jedlami; časovač len 1–600 min, po dobehnutí „✓ Vypnúť".
- **Pocit:** „Ako chutilo?" vyplní hviezdy a zavrie po 300 ms; zmena veľkosti písma drží ťuknuté tlačidlo na mieste.
- **Prístupnosť:** lišta bez emoji v menách (`.ic`), „Koniec varenia", `aria-pressed` grafu aj v Priemere,
  písmeno bloku v nadpisoch okien `aria-hidden`, dlhé slová v kartách sa lámu.
- **Vizuál (návrh 7. kola):** farby makier `--makro-b/t/s` (paprika, olej, pšenica), veľkosť písma vybraná rámom,
  Zaoblené názvy 800, Veľké písmo: menšia fotka v Pláne a Výživa v 2 stĺpcoch.

### Kolo 9 (9. 10. 2026) — po audite kola 8 (dizajn 9, používateľ 9, výživa 8,5, kuchár 9, QA 9, rodič 9,
diabetik 9, prístupnosť 8,5, ovládanie 9, vizuál 9,5, pocit 9,5)
- **Fokus z klávesnice:** globálne pravidlo — po kliku z klávesnice (`detail===0`), ktorého spúšťač zmizol, a po
  Escape ide fokus z BODY na zmenené miesto alebo prvý prvok obrazovky (`_fokusPoToaste`). Dotyk a myš bez zmeny.
  Preto E2E 09 začína test skip-linku `a.skip.focus()`, nie `body.focus()`.
- Meno ovládačov bez emoji: `_ikonyMenu` aj na `.btn`, `summary`, `.panel > h3`; lišta bez `aria-label` (meno z textu);
  časovač kroku „Pridať časovač na …", šípky kalendára pomenované. Nákup: fokus po odškrtnutí na ďalšiu položku (opravené).
- **Nákup:** toast po odškrtnutí je BEZ „↩ Späť" („ťukni znova, ak nie") — tlačidlo stálo nad ďalším riadkom a chytalo
  ťuky. Preusporiadanie po 1,2 s je plynulé (FLIP: riadky dobehnú 220 ms).
- **Ryba:** `_rybaVhodna(r)` (neprážaná, do 2,5 g soli) dostane bonus `rybaChyba` 1,0 v týždni bez ryby — AJ pre
  rodinu s malým dieťaťom; `_rybaUlava` (vhodná + nie malé dieťa) uľaví zo soli a tuku. Pri 🩺 je vyprážaná ryba von.
  Namerané (3 seedy × 6 týž.): týždne bez ryby 11–17 % vo všetkých profiloch, 🩺 2000 soľ 4,0 g (nad 5 g 21 % dní),
  spracované mäso v rodine s dieťaťom 4,7 g/týž.
- 🩺: polievka so ≥ 20 g sacharidov bez pečiva, `_nmkVela(r)` (≥ 25 g masla/smotany/kokosového mlieka/slaniny/tvrdého
  syra na porciu) mierna pokuta. Malé dieťa: údené kuracie/šunka ako snack nie; rada „do 6 rokov", kukurica ju nespúšťa.
- **Kuchár:** `maCarb` pozná quiche, calzone, galette, koláč, arepy; pečené mäso nedostane radu o „základe"; poutine,
  kyjevské a chilaquiles sú v deň jedenia; rozdelenie hrnca mäsitého jedla vynechá vegetariána („svoju porciu má zvlášť"),
  hrniec do 50 kg; časovač „✓ Vypnúť" zmaže čip a pípa každých 10 s (najviac 2 min).
- **Domov:** hlavné „Zostaviť" obrysové aj vtedy, keď karta nesie primárnu akciu (sobota: Nákup na blok A);
  prázdny tento týždeň = „Tento týždeň ešte nemáš naplánovaný"; „(na N dni)" počíta dni doma.
- Zostavovanie: týždeň sa zapamätá hneď pri ťuku (`generujTlacidlo`), 🎲 počas zostavovania povie „Počkaj…";
  po zostavení (aj z uvítania) Plán ukáže dnešný blok. Detail: dlaždice „kcal/porcia receptu", keď je porcia iná.

### Kolo 10 (9. 10. 2026) — po audite kola 9 (všetci 9–9,5 okrem dizajnu 8,5 pre regresiu)
- **Regresia kola 9:** `_ikonyMenu` obalí ikonu v `summary` do `span.mi` a `justify-content:space-between` ju odtrhol
  od textu — `details > summary:has(> .mi){justify-content:flex-start}` + šípka `margin-left:auto`.
- **Toast:** šírka podľa obsahu (`left:50 %` ho zúžilo na 197 px), max 360 px, v tmavej s rámom. Nákup: toast bez
  návodu, 1,4 s (zhasne skôr, ako sa zoznam preusporiada po 1,6 s); miesto pod zoznamom len keď toast svieti.
- **🩺 dôvod slovom:** `dovodDiabetu(r)` („sladké", „veľa tuku", „vyprážané", „spracované mäso", „veľa sacharidov");
  `nevhodneDiabetu = !!dovodDiabetu`. Detail aj bunka píšu skutočný dôvod. Jerky je spracované mäso; `_nmkVela`
  pokutuje mierne aj bez 🩺 (WHO < 10 % E platí pre každého).
- „vs cieľ" → „oproti cieľu"; Veľké písmo: „⋯ viac" v bunke len „⋯" (`.viac-sl`); ★ a ⓘ písmom appky; 320–360 px
  bez prekrytia ▶; menu Plánu má na telefóne záhlavie s ✕ (`.menu-hlava`); **Vzhľad je prvý panel Nastavení**.
- Vizuál (navrh9): suroviny v detaile sa vo Veľkom písme zalomia, hrany v grafe makier, „S prílohou" ako tónovaná plocha,
  tmavé miniatúry tém svetlejšie, vzorka „Aa" pri veľkosti písma, šípka „podrobnosti" v Nákupe.
- Domov: prázdny týždeň bez dlaždíc s nulami; pečivo je „Len kúpiť" aj v pláne varenia; „Na tanier (bez prílohy)".
- Fokus: globálne pravidlo len pre skutočný klik (`isTrusted`), spúšťač skrytý `visibility` = zmizol, cieľ mimo
  obrazovky sa posunie do pohľadu; „Vrátiť" a 🎲 bloku počas zostavovania povedia „Počkaj…".
- Pocit: „Uvarené…" nezhasne kvôli „Ako chutilo?", hodnotený riadok zmizne plynulo, ✕ časovača zhasne jeho toast,
  pás ukáže aj blok A (čaká sa na snímku).

### Kolo 11 (9. 10. 2026) — po audite kola 10 (ovládanie, vizuál, pocit 9,5; QA a prístupnosť 8,5; ostatní 9)
- **Odolnosť:** `kcalPorcia(undefined)=0`, `mealKcal` preskočí neznáme id, zmazaný vlastný recept zmizne aj z plánu;
  `STAV_TYPY` má `obchod`, `obchodPor`, `rozvrhy`; `poradieOddeleni` cez `hasOwnProperty` („toString" zo zálohy
  Nákup nezhodí); zmazanie rozvrhu cez `data-id` (id už nie je kód v onclick).
- **Fokus:** Enter/Space na `role=button` volá `t.click()` s `isTrusted=false` — príznak `_klavesKlik` ho počíta ako
  klávesnicu (regresia kola 10); ◀ ▶ týždňa držia fokus; menu vráti fokus na „⋯ Viac" a zavrie sa, keď z neho Tab
  odíde; po zostavení fokus na dnešný blok; po „Ako chutilo?" späť do obrazovky. Ručná položka Nákupu bez „Späť".
- **Strukoviny:** `_strukovina(r)` (cícer/šošovica/fazuľa, nie fazuľka) a `_tyzStruk` — tá istá strukovina v ďalšom
  bloku −0,45 za každé predošlé jedlo. Domácnosť s vegetariánom (6 seedov × 3 týž.): cícer 47 → 23 zo 108 hlavných,
  strukoviny 72 → 50.
- Dátum týždňa „5.–11. 10." (`rozsahTyzdnaKratko`) — ▶ sa zmestí na 320 px. Šípka otvoreného panela späť vpravo
  (`[open]` v šablóne prebíjalo margin). Menu vo Veľkom písme celé na obrazovke. Emoji mimo mien aj pri prepínačoch
  Nastavení, kolekciách a návrhoch. Dlhý odkaz v popise receptu sa zalomí.

### Kolo 12 (9. 10. 2026) — po audite kola 11 (ovládanie, vizuál 9,5; QA 8,5; ostatní 9)
- **Bezpečnosť:** žiadne id rozvrhu v onclick — predvoľby aj vlastné rozvrhy cez `data-id` + `this.dataset.id`
  (záloha s `id:"x');…('"` spúšťala kód); pri štarte ostanú len rozvrhy s id `[\w-]{1,40}` a 7 hranicami.
- **Plán:** slot bez známeho hlavného jedla je voľný („+ pridať"), zmazanie receptu zmaže aj slot, kde ostali len
  prílohy. 🎲 jedla aj bloku pozná strukoviny ostatných blokov (`_strukZPlanu`). Toast so Späť na Pláne 6 s,
  okno akcií jedla ho zhasne. Menu na telefóne má stmavenie (`#menu-zavoj`) — ťuk mimo menu ho len zavrie.
- **Domov v nedeľu** pri prázdnom týždni: hlavné tlačidlo „✨ Naplánovať budúci týždeň" (tento týždeň dnes končí).
- Dátum týždňa všade `rozsahTyzdnaKratko`. Nákup: pridaná položka dá toast s oddelením, zabliká a ukáže sa.

### Kolo 13 (9. 10. 2026) — po audite kola 12 (vizuál 9,5; výživa, prístupnosť 8,5; ostatní 9)
- **Stmavenie pod menu (`#menu-zavoj`) zatvára až na `click`** — na `pointerdown` zmizlo a klik prepadol na prvok
  pod ním (prepol týždeň, odškrtol položku). Menu na telefóne sa zatvorí aj ťahom nadol (len keď je navrchu).
- **`slotIds` vráti `[]`, keď prvé jedlo slotu nepoznáme** — slot je voľný pre bunku, nákup, varenie aj kcal.
  `receptById` je index (`_rbIx`, `var` kvôli volaniu počas štartu), neznáme id ide cez `find` ako predtým.
- **Domov cez víkend:** keď prázdny týždeň končí (začal posledný blok, najskôr sobota), hlavné tlačidlo patrí
  budúcemu týždňu — zostaví ho len prázdny, plný iba otvorí („📅 Otvoriť plán budúceho týždňa"). Karta prázdneho
  budúceho týždňa vtedy tlačidlo nemá (`hbBuduci`). Ikona tlačidla ostáva `.mi` (nie `textContent`).
  Nákup cez víkend ponúkne „📅 Nákup na budúci týždeň →", nedeľná karta varenia „🛒 Nákup na blok A".
  Pripomienka zálohy je karta na Domove (`#zaloha-karta`), nie toast.
- **Nákup:** zrušenie odškrtnutia v 1,6 s okne riadok len vráti (`_nakPocty`), ťuk do 350 ms po preusporiadaní
  sa zahodí (`_nakTicho`). Ručná položka: Enter neroluje, toast „✓ Pridané: X · oddelenie", riadok zabliká.
- **Plán:** voľný slot = prerušovaný štvorec + „+ Pridať jedlo". Keď je hlavný stravník mimo domu, bunka píše
  kcal/bielkoviny prvého prítomného („Jana · 650 kcal"). Po „↩ Späť" fokus a záblesk na bunke akcie
  (`u.bunka`, `_bunkaAkcie`). Toast so Späť pri ovládaní klávesnicou 20 s (`_klavesnica`).
- **Generátor:** tá istá strukovina v inom slote TOHO ISTÉHO bloku stojí −0,45 (`_blokStruk` z `ctx.denPlan`,
  raňajky polovicou); 🎲 jedla ráta aj druhý slot vlastného bloku (`_strukZPlanu(di,slot)`).
  🩺: hustotný bonus bielkovín len do 25 % E (nad tým bez odmeny — pokuta odháňala rybu). Zamietnuté po meraní:
  pokuty za „≈ odhad" a hlavné jedlo pod 15 g bielkovín (jedlá nad 75 g sacharidov 47 → 60/378), prísnejšia úľava
  rybe pri 🩺 (týždne bez ryby 6 → 17–33 %) a soľ `min(2000,…)` (uvoľnila by prah mužovi 2500).
- **Výživa:** `cerveneG` ráta spracovanú hydinu (kuracia šunka, kuracie jerky) — test `_SPRAC` je pred vylúčením
  hydiny. Vegetarián vo Výžive: `vyzivaPreVeg(r)` = porcia + rozdiel vegetariánskej (`ingrediencieNaNakup(r,1)`)
  a pôvodnej verzie zo surovín, riadok „🌱 s tofu". 🩺: sporný recept (q < 0,5) ráta v `dovodDiabetu` sacharidy
  z deklarácie; bunka „≈ X g sach." pri odhade, detail pri spornom nesľubuje SJ. Návrhy pri 🩺 penalizujú tuk
  nad 40 % E, NMK, červené mäso > 150 g a bielkoviny > 60 g. Malé dieťa: prah soli ×0,8, semienka ako orechy.
- **Kuchár:** „napučať" už nie je príprava deň vopred (len sušená strukovina a čas). Opečený toast/chlieb,
  bruschetta, croque, bánh mì a obaľované vyprážané = v deň jedenia. „Priprav si" zlúči kusy a lyžice do g/ml.
- **Text:** `sadzba()` (pevná medzera za jednopísmenovou predložkou) v kartách, bunke, detaile a krokoch;
  `casText` píše „1 h 40 min" nedeliteľne. Zostaviť/Zamiešať menuje týždeň v dialógu. Kalendár na telefóne bez
  pásu týždňa (`body.kal-on`). „📅" v páse týždňa na telefóne bez slova a zalomí sa namiesto orezania.
- `test_harness.js`: `APP_JS=cesta` načíta inú verziu `app.js` (meranie pred/po paralelne).

### v35 (23. 11. 2026) — doska a alkohol na stravníkovi
- Stravník má voliteľné `doska` (kcal na víkendový večer, ≤ 3000) a `alkTyz` (rozpočet alkoholu kcal/týž., ≤ 20 000);
  prázdne = vypnuté. Dni dosky sú spoločné: `S.profil.doskaDni` ("4|5" = Pi, So; "" = žiadny deň).
- **Generátor ich NEVIDÍ** (výslovná voľba). Doska ide do súčtu dňa v Pláne (`tr.suma`, karta bloku — len deň
  s jedlom, porcia hlavného stravníka cez `doskaPlan`) a do Výživy (`d.jedlo` = jedlo, `d.kc` = jedlo + doska;
  „naplánovaný deň" a priemery stoja na `d.jedlo`). Doska je len kcal, makrá nemení.
- Nápoje: `S.napoje` [{d ISO, os = index stravníka, ml, pct, kcal? (z etikety na 100 ml), pivo?}], zapisujú sa
  vo Výžive (panel „Týždeň: jedlo, doska a alkohol", osoba z „Pre koho"). `alkKcal`: etiketa, inak odhad
  ml × % × 0,789 × 7 (+ 57 kcal / 500 ml pri pive) s príznakom „(odhad)". Zmazaný stravník berie svoje záznamy.
- Týždenný prehľad = jedlo + doska + alkohol oproti súčtu denných cieľov osoby (`cielD`, bez jedál mimo domu).
  Kryje `test_doska_alkohol.js`.

### v35 — pevná porcia (celý kus)
- `pevnaPorcia(r)`: `r.pevna_porcia===true`, kúpený výrobok, alebo automatika `jeSendvic` + názov (burger, pita,
  wrap, sendvič, bageta, panini, hot dog, burrito); `pevna_porcia:false` automatiku vypne. Memo `_memoPevna`
  (a `_memoMaso/_memoBaza`) je **`var`** — `pf()` beží už počas štartu a `test_porcie.js` volá funkcie z
  rozbehnutého skriptu (TDZ). Slot sa prepína v „⋯ viac" (`prepniPevny`, `S.pevne[iso][slot]` bool, celý blok,
  v `SHARED_FIELDS` aj v `_npPodpis`); `pevnySlot(di,slot)` je jediné rozhodnutie.
- Pevný slot: `pf = pfAuto = 1`, ručná veľkosť porcie sa na ňom neuplatní. `faktorySlotov` ho berie ako snack
  (fix), aj v generátore. **`porciaOsoby(p,di,slot)`** = koľko základných porcií zje osoba (0 = mimo domu):
  pevný 1; v dni s pevným slotom (`_maPevne`, len pri „Dorovnať na cieľ") porcia hlavného × pomer kcal × `m`,
  kde `m = (cieľ osoby − pevné) / škálovateľné` zovreté na `FAKTOR_SLOT_MIN–MAX` (`_denOsoby`; hlavný m = 1);
  inak ako doteraz pomer kcal. Používa ju `pocetPorciiDna` (nákup = kusy × prítomní), „Na tanier"
  („1 kus každému"), `rozdelHrniec` aj Výživa po osobách (`_vyzPomer` sa už nenásobí).
- `pevneNesedi(di)` — osoby mimo ±10 % cieľa; bunka pevného slotu píše „🥖 celý kus každému" a „⚠ meno ±X kcal
  za deň". Kryje `test_porcie.js` (koniec) a `test_pravidla.js` D11.

### v35 — nákup bez balení, formy surovín, porcie nahor (24.–25. 11. 2026)
- **Nákup neukazuje balenia** (výslovná voľba): `nakupMnozstvo(G)` = `zobrazMnozstvo(G)` — „440 g“ (g a ml na desiatky od 1. 12.; pri zdrojoch v ks aj „(≈ 3 ks)“), „14 ks (≈ 760 g)“,
  „292 ml“. Prepínač `#p-balenia` je zo Nastavení preč (`S.profil.balenia` ostáva len pre nevykresľovanú cenu).
  Riadok nemá `balG`, takže odškrtnutie aj „📥 Kúpené do špajze“ zapíšu presné kúpené množstvo, nie celé balenie;
  rast plánu po odškrtnutí = „dokúpiť +X“. `nakupBalenie`/`cenaTyzdna("balenia")` ďalej slúžia generátoru a
  `jeZakladnaVec` (dochucovadlo = < 10 % balenia).
- **Riadok sa delí podľa FORMY suroviny** (`nakupForma(nazov,p)`, `NAKUP_FORMY`, `NAKUP_KUSY`): kľúč riadku je
  `kanon|forma` (napr. `paradajk|konzerva`, `kura|krid`). Formy: konzerva, mrazené, sušené, údené, mleté, pyré,
  šťava (nie „šťava z citróna“ ani „vo vlastnej šťave“), nakladané; mäso aj kus (prsia, stehná, krídla, rebrá…).
  Forma, ktorú nesie kľúč potraviny, sa nepridá; korenie sa podľa mleté/sušené nedelí. Konzerva → oddelenie
  „Trvanlivé a konzervy“, mrazené → „Mrazené“. Výživa a párovanie sa NEMENIA — len nákup. Kto hľadá riadok
  v `nakupPolozky().grp` podľa kľúča potraviny, musí rátať aj s `kľúč|forma` (vzor `test_pravidla.js` D6).
- Kusy synonyma (`kanon`) sa prepočítajú na kusy kanonu cez gramy, keď kanon má `g_za_ks ≥ 50` (vajíčka + vajcia
  = „5 ks“, nie „275 g“); menšie kusy (jahody, plátky chleba) idú v gramoch.
- **31 kúpených výrobkov „… balenie“ má `kanon`** na čerstvú potravinu s rovnakým menom (jablko, banán, jahody,
  žemľa, vlašské orechy…) — v nákupe bol „Jablko“ dvakrát. Generátor `kanon` nepoužíva.
- **`porcieSlotBlok` zaokrúhľuje nahor s toleranciou 0,25** (`ceil(x − 0,25)`, bolo `round`). `round` navaril 1 porciu
  na 1,45 potrebnej — stravník mimo domu dostal o 30 % jedla menej. Platí pre nákup, detail, plán varenia aj
  rozdelenie hrnca (jeden zdroj). Namerané (5 profilov × 4 seedy × 2 týž.): nákup / presná potreba 0,99–1,09, žiadne manko.
- **👨‍🍳 Variť naraz** (`otvorVarenieNaraz`, menu Plánu „Varenie“ aj „⋯ Viac“ na Domove): okno s jedlami z plánu na
  dnes a zajtra (aj cez hranicu týždňa — `_narazKandidati` dočasne prepína `S.viewOd`, kandidát si nesie `vp`), jedlo
  bloku sa varí na celý blok (porcie z `varenieBloku`). **`prelozKroky(it)`** prekladá kroky: `krokInfo(t)` = krok
  s čakaním (pečie/dusí/varí/kysne/marinuje/chladne a ≥ 8 min podľa `parseCasSek`) beží na pozadí, medzitým ide
  aktívny krok iného jedla; jeden kuchár, rúra a sporák bez limitu (rôzne teploty v rúre sa neriešia); prednosť
  má jedlo s najdlhším zvyškom; poradie krokov v recepte ostáva. `_varitNaraz` je spoločné aj pre „Variť celý blok“.
  `cookZdroje[i][3]` = „⏳ Medzitým beží / Počkaj“ (kreslí sa pod krok); časovač kroku sa číta z `z[2]`, nie z celého
  textu. `_cookJedla` = jedinečné jedlá (bolo: prechody → „jedlo 1/10“). Kryje `test_ux.js` („varenie naraz“).
- **Vegetarián mimo domu:** `vegPodiel(di,slot)` = podiel vegetariánov z tých, čo sú v slote DOMA, cez dni bloku
  (sám vegetarián = 1 → celé bez mäsa). Volajúci ho posielajú do `ingrediencieNaNakup(r,vp)` / `vegNahradaText(r,vp)`
  (nákup, detail cez `_vpDetail()`, Priprav si, bunka, plán varenia). Do 25. 11. nákup ubral mäso a kúpil tofu
  vegetariánke, ktorá obeduje v práci.
- **Špajza:** odpis nemaže nulovú zásobu s minimom; `chybaDoMinima` ráta všetky platné zásoby tej istej potraviny
  a jednotky; `pridajDoSpajze` doplní aj prázdnu zásobu s minimom (s novou expiráciou); cache `dueSkore` má kľúč
  z obsahu špajze (id:množstvo:expirácia); varenie bloku odpisuje aj prílohy a ukáže jeden toast (`odpisRecept(…,tichy)`).
- **Id vlastného receptu:** `normalizujStav` dvíha `spSid` nad `moj-N` aj `mN`; `ulozNovyRecept` overí, že id je voľné
  (spSid sa synchronizuje, vlastné recepty nie — nový recept prepísal starý).
- Import: „1 a 1/2 hrnčeka“, „2 a pol dl“; časovač: „1 a pol hodiny“, „hodinu a pol“ = 90 min; JSON-LD s holým
  zalomením riadku v reťazci sa skúsi znova s riadiacimi znakmi ako medzerou.
- **Σ dňa = hlavný stravník** (`sumaDnaHlavny`, `cielDnaHlavny`): Plán (`tr.suma`, karta bloku, hlavička dňa) aj Domov
  („Čo dnes ješ“) vynechajú slot, v ktorom hlavný nie je doma, a cieľ berú jeho `podielOsoby` — to isté ako Výživa
  pre prvú osobu. Otvorené: hlavný stravník-vegetarián (Plán ráta mäsovú verziu, Výživa `vyzivaPreVeg`, rozdiel ~2 %).
- Plán varenia píše porcie ako detail (`porZobraz`, bez % veľkosti porcie). `červená paprika` a `paprik` majú `kanon` `paprika`.
- `test_pravidla` D9 vynecháva dni s pevnou porciou (kryje ich D11); E2E `04-plan` mení veľkosť porcie na prvom
  škálovateľnom slote (pevná porcia ručnú veľkosť zámerne ignoruje — test bol náhodný).
- `potraviny.json`: hustota sypkých (múka 0,55, cukor 0,85, ryža 0,85, strúhanka 0,45, strukoviny 0,8, kuskus,
  quinoa, parmezán…) — „875 ml múky“ bolo 875 g. Petržlenová vňať `g_za_ks` 30 (zväzok).
- Hľadanie: prázdny výsledok navrhne slovo (`navrhHladania`: dopyt sa skracuje odzadu na ≥ 4 znaky, najčastejšie
  celé slovo s tým začiatkom, s diakritikou z textu receptu) — „slanináda“ → „Možno si myslel: slanina (181)“.

### v35 — kusy sa nedelia, kocka (1. 12. 2026)
- **`kusy_na_tanier` na INGREDIENCII** (krok 1 alebo 0,5): 259 surovín v 240 receptoch, zoznam schválil používateľ
  (`export/kusy_kandidati_navrh.csv`, kandidátov hľadá `scripts/kusy_kandidati.js`). Pečivo, plátky chleba, vajce
  v celku, avokádo po ½. **Mäso nikdy** (ani slanina/šunka v plátkoch), ani vajce v ceste/omáčke/plnke.
- Kusy osoby = `kusyOsobe` = round(kusy na porciu × `porciaOsoby`), najmenej krok. `kusyDna` sčíta osoby (ručný
  počet ľudí → zaokrúhli celok), `kusyBloku` blok (nákup po slote, detail a varenie cez všetky sloty jedla).
  Zvyšok jedla sa škáluje ďalej; kcal zo zaokrúhlenia (`kusyKcalDelta`) dorovná `rescaleDen` (hlavný) a `_denOsoby`
  (ostatní; `porciaOsoby` ide cez `_denOsoby` aj v dni s kusmi — `_maKusy`). Súčet dňa, Výživa a „Na tanier" ho rátajú.
- Detail, „Priprav si", kroky aj varenie bloku ukážu celé kusy za blok a „na tanier: Ja 2 · Osoba 2 1" len v kontexte
  plánu (`_kusCtx`: kým človek nezmení porcie; `kusyVKontexte`). Memo `_memoKusy` je `var` (TDZ, ako `_memoPevna`).
- 🎲 si pamätá 40 hodov (`KOCKA_PAMAT`, bolo 6) — turnaj podľa skóre inak vracal ~7 favoritov dookola.
- **Zmena profilu vymení len jedlo, ktoré porušuje PRÁVE ZMENENÉ pravidlo**: `opravPlanPoZmene(coho, predP)`, `predP` =
  hodnoty pred zmenou (`{diabetes:!this.checked}`, `{stravnici:kópia}`); `_vymenNevhodne(predP)` vymení len jedlo, ktoré
  pod starým profilom (`_sProfilom`) sedelo a teraz nesedí. Vypnutý zdroj sa pri tom neposudzuje (`vhodnyPrePlan(r,true)`,
  `prejdeProfil(r,bezZdroja)`) — jedlo z neho v pláne ostane a bunka ho len označí „📚 z vypnutého zdroja". Nový volajúci
  musí `predP` poslať, inak sa vymení všetko nevhodné (správanie šablóny a kópie týždňa).
- **Nereálna porcia prílohy**: `malePorcie(di,slot)` = kto dostane prílohu (prf:/recept-príloha aj vnútri receptu — knedľa
  z múky v recepte s „knedľ" v názve × 2, suchá ryža/cestoviny × 2,5) pod `PORCIA_MIN_G` (80 g, je v `EXPORT_TAIL`).
  Ráta sa len zložka so základnou porciou ≥ 80 g. Bunka plánu a „Rozdeliť hrniec" to priznajú (⚠ „Osoba 2: knedľa len
  68 g"), nič sa nemení. Namerané: 2 zo 168 buniek pri 1800/1400 kcal.

## Stav a otvorené veci (4. 10. 2026)
Všetkých 10 testovacích sád je zelených (**377 kontrol**), `test_regresie.js` hlási **0 otvorených
chýb**, E2E **515/516** (jediné zlyhanie je známa vlastnosť Edge s `navigator.onLine`; xfail „med“
je opravený), `kontrast_bloky.py` je OK a sonda kontrastu vykreslenej stránky hlási 0 textov pod
AA vo všetkých 3 stavoch témy. Build padá na všetkých 6 nebezpečných vstupoch.

**Audit 30. 9. 2026** (`.impeccable/critique/2026-09-29T23-22-44Z__kucharka-html.md`, Nielsen
24/40, technický 12/20; 6 agentov, 1 216 klikov, 41 kombinácií generovania) — v32 opravené:
- tmavá téma podľa systému (154 textov pod AA → 0), primárne tlačidlo a fokus v tmavej
- dáta: odpis po varení (porcie bloku), párovanie špajze bez podreťazca, jedna zásoba na jeden
  riadok, expirovaná zásoba nič nekryje, synonymá potravín (`kanon`), kusy nahor
- bezpečnosť: stored XSS v oddelení ručnej položky aj v id zásoby, poškodený vlastný recept,
  falošné „🟢 Synchronizované“, Nastavenia zvierajú čísla
- Plán: „↩ Späť“, ✕ do „⋯ viac“, 🎲 podľa pravidiel generátora, 🔒 zámky a kotvy, pravidlá
  dní v bloku, „Dorovnať“ vypína len faktor, prvý deň „preč“, „Skopírovať minulý týždeň“
- okná ako dialógy s pascou fokusu, Späť/Escape zatvoria najvrchnejšiu vrstvu, hodnotenie
  klávesnicou, fokus po prekreslení, časovače vo varení podľa hodín, dotykové ciele, indikátor štartu
- hľadanie tvarom slova (mäso ≠ maslo), synonymá, „bez X“, relevancia, bez kúpených výrobkov
- nové: nákup po várkach, „📥 Kúpené do špajze“, „dokúpiť +X“, ✏️ úprava vlastného receptu
- dáta receptov: žargón „vlna N“ zo `zdroj`, rodiny zdrojov 22 → 17, 7 chybných receptov,
  tlač receptu bez prázdnej strany

**Mobilný UX audit zo 6. 9. 2026** (`.impeccable/critique/2026-09-06T14-25-35Z__kucharka-html.md`,
Nielsen 24/40, technický audit 12/20) — opravené v tej istej vlne:
- Kompakt je informačný režim (bunka plánu nesie bielkoviny a cenu, prvé jedlo 410 → **315 px**)
- Domov ukazuje „Dnešný plán" a „Čo dnes ješ" v prvom viewporte (563 → **142 px** v Kompakte)
- panel „Filtre a radenie" sa už nevykresľuje mimo obrazovky (`.f-body` mala `flex:1;min-width:0`,
  takže sa zmrštila na 28 px a selecty visel za pravým okrajom — WCAG 1.4.10)
- téma má tri stavy, systémový tmavý režim funguje aj po prvom spustení a zmizol blik
- v tmavom režime je primárne tlačidlo opäť odlíšené od sekundárneho
- poradie tabovania v Nákupe sedí s vizuálnym (bolo o ~5400 px vedľa)
- fokus vchádza do režimu varenia; graf Výživy je celý dostupný klávesnicou (7 dní, bolo 1)
- `::placeholder` má farbu (v tmavom mal 3,60:1); graf Výživy nepreteká v Kuchyni
- nadpisy oddelení sú `h3`, nie `h4` (h2→h4 preskakovalo úroveň); appka má `h1` a `role="main"`
- dialóg „Aké jedlo?" ponúka 4 návrhy s dôvodom namiesto 12 kategórií; „Použiť na celý blok"
  už nie je predzaškrtnuté (v31 vrátené späť na výslovnú žiadosť používateľa)
- makrá v gramoch sa zobrazujú na celé čísla (`fmtG`), nie na dve desatinné miesta
- `generuj_kucharku.py` a `scripts/kontrola_tajomstiev.py` už nepadajú na Windows konzole

Otvorené je toto:

0. **`docs/sync-config.js` s reálnym Supabase URL a anon JWT je commitnutý a na GitHub Pages**
   (commit `5c60e5b`, vedome). `.gitignore` sa na trackovaný súbor nevzťahuje. Riziko závisí
   **výhradne od RLS policies** na projekte; zdieľané `id` je v commitnutej kópii prázdne.
   `generuj_kucharku.py:545` tvrdí opak („je v .gitignore aj v docs/") a treba to opraviť.
   Poistka `kontrola_tajomstiev.py` teraz na Windows dobehne a hlási **4 nálezy**, nie 0.

1. **Najčastejší snack sa objaví 6–7× za 30 týždňov ⟳**, cieľ je 3×. Nie je to chyba výberu:
   210 snackových dní by si vyžiadalo pamäť ~70 ťahov, ale `_uplatniPamat` nesmie vyprázdniť
   pool. Riešenie je väčší katalóg — odhad ~100 ďalších kúpených výrobkov.
2. **Raňajky sú najužšie hrdlo generátora.** Sendvičových raňajok je 40, z toho 32 sa vojde
   do kcal-okna a **ani jedna** nemá nad 8 g bielkovín na 100 kcal (medián 3,7). Pravidlo
   „vo všedný blok sendvič/wrap, iná báza na blok" má tak k dispozícii príliš málo: unikátnych
   všedných raňajok je 27 z 60 ťahov. Návrh: **+40 wrap/rožok/bageta** (toast nepridávať, tých je
   15 a dominuje) a **+20 vysokobielkovinových raňajok**. Bázu `bagel` má dnes 1 recept — buď
   doplniť 5–8, alebo ju v `ranajkyBaza` zlúčiť s rožkom.
3. **Vláknina 18,5 g/deň ⟳** proti odporúčaným 25–30. Reálna, novo viditeľná úloha pre pool a váhy.
4. **Diverzita má aritmetický strop.** 3 bloky × 4 jedlá = **12 rôznych varených receptov na
   týždeň**, nech je databáza akokoľvek veľká. Za 30 týždňov je strop 360 a sme na ~85 %.
   Cieľ „400 unikátnych za 20 týždňov" je 1,7× nad stropom 240 — posunúť sa dá len zmenou
   doménového pravidla (4 bloky, alebo 2 varianty na slot v bloku), čo je produktové rozhodnutie.
5. **`recepty/fotky/` má 59 osirelých fotiek** (patria receptom zmazaným pri čistke dát).
   Vyčistiť priečinok aj `ZDROJE.json`.
6. **Verzia sa hlási na ŠTYROCH miestach a žiadne dve nesedia** (8. 10.: `app.js` zdvihnutý na v34,
   jeden zdroj pravdy stále chýba). Pôvodne `app.js` mal `VERZIA = "v20"`
   (to vidí používateľ v Nastaveniach), `sw.js` má vlastné `VERZIA = "v19"` (názov cache),
   `CHANGELOG.md` je na v25, dizajn je „Bloky v24". Treba jeden zdroj pravdy
   (napr. placeholder `__VERZIA__` v šablóne aj v `sw.js`).
7. **`data/app.js` má 345 KB / 3874 riadkov** — rozdelenie na moduly + spájanie v generátore je
   stále otvorené; pozor na poradie top-level `const`-ov (funkcie sú hoistnuté, konštanty nie).
8. **Nové top-level konštanty nie sú v `EXPORT_TAIL`** (`_memoMaso`, `_memoBaza`, `GEN_SK`,
   `PAMAT_STUPNE`, `KCAL_PASMO`, `VLAKNINA_CIEL`). Žiadny test ich zatiaľ nepotrebuje.
9. ~~Profil so 6 slotmi nepremeraný~~ — premerané 30. 9.: 42/42 dní v ±10 % kcal, poradie 42/42,
   bielkoviny 109–120 g.
10. **Dve otvorené záložky sa navzájom prepíšu** — `app.js` nemá listener na `storage`
    a `uloz()` serializuje celý `S`.
11. **`zjednotBloky()`** („Zjednotiť bloky" v UI) skopíruje prvý deň bloku na ostatné **vrátane
    snacku**, čím zruší per-denné snacky. Je to výslovná voľba používateľa a `nejednotneBloky()`
    ju sama neponúka, ale je to nekonzistentné.
12. **ŠESŤ implementácií „obsahuje túto surovinu"** (premerané 6. 9.; v32 `skoreReceptu`
    a `pridajChybajuceDoNakupu` prešli na `jeDoma`): `najdiPotravinu`, `jeVakcii`, `jeWatch`,
    `obsahujeSurovinu`, `spajzaSedi`, `expBoost`/`odpisRecept`. `jeVakcii` a `jeWatch` sú
    **doslovné kópie** — zlúčiť na `_maToken(r, tokeny)`.
13. **Import receptu z fotky/textu/odkazu appka nemá** — nie je v nej parser JSON-LD ani OCR.
    Appka má ručný formulár „+ Nový recept" (aj s fotkou z mobilu cez `nrFotoZmena`, canvas
    320×180 WebP, nič sa neposiela von). Import robí Claude mimo appky — píš to tak všade.
14. **`.ics` export plánu** chýba (tlačidlo v menu v šablóne + ~20 riadkov).
15.–17. ~~Modály bez dialógu, 320 px pretok, poistky len nad deklaráciami~~ — vyriešené v32
    (`VRSTVY`/`_syncModal`, 0 px na 320/360/393, sonda kontrastu v `09-pristupnost.js`).
18. **`.odd` sekcie v Nákupe majú layoutovú škatuľu aj zavreté.** Obsah zavretého
    `<details class="odd">` sa nekreslí ani netrafí kliknutím a Tab ho preskočí
    (`content-visibility:hidden`), ale `getBoundingClientRect()` naň vracia nenulový obdĺžnik
    mimo rodiča. Nie je to chyba pre používateľa — je to pasca pre merací skript.
    Sondy na poradie fokusu preto píš cez **skutočný Tab**, nie cez `querySelectorAll` + rect.
19. ~~**Diéty v PRÍLOHÁCH netesnia**~~ — vyriešené 8. 10. (`_prilohaPrejde` aj pre `prf:`). Pôvodne: pri „Bez lepku“ 33 z 336 slotov dostalo
    lepkovú prílohu (bageta k nátierke, `prf:cestoviny`), pri zakázaných „cestoviny, zemiaky“ 20.
    `prilohaPre`/`PRILOHY`/recept-prílohy nevolajú `prejdeProfil`. Čaká na dokončenie funkcie
    „recepty ako prílohy podľa kuchyne“ (`PRILOHY_RECEPTY`). Doplnky snacku už diétu rešpektujú.
20. **Rozpočet „Úsporne“ ≈ „Bežne“** (−1 až −6 %): katalóg má cenovú podlahu ~100 € za týždeň
    pre 2 osoby; viac sa z neho nevytlačí. Rozlíšenie úrovní by chcelo lacnejšie recepty.
21. **Dáta:** duplicitný snack Eidam (`kup-eidam-30-platky` vs `kup-eidam-platky`); „Chilli omáčka“
    sa páruje na čerstvé chilli; importy z Varechy majú miestami `popis`/`tipy`/`tagy` z iného
    receptu; `ZDROJE.json` má 101 popisov fotiek s „(AGENTS.md: Credit…)“, ktoré vidí používateľ.
22. **Nákup po várkach** prebytok balenia z A+B pre C neodhaduje (rieši sa „📥 Kúpené do
    špajze“); ručné položky sa do špajze nepresúvajú; zoznam v Špajzi synonymá vizuálne nezoskupuje.
