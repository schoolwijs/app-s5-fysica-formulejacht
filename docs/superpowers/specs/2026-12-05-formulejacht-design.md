# Formulejacht — fysica-vraagstukken als substitutie (Schoolwijs-app, 3e graad: 5e en 6e middelbaar)

> **Volgorde (gevraagd door de gebruiker):** eerst een klikbare mockup om op de ervaring te itereren
> (Fase A hieronder). Pas als die goed aanvoelt, volgt de volledige bouw (Fase B, de rest van dit document).

## Fase A — klikbare mockup (eerst)

**Doel:** voelen en bijschaven hoe slepen, ploepen, eruit halen en pannen aanvoelen op laptop, iPad
en gsm, voor er een echte rekenmotor en ±30 vraagstukken komen.

**Echt in de mockup:**
- de layout: breed (vraagstuk, blad, formulelijst rechts) en gsm (lade onderaan)
- de digibordschaal
- tegels met symbool, waarde en eenheid; gaten; het gevraagde in goud
- slepen met pointer events: drempel, spookbeeld, magneet naar het dichtste geldige gat, ploep-animatie
  (FLIP), terugkaatsen
- de richting van de veeg beslist tussen scrollen en slepen
- tikken: eerst de formule, dan het gat
- een substitutieblokje eruit slepen of "Haal eruit", "stap terug"
- het blad pant horizontaal, met automatisch pannen aan de rand tijdens het slepen
- "→ s = waarde" bij één onbekende; ✓ met afleiding; de melding bij een fout antwoord
- m schrappen ("valt weg")

**Nep in de mockup:**
- **Omvormen:** een handgeschreven tabel (formule × symbool → uitdrukking) in plaats van een algebramotor.
- **Rekenen:** een kleine evaluator met vaste eenheidsstrings per uitkomst.
- **Weggelaten:** geen Tip, geen SDK, geen storage, geen reeks of mijlpalen, toetsenbord enkel basaal.

**Inhoud:** 3 vraagstukken en ±12 formules in de statische lijst, met afleiders uit andere thema's:
1. **Boot (Archimedes):** 3 formules; drijven als situatieformule.
2. **Vallende bal (energie):** m valt weg; E_k = E_p als situatieformule, plus een fout spoor via een
   verkeerde formule.
3. **Satelliet (gravitatie + ECB):** een lange formule met grote getallen, om het pannen op de gsm te testen.

**Stack:** al in de gekozen stack (Vite + TS, `mockup/`-pagina).

**Uitproberen:**
- `npm run dev -- --host`, zodat de mockup ook op een iPad of gsm op hetzelfde wifi opent.
- Daarnaast een gebouwde versie in één bestand als privé Claude-artifact, te openen op elk toestel.

**Itereren:** de gebruiker probeert, geeft feedback (timing, magneetstraal, look, layout), ik pas aan.

**Daarna:** de mockup is wegwerp. Of de sleep- en weergavelaag naar de echte bouw meegaat, beslissen we
expliciet na de iteraties.

**Verificatie Fase A:**
- `npm run build` slaagt.
- Een Playwright-rooktest sleept en lost elk van de 3 vraagstukken op met muis en met touch-emulatie,
  op 1366×550 en 390×670.
- Screenshots van die schermmaten.
- De gebruiker test zelf op een echte iPad of Chromebook.

**Inschatting:** de mockup is ongeveer een kwart van het werk. De rest van Fase B:
- de echte rekenmotor (omvormen, eenheden, schrappen, zoeken voor de Tip)
- ±30 sjablonen met antwoordfuncties en tests
- toetsenbord en toegankelijkheid
- de Schoolwijs-koppeling (evidence, storage, mijlpalen, begeleide les)
- tests op de vijf schermmaten

---

# Fase B — volledige bouw

## Context
Inzicht van de gebruiker: fysica-oefeningen zijn "formules in elkaar pluggen". Vanuit de gegevens kies je
een formule en substitueer je gericht tot enkel het gevraagde onbekend is. Eigenlijk is dat een zoekboom,
maar dat weet de leerling niet en hij krijgt die boom ook **nooit** te zien.

De app maakt precies die handeling tastbaar. Links staan het vraagstuk en de gegevens, rechts een vaste
formulelijst. De leerling sleept formules op een leeg blad en de bekende waarden vullen zich in, met eenheden.
Een formule op een onbekende "ploepen" substitueert ze: er ontstaat een nieuwe formule en die wordt opnieuw
uitgerekend. Dat gaat door tot het juiste antwoord. Het omvormen doet de app; de leerling kiest alleen.
De sleepervaring moet "pico bello" zijn.

De gebruiker is ook de ontwikkelaar van Schoolwijs. De app volgt de regels uit
https://www.schoolwijs.be/llms.txt.

## Doelen, niet-doelen, anti-doelen
- **Doelen:** de sleep-en-substitutie-ervaring werkt vlekkeloos met muis, touch (iPad, Chromebook),
  tikken en toetsenbord; circa 30 vraagstukken gekoppeld aan de eindtermen; voldoet aan alle Schoolwijs-regels.
- **Niet-doelen (v1):**
  - de zoekboom tonen
  - melden dat je in een doodlopend spoor zit
  - zelf getallen of formules intypen
  - grafieken, vectortekeningen, hoeken als onbekende
  - niet-SI-gegevens zoals km/h
  - andere thema's dan mechanica
- **Anti-doelen (het mislukt ook als het technisch werkt):**
  - De leerling moet zelf omvormen en het wordt een algebratrainer.
  - Het voelt als een quiz met goed/fout-knoppen.
  - Het slepen hapert op touch.
  - De formulelijst verraadt per vraagstuk welke formules je nodig hebt.

## Bronnen
- **Eindtermen** (gelezen via onderwijsdoelen.be, "Uitgebreide fysica", 3e graad, Wetenschappen-wiskunde
  en verwante richtingen, geldig vanaf 01/09/2023):
  https://onderwijsdoelen.be/doelen/SO_3DE_GRAAD_V2_1?so_gr3_onderwijsvorm=aso&studierichting=Wetenschappen-Wiskunde&wetenschapsdomein=Fysica
  - v1 dekt:
    - **11.01.03** arbeid en energieomzettingen (kinetisch, gravitationeel, elastisch)
    - **11.01.06** dynamica met de wetten van Newton
    - **11.01.07** EVRB en horizontale worp
    - **11.01.08** ECB: hoeksnelheid, baansnelheid, centripetale versnelling
    - **11.01.13** gravitatiekracht en gravitatieveld
  - Later geschikt: 11.01.01 (gaswet), .02 (warmtebalans), .09 (elektrische kracht), .10 (kringen),
    .17 (golven), .20 (vervalwet).
  - Archimedes is 2e-graadsleerstof. Het dient enkel als uitgewerkt openingsvoorbeeld (de boot).
- **Schoolwijs-regels** (llms.txt):
  - Geen code van andere websites. Bibliotheken meeleveren in de zip mag.
  - Geen `alert`, `confirm`, `prompt`, `eval`, cookies, IndexedDB of workers.
  - Werkt zonder SDK.
  - Past zonder scrollen in 1920×870 (met tekst 1,5× groter), 1366×550, 1024×610, 768×870 en 390×670.
  - Werkt met touch en toetsenbord.
  - Geen XP of tijdsdruk tonen.
  - Eén keer `evidence.answer` per item en één keer `evidence.complete` op het einde.
  - Geen eigen herstartknop.
  - Zip met `index.html`, `schoolwijs.json` en `cover.svg`. `goals` blijft leeg.

## Aanpak (gekozen: Vite + TypeScript → één bestand)
1. **Vite + TS, gebouwd tot één zelfstandige `index.html`** — *gekozen*.
   - De rekenmotor is getypt en getest (Vitest).
   - De dev-server maakt het bijschaven van de sleepervaring snel.
   - Playwright controleert de vijf schermmaten.
   - `vite-plugin-singlefile` zet alles in één bestand, met `base: './'`.
   - De GitHub Action maakt de zip.
   - Externe pakketten zijn enkel dev-dependencies.
2. **Gewone JS zonder build** — afgewezen: geen types in de foutgevoelige algebra, en zonder modules
   (die werken niet via `file://`) worden het rommelige globale scripts.
3. **math.js + KaTeX meeleveren** — afgewezen: math.js lost geen vergelijkingen op, en in KaTeX-uitvoer
   kan je moeilijk precies op één letter in een breuk mikken.

Wat ik zelf beslis (de gebruiker kan het nog bijsturen):
- geen UI-framework, gewone TS en DOM, voor volledige controle over slepen en animatie
- een eigen sleeplaag op pointer events
- een eigen weergave van formules in HTML en CSS

## Ontwerp

### Schermindeling
```
Breed (≥ 800px)                                   Smal (< 800px, gsm)
┌────────────────────────────────┬──────────────┐ ┌──────────────────────┐
│ Vraagstuk (tekst)              │ Formules     │ │ Vraagstuk ▾ (inklap) │
│ Gegeven: m = 100 kg  ρ = …     │ ─ Beweging ─ │ │ Gegeven · Gevraagd   │
│ Gevraagd: V                    │  v = Δx/Δt   │ ├──────────────────────┤
├────────────────────────────────┤  …           │ │ Blad                 │
│ Blad                           │ ─ Krachten ─ │ │  ρ·V·g = m·g         │
│   ┌──┐   ┌────┐ ┌──┐ ┌────┐    │  F_z = m·g   │ │                      │
│   │F_A│ = │1000│·│V │·│9,81│   │  …           │ ├──────────────────────┤
│   └──┘   │kg/m³│└──┘ │m/s²│    │ (scrollt     │ │ [↶] [Tip]  Formules ▴│
│                                │  intern)     │ └──────────────────────┘
│ [↶ stap terug] [Tip]           │              │  (lade schuift omhoog)
└────────────────────────────────┴──────────────┘
```
- Maten in `rem`. Op het digibord (≥1600×800) staat de lettergrootte op 150%.
- Enkel de formulelijst scrollt, binnen haar eigen paneel. Vraag, blad, feedback en de knop "Volgende"
  passen altijd samen in beeld.
- **Te brede formule** (*beslissing van de gebruiker: het blad mag pannen*):
  - De formule krimpt eerst tot ongeveer 0,8×.
  - Past ze dan nog niet, dan schuift het blad horizontaal met de vinger, het trackpad of shift+wiel.
    De tegels tonen altijd hun waarde.
  - Zachte vervaagde randen tonen dat er meer is.
  - Tijdens het slepen pant het blad automatisch mee als je de rand nadert.
  - Toetsenbordfocus schuift het gekozen gat in beeld.
  - Dit wijkt bewust af van de regel "zonder scrollen" in de controlelijst. De eigenaar van het platform
    aanvaardt dat. Vraag, gegevens, knoppen en feedback blijven wel altijd zichtbaar.
- **Blokje eruit slepen op een pannend blad:** horizontaal is pannen. Een blokje komt los met een
  verticale beweging, of na een korte druk (~250 ms).
- Stijl: `theme.css` van Schoolwijs (`sw-card`, `sw-button`, `sw-tile`, `sw-pill`, `--sw-*`). De app krijgt
  eigen terugvalstijlen, zodat ze ook zonder SDK verzorgd oogt.

### De formulelijst
- **Statisch:** dezelfde ±30 formules bij elk vraagstuk, gegroepeerd per thema zoals een formularium.
  Ze bevat ook "situatieformules" met een naam, bijvoorbeeld:
  - Drijven: F_A = F_z
  - Energiebehoud (vanuit rust): E_k = E_p
  - Cirkelbaan door gravitatie: F_c = F_g
  - Horizontaal vlak: F_N = F_z
  - Arbeid-energie: W = E_k

  Kiezen welke situatie geldt, is net de fysica die de leerling moet zien.
- **Voorlopige set** (de bouwer legt de symbolen definitief vast):
  - **Beweging:** v = Δx/Δt; v = v₀ + a·Δt; Δx = v₀·Δt + a·Δt²/2; v² = v₀² + 2·a·Δx;
    worp: Δx = v₀·Δt, h = g·Δt²/2
  - **Krachten:** F_res = m·a; F_z = m·g; F_w = μ·F_N; F_res = F_m − F_w; F_v = k·u; horizontaal vlak
  - **Cirkelbeweging:** v = 2π·r/T; ω = 2π/T; v = ω·r; a_c = v²/r; F_c = m·a_c; f = 1/T
  - **Gravitatie:** F_g = G·m·M/r²; g = G·M/r²; cirkelbaan door gravitatie
  - **Energie:** E_k = m·v²/2; E_p = m·g·h; E_el = k·u²/2; W = F·Δx; P = W/Δt; P = F·v;
    energiebehoud; arbeid-energie
  - **Druk en drijven (intro):** F_A = ρ·V·g; drijven
- **Regel voor de inhoud:** één symbool staat voor één grootheid in de hele set. Binnen een vraagstuk
  heeft dezelfde fysische grootheid hetzelfde symbool (dus geen twee verschillende v's in v1).

### Het blad (de kern)
- **Leeg blad:** de hele bladzone is een doel. Wie er een formule op laat vallen, maakt daarvan de vergelijking.
- **Tegels:** elk symbool is een tegel.
  - Een **gegeven** of constante (g, G) toont het symbool klein en de waarde met eenheid groot.
    Ze is vergrendeld, want je substitueert daar nooit.
  - Elk ander symbool is een **gat**: een gestippelde tegel en een geldig doel.
  - Het **gevraagde** symbool krijgt overal goud: op het blad en bij "Gevraagd".
- **Ploepen:** formule B laten vallen op gat s.
  - B moet s bevatten. Zo niet, dan kaatst B terug met "Deze formule bevat geen s". Dat is een
    mechanische weigering, geen hint over een doodlopend spoor.
  - De motor vormt B om naar s = …, vervangt **elke** s in het blad door dat stuk en tekent het als
    één **substitutieblokje** met een lichte tint en dunne rand. Blokjes kunnen genest zijn.
  - Lukt het omvormen niet (zelden, bv. kwadratisch in s), dan kaatst B terug met
    "Deze formule kan je niet naar s omvormen".
  - Je mag ploepen op elk niet-gegeven symbool, ook op een symbool waarvoor al een waarde berekend is
    (bv. F_z in "F_z = m·g").
- **Opnieuw uitrekenen:** na elke wijziging telt de app de onbekenden.
  - **Nog precies één onbekende** (eventueel meermaals aanwezig): de app lost op en toont onder de formule
    "→ s = waarde eenheid".
    - Is s het gevraagde en klopt de waarde (±1%): ✓ en de afleiding in drie regels:
      1. omgevormde formule
      2. met de waarden ingevuld
      3. de uitkomst
      Daarna komt de knop "Volgende".
    - Is s het gevraagde maar de waarde fout (er werd een situatieformule gebruikt die hier niet geldt):
      de waarde staat er doorgestreept met "Dat klopt niet. Past elke formule bij deze situatie?".
      Het blad blijft staan, zodat de leerling formules kan terugnemen.
    - Is s niet het gevraagde: de app toont gewoon de waarde (bv. "→ F_z = 981 N") en de leerling werkt verder.
  - **Meer onbekenden:** de app zegt **niets** (beslissing van de gebruiker). Doodlopende sporen krijgen geen signaal.
- **Wegvallende symbolen** (*mijn keuze*):
  - Voor de motor onbekenden telt, schrapt hij gemeenschappelijke factoren aan beide kanten, typisch m.
    Voorbeelden: m·v²/2 = m·g·h, μ·m·g = m·a, m·v²/r = G·m·M/r².
  - Hangt de oplossing voor het enige overblijvende symbool niet af van zo'n factor, dan telt die niet
    als onbekende.
  - Op het blad krijgt een weggevallen symbool een schuine streep met het label "valt weg".
  - In de afleiding staat de vereenvoudigde vorm, bv. v = √(2·g·h).
  - Canonieke productvorm (machten per basis optellen) maakt dit eenvoudig. De zoekfunctie gebruikt
    dezelfde vereenvoudiging.
- **Terugnemen:**
  - Een blokje van het blad slepen haalt die substitutie eruit, inclusief wat erin genest zit. De letter
    komt terug als gat en de formule zweeft terug naar de lijst.
  - Met tikken of toetsenbord: kies het blokje en dan "Haal eruit" (of Delete).
  - De basisformule wegslepen geeft een leeg blad.
  - Daarnaast is er "stap terug" (Ctrl/Cmd+Z), die de laatste handeling ongedaan maakt.
- **Tip** (op vraag, telt als hint):
  - Bij een leeg blad licht een goede startformule op.
  - Anders lichten de volgende formule van de kortste weg vanaf de huidige toestand en het gat waar ze
    op moet op.
  - Kan de huidige toestand niet meer naar de oplossing, dan licht het blokje op dat eruit moet.
  - Wie herhaaldelijk op Tip drukt, wordt zo stap voor stap door het vraagstuk geleid. Een aparte
    knop "Toon oplossing" komt er niet.

### Interactie ("pico bello")
- **Slepen** met pointer events en pointer capture, met `touch-action: none` op de kaartjes.
  - Het slepen start pas na ongeveer 4px beweging, zodat tikken blijft werken.
  - Het spookbeeld is een kloon van het kaartje (iets groter, met schaduw) dat de vinger volgt.
- **Tijdens het slepen:**
  - Geldige gaten (die in de gesleepte formule voorkomen) gloeien op, de andere vervagen.
  - **Magneet:** het dichtstbijzijnde geldige gat binnen een straal (groter op touch) toont de
    hover-toestand. Je hoeft dus niet exact op een kleine letter in een breuk te mikken.
- **Loslaten:**
  - Op een doel volgt de ploep: het spookbeeld krimpt in het gat, het blad groeit open met een
    FLIP-animatie en een lichte veer.
  - Naast een doel vliegt het kaartje veerkrachtig terug.
  - Met `data-sw-reduced-motion` staan alle animaties uit.
- **Gsm:** de formulelijst is een lade onderaan. Wie een kaartje uit de lade sleept, laat de lade
  inklappen zodat het blad zichtbaar wordt.
- **Scrollen of slepen** (*mijn keuze*): de richting van de veeg beslist, loodrecht op de scrollrichting
  van de lijst.
  - Breed scherm: de lijst scrollt verticaal, een horizontale beweging naar het blad start het slepen.
  - Gsm-lade: de kaartjes staan in een horizontale strook, een beweging omhoog naar het blad start het slepen.
  - `touch-action: pan-y` (breed) of `pan-x` (lade) in plaats van `none`.
- **Tikken:** tik een formule (die licht op) en tik daarna een gat. Esc of ergens anders tikken annuleert.
- **Toetsenbord:**
  - De lijst is een listbox: pijltjes om te kiezen, Enter om een formule op te nemen.
  - Daarna springt de focus naar de geldige gaten: pijltjes of Tab om te kiezen, Enter om te droppen,
    Esc om te annuleren.
  - Blokjes krijgen ook focus; Delete haalt een blokje eruit.
  - `aria-live` meldt elke wijziging ("F_z = m·g ingevoegd voor F_z").
- Doelen zijn op touch minstens 44px groot.

### Weergave van formules
Eigen HTML en CSS, opgebouwd uit de expressieboom:
- breuken als gestapelde inline-flex met een breukstreep
- machten en indices (F_z, v₀, Δt²)
- wortel met een streep erboven (die ontstaat bij het omvormen van v²)
- automatische haakjes volgens voorrang
- het teken · voor vermenigvuldigen

Getallen in Belgische notatie: decimale komma, drie beduidende cijfers, en ×10ⁿ bij heel grote of
heel kleine waarden (gravitatie).

### Rekenmotor (`src/engine`)
- **Expressieboom:** Num, Sym, Add (n-air), Mul (n-air), Pow (rationale exponent), Func (sin, cos, enkel
  op bekende waarden). Delen wordt intern Mul met Pow(−1) en verschijnt als breuk.
- **Parser** voor de formuledefinities in de broncode (bv. `"F_c = m*v^2/r"`).
- **`isolate(eq, s)`:**
  - Komt s één keer voor: ontrafel Add, Mul en Pow. Bij een even macht neemt de app de positieve wortel,
    want de grootheden zijn groottes.
  - Komt s lineair meermaals voor: zet het buiten haakjes.
  - Anders: lukt niet.
- **`substitute`** en **`evaluate(expr, env) → {value, dim}`**.
- **Dimensies** als vector over kg, m, s, A, K en mol. Een optelling vereist gelijke dimensies.
- **Eenheden tonen:** zoek een afgeleide eenheid (N, J, W, Pa, Hz, m/s, m/s², …), en anders een product
  van basiseenheden.
- **Oplossen met één onbekende:** eerst isoleren. Lukt dat niet, dan een numerieke wortel zoeken op de
  positieve reële as.
- **Zoeken** voor de Tip en voor het niveau van een vraagstuk. Een toestand is een vergelijking in
  canonieke vorm, een actie is (gat, formule).
  - Breedte-eerst met dedup, diepte hoogstens 6.
  - Mag de tip te traag worden (>100 ms op een Chromebook), dan kiest de bouwer een snellere aanpak
    (bv. een bereikbaarheidsafsluiting op symboolniveau).

### Vraagstukken en reeks
- **±30 vraagstuk-sjablonen:** ongeveer 6 per thema, niveaus 1–4 (het minimale aantal formules), plus
  het boot-voorbeeld.
- **Elk sjabloon bevat:**
  - id, thema en eindtermcode
  - de tekst
  - de gegevens: symbool, label ("massa van de aarde") en een realistisch bereik plus afronding.
    De getallen worden telkens opnieuw getrokken (*mijn keuze*), zodat je een vraagstuk niet op de
    getallen kan onthouden.
  - het gevraagde
  - een **met de hand geschreven antwoordfunctie**, bv. `({g,h}) => Math.sqrt(2*g*h)`. Die is
    onafhankelijk van de motor, zodat tests fouten in de motor vangen over veel getrokken waarden.
- **Reeks:**
  - N vraagstukken uit de gekozen thema's.
  - Eerst één ronde per thema van makkelijk naar moeilijk; daarna wisselen de thema's binnen de sessie af.
  - Is `count` groter dan het aantal sjablonen, dan komen sjablonen terug met nieuwe getallen, nooit
    twee keer na elkaar.
- **In storage:** de vlag van de begeleide les en de sjablonen om te herhalen.
- **Eerste keer ooit** (vlag in de storage): het boot-vraagstuk als begeleide les met aanwijzingen
  ("Sleep F_A = ρ·V·g naar het blad", …).
- **Terugkomen:**
  - Een vraagstuk dat met een tip of na een fout antwoord opgelost werd, komt na drie andere
    vraagstukken terug, als de reeks lang genoeg is.
  - Het wordt ook bewaard, zodat het de volgende keer weer verschijnt.

### Schoolwijs-koppeling
- **Manifest:**
  - `id: "formulejacht-mechanica"`, grades `["s5","s6"]`, subjects `["fysica"]`
  - v1 blijft mechanica. Thema's die vaak in het 6e jaar vallen (gaswet, warmtebalans, elektrische
    kracht, kringen, golven, vervalwet) kunnen later als extra inhoud bij. Het ontwerp hangt niet af van
    het thema.
  - modes `["learner","classroom"]`, uses `["storage"]`
- **Settings:**
  - `themes`: multi [beweging, krachten, cirkelbeweging, gravitatie, energie], standaard alle
  - `count`: integer 4–12, standaard 6
- **Skills** (`goals: []`; eindtermcodes staan in label en code):
  - `beweging` (11.01.07)
  - `krachten` (11.01.06)
  - `cirkelbeweging` (11.01.08)
  - `gravitatie` (11.01.13)
  - `energie` (11.01.03)
- **Per opgelost vraagstuk:**
  ```
  evidence.answer({ item: id, skills: [thema], correct, hints, response, expected, ms })
  ```
  - `correct` is waar als het vraagstuk zonder tip en zonder fout antwoord opgelost werd.
  - Omwegen tellen niet mee.
  - `response` is de uiteindelijke formule met de waarde.
- **Voortgang en einde:** `progress(done, count)` na elk vraagstuk. Op het einde
  `evidence.complete({ score: aantal correct, max: count })`.
- **Mijlpalen** (voorstel, belonen wat de leerling kan, niet snelheid):
  - `eerste-oplossing`: eerste vraagstuk opgelost
  - `ketting-drie`: een vraagstuk van niveau ≥3 zonder tip
  - `alle-thema`: van elk gekozen thema één vraagstuk zonder tip
  - `lange-ketting`: een vraagstuk van niveau 4 zonder tip
- **SDK:**
  - Een wrapper `src/sw.ts` met een standalone-terugval die werkt zonder `window.Schoolwijs` en
    SDK-fouten opvangt.
  - `/_sdk/v1.js` en `/_sdk/v1/theme.css` blijven letterlijke absolute paden in de build.

### Wat aan de bouwer blijft
- de definitieve symbolen en formules, en de tekst van de vraagstukken (volgens de regels hierboven)
- de exacte animatiecurves, magneetstralen en kleuren
- of de numerieke solver nodig is
- de exacte snellere aanpak voor de tip, als die nodig blijkt
- de visuele vorm van `cover.svg` (vrolijk, geen tekst, 960×540)

## Projectstructuur
```
package.json  vite.config.ts  tsconfig.json  index.html
src/main.ts  src/sw.ts
src/engine/{expr,parse,isolate,units,evaluate,solve,search}.ts (+ *.test.ts)
src/content/{symbols,formulas,problems}.ts (+ content.test.ts)
src/ui/{layout.css,render.ts,sheet.ts,formulaList.ts,drag.ts,keyboard.ts,flow.ts}
public/{schoolwijs.json,cover.svg}
e2e/*.spec.ts  playwright.config.ts
.github/workflows/schoolwijs.yml   (npm ci → build → upload-artifact van dist/)
docs/superpowers/specs/2026-12-05-formulejacht-design.md   (dit ontwerp, gecommit)
```

## Keuzes die ik zelf maakte (graag nakijken)
- geen UI-framework; gewone TS en DOM
- wegvallende factoren (m) worden geschrapt en doorgestreept getoond
- getrokken getallen per sjabloon, met een handgeschreven antwoordfunctie als controle
- **fout antwoord:** bereik je een waarde voor het gevraagde die niet klopt (een situatieformule die hier
  niet geldt), dan zegt de app "Dat klopt niet. Past elke formule bij deze situatie?". Dat is geen
  signaal voor een doodlopend spoor, maar feedback op een antwoord.
- `correct` is waar als het vraagstuk zonder tip en zonder fout antwoord opgelost werd; omwegen tellen niet mee
- de mijlpalen hierboven (eerste-oplossing, ketting-drie, alle-thema, lange-ketting)
- de richting van de veeg beslist tussen scrollen en slepen
- de Tip leidt stap voor stap; er is geen knop "Toon oplossing"
- `goals` blijft leeg (zoals llms.txt vraagt); de eindtermcodes staan in de labels

## Uitvoering (volgorde)
0. Na goedkeuring:
   - dit ontwerp opslaan als `docs/superpowers/specs/2026-12-05-formulejacht-design.md`
   - **Fase A (mockup) bouwen en samen itereren**
   - pas daarna een gedetailleerd uitvoeringsplan voor Fase B schrijven (skill superpowers:writing-plans)
     in `docs/superpowers/plans/`, met wat de mockup ons leerde
1. **Opzet:**
   - Vite + TS, singlefile, Vitest, Playwright
   - manifest en cover
   - workflow
   - het ontwerp committen
2. **Motor (TDD):** expr, parse, units, isolate, substitute, evaluate, solve.
3. **Inhoud:** symbolen, formules en vraagstukken, met inhoudstests:
   - elke formule is dimensioneel consistent en naar elk symbool om te vormen (of expliciet niet)
   - elk vraagstuk is oplosbaar
   - het niveau is gelijk aan het minimale aantal stappen
   - de uitkomst van de motor ligt binnen 0,5% van de handberekening
   Daarna het zoeken.
4. **UI statisch:** responsieve layout, weergave van formules, vraagstukpaneel, blad uit de toestand.
5. **Interactie:** sleeplaag (magneet, ploep, terugkaatsen), tikken, toetsenbord, blokje eruit halen,
   stap terug, tip.
6. **Flow en SDK:** reeks, settings, storage, evidence, mijlpalen, begeleide les.
7. **Afwerking en verificatie,** daarna de zip.

## Verificatie
- **`npm test` (Vitest):** de motor en de inhoud zoals hierboven.
- **`npx playwright test`:**
  - Op elk van de vijf schermmaten passen vraag, gegevens, blad, feedback en "Volgende" zonder dat de
    pagina scrollt. Alleen het blad pant horizontaal; dat geldt ook voor het grootste gravitatievraagstuk
    op 390×670.
  - Slepen naar een gat buiten beeld lukt dankzij het automatisch pannen.
  - Op het digibord is de tekst 1,5× groter.
  - Een volledige oplossing lukt via muis, touch-emulatie, tikken en enkel toetsenbord.
  - Een blokje eruit halen en "stap terug" werken.
  - Een fout antwoord via een situatieformule geeft de juiste feedback.
  - Reduced motion werkt.
  - In standalone-modus werkt alles.
  - Met een gemockte `window.Schoolwijs` gaat `evidence.answer` één keer per vraagstuk en
    `evidence.complete` één keer.
- **Controlelijst van llms.txt** overlopen. Ik zeg eerlijk wat ik niet kon testen.
- **Manueel:**
  - de zip opladen in Schoolwijs → "Probeer met event-log"
  - de sleepervaring testen op een echte iPad en een Chromebook (dat kan ik niet zelf)
