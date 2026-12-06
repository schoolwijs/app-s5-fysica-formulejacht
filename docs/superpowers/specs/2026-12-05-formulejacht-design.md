# Formulejacht — fysica-vraagstukken als formules in elkaar pluggen (Schoolwijs-app, 5e en 6e middelbaar)

> **Stand:** Fase A (mockup) is afgerond en goedgekeurd ("ok voor de mockup", versie 3 op
> https://app.paradev.com/page/formulejacht-mockup-em2vml, code in `mockup/`). Dit document beschrijft Fase B,
> de volledige app, met alles wat de mockup veranderde. Waar de mockup en dit document verschillen, wint dit document.

## Context
Inzicht van de gebruiker: fysica-oefeningen zijn "formules in elkaar pluggen". Vanuit de gegevens kies je
een formule, en je substitueert en vormt om tot enkel het gevraagde onbekend is. Eigenlijk is dat een zoekboom,
maar de leerling krijgt die boom **nooit** te zien.

De app maakt die handeling tastbaar:
- Links staan het vraagstuk en de gegevens, rechts een vaste formulelijst.
- De leerling sleept formules op een blad; de bekende waarden vullen zich in, met eenheden.
- Een formule in een gat "ploepen" substitueert ze.
- **De leerling vormt zelf om door te slepen**: termen en factoren naar de andere kant, wegdelen, worteltrekken.
- Op "Reken uit" rekent de app een regel "gevraagde = enkel bekenden" uit.

De sleepervaring moet "pico bello" zijn. De gebruiker is ook de ontwikkelaar van Schoolwijs; de app volgt
https://www.schoolwijs.be/llms.txt.

## Wat de mockup veranderde (beslissingen van de gebruiker)
- **Zelf omvormen.** Eerst vormde de app om en schrapte ze vanzelf. Nu doet de leerling dat, door te slepen. Er gebeurt niets automatisch.
- **Geen situatieformules.** "Drijven: F_A = F_z" en dergelijke zijn weg.
  - Een formule mag in een gat zodra de eenheid klopt: F_z = m·g gaat rechtstreeks op F_A.
  - Of die gelijkstelling hier geldt, is het fysica-oordeel van de leerling.
  - Een verkeerde keuze levert een fout antwoord op.
- **Meer formules op het blad.** Een tweede formule zet je als aparte regel neer, vormt ze om tot "X = …", en sleept de hele regel in een gat.
  - E_p = m·g·h rechtstreeks op m slepen mag niet ("te gemakkelijk"): J is geen kg.
- **Opgelost** is het pas na "Reken uit", bij een regel "gevraagde = enkel bekenden".
  - De app toont geen afleiding en geen tussenwaarden vanzelf.
- **Naar de andere kant** slepen: loslaten mag overal voorbij het =-teken van die regel, ook onder of boven de formule.
- **"Stap terug" en "Begin opnieuw"** staan linksboven op het blad.
- **"Reken uit"** is een knop:
  - Hij draait "m/ρ = V" zelf om tot "V = m/ρ".
  - Kan hij nog niet rekenen, dan zegt hij waarom.
- **Sommen komen meteen in v1** (keuze van de gebruiker, zie "Sommen"). De gebaren daarvoor ontwerp ik zelf. Ze zijn niet in de mockup uitgeprobeerd.

## Doelen, niet-doelen, anti-doelen
- **Doelen:**
  - De sleep-, omvorm- en pluggervaring werkt vlekkeloos met muis, touch (iPad, Chromebook), tikken en toetsenbord.
  - ±30 vraagstuk-sjablonen, gekoppeld aan de eindtermen.
  - De app voldoet aan alle Schoolwijs-regels.
- **Niet-doelen (v1):**
  - de zoekboom tonen
  - melden dat je in een doodlopend spoor zit, zonder dat de leerling erom vraagt
  - zelf getallen of formules intypen
  - haakjes uitwerken of een factor buiten haakjes brengen
  - vierkantsvergelijkingen in de onbekende
  - grafieken, vectortekeningen, hoeken
  - niet-SI-gegevens
  - andere onderwerpen dan de zes (bv. optica, warmteleer, elektrische schakelingen)
- **Anti-doelen (het mislukt ook als het technisch werkt):**
  - Het voelt als een quiz met goed/fout-knoppen.
  - Het slepen hapert op touch.
  - De formulelijst verraadt per vraagstuk welke formules je nodig hebt.
  - Omvormen voelt als gepriegel: een blok raakt "niet genomen" terwijl de bedoeling duidelijk was.

## Bronnen
- **Eindtermen** (onderwijsdoelen.be, "Uitgebreide fysica", 3e graad, Wetenschappen-wiskunde, geldig vanaf 01/09/2023):
  https://onderwijsdoelen.be/doelen/SO_3DE_GRAAD_V2_1?so_gr3_onderwijsvorm=aso&studierichting=Wetenschappen-Wiskunde&wetenschapsdomein=Fysica
  - **11.01.03** arbeid en energie
  - **11.01.06** dynamica (Newton)
  - **11.01.07** EVRB en horizontale worp
  - **11.01.08** ECB
  - **11.01.13** gravitatie
  - Archimedes (2e graad) dient enkel als uitgewerkt openingsvoorbeeld (de boot).
  - **Uitbreiding (onderwerpen):** Coulomb, elektromagnetisme, golven en E = m·c², zoals in de 3de graad gebruikelijk.
    Hun vaardigheden krijgen geen eindtermcode: llms.txt zegt "verzin geen codes".
- **Schoolwijs-regels** (llms.txt):
  - Alles zit in de app zelf; geen andere websites.
  - Niet gebruiken: `alert`, `confirm`, `prompt`, `eval`, cookies, IndexedDB, workers.
  - De app werkt zonder SDK, en vangt fouten van de SDK op.
  - Alles past zonder scrollen in 1920×870 (tekst 1,5×), 1366×550, 1024×610, 768×870 en 390×670.
  - Touch en toetsenbord werken.
  - Geen XP en geen tijdsdruk tonen.
  - Eén `evidence.answer` per item, met `correct` of `score`, nooit allebei; één `evidence.complete` op het einde.
  - Geen eigen herstartknop.
  - Een fout krijgt uitleg en komt na een drietal vragen terug.
  - Zip met `index.html`, `schoolwijs.json` en `cover.svg`; `goals` blijft leeg.
  - Elke sleutel uit de code staat in het manifest.

## Aanpak
Vite + TypeScript, gebouwd tot één `index.html` (`vite-plugin-singlefile`, `base: './'`). Geen UI-framework.
De mockup leverde de sleeplaag (`mockup/src/drag.ts`), de FLIP-animaties en de weergave. Die gaan mee naar `src/`
en worden uitgebreid voor sommen. De rekenkern wordt herschreven: een side wordt een som van termen in plaats van
één product. De mockup verdwijnt op het einde uit de repo.

## Ontwerp

### Schermindeling (zoals de mockup)
- **Breed (≥ 800px):** links vraagstuk, blad en voet, rechts de formulelijst (scrollt intern).
- **Smal (< 800px, ook iPad staand 768×870):** vraagstuk, blad, voet, en onderaan de formulelijst als horizontale strook.
- **Vraagstuk:** titel, "Vraagstuk n van N", tekst (op gsm ingeklapt tot 2 regels, tik om open te klappen), gegeven-chips en een gouden "Gevraagd"-chip.
- **Blad:** ruitjespapier; "Stap terug" en "Begin opnieuw" linksboven. Regels staan onder elkaar.
  - Een te brede regel krimpt eerst tot 0,8×; daarna pant het blad, met vervaagde randen.
  - Tijdens het slepen pant het blad automatisch mee aan de rand.
- **Voet:** links de terugkoppeling; rechts "Tip" en "Reken uit". Na een juist antwoord vervangt "Volgende vraagstuk →" die twee.
- Maten in `rem`. Op het digibord (≥1600×800) is de tekst 150%. Stijl volgt `theme.css` van Schoolwijs (`--sw-*`), met eigen terugvalwaarden.

### Onderwerpen
De leerling (vrij oefenen) of de leerkracht (bij een opdracht) kiest vooraf één of meer **onderwerpen**. Een onderwerp
bepaalt welke vraagstukken komen en welke formules in de lijst staan. Een **vaardigheid** (skill) is waarvoor bewijs
gaat: "Kracht en beweging" houdt er drie, zodat de leerkracht nog ziet waar het fout loopt.

| Onderwerp | Omschrijving | Vaardigheden |
|---|---|---|
| Kracht en beweging | ERB, EVRB, vrije val, worp, ECB, Newton | beweging, krachten, cirkelbeweging |
| Gravitatie | gravitatiewet, satellieten | gravitatie |
| Energie | arbeid, energie, vermogen, E = m·c² | energie |
| Coulomb | ladingen, elektrisch veld, spanning | coulomb |
| Elektromagnetisme | magneetveld, Lorentzkracht, inductie | elektromagnetisme |
| Golven | v = λ·f | golven |

- **Met een opdracht** (`sw.context.assignment` ingevuld): de onderwerpen uit de instelling `themes`; de reeks begint meteen.
- **Vrij oefenen** (ook digibord en preview): eerst een keuzescherm met de 6 onderwerpen als aan/uit-tegels. Niets
  staat aan: de leerling moet zelf kiezen. "Start" werkt pas met minstens één onderwerp. De keuze wordt niet bewaard.
- **`?t=<sjabloon>`** (standalone en preview): één vraagstuk, met de formules van zijn onderwerp, zonder keuzescherm.

### Formulelijst (enkel de gekozen onderwerpen, zonder situatieformules)
| Onderwerp | Eigen formules | Geleend (ook zichtbaar) |
|---|---|---|
| Kracht en beweging | v = Δx/Δt · v = v₀ + a·Δt · Δx = v₀·Δt + a·Δt²/2 · v² = v₀² + 2·a·Δx · Δx = v₀·Δt (worp) · h = g·Δt²/2 (val) · F_res = m·a · F_z = m·g · F_w = μ·F_N · F_res = F_m − F_w · F_v = k·u · v = 2·π·r/T · ω = 2·π/T · v = ω·r · a_c = v²/r · F_c = m·v²/r · f = 1/T | – |
| Gravitatie | F_g = G·m·M/r² · g = G·M/r² | de cirkelbewegingsformules, F_z = m·g |
| Energie | E_k = m·v²/2 · E_p = m·g·h · E_el = k·u²/2 · W = F·Δx · P = W/Δt · P = F·v · E = m·c² | F_z = m·g, F_w = μ·F_N |
| Coulomb | F_e = k·q₁·q₂/r² · E = F_e/q · E = k·Q/r² · U = E·d · W = q·U | F_res = m·a, E_k = m·v²/2, F_c = m·v²/r, v = 2·π·r/T |
| Elektromagnetisme | F_L = B·I·ℓ · F_L = q·v·B · B = μ₀·I/(2·π·r) · B = μ₀·N·I/ℓ · Φ = B·A · ε = N·ΔΦ/Δt · U_p/U_s = N_p/N_s | F_c = m·v²/r, E_k = m·v²/2, W = q·U |
| Golven | v = λ·f | f = 1/T, v = Δx/Δt |
| (de boot) | F_A = ρ·V·g | Kracht en beweging |

Elk vraagstuk is op te lossen met enkel de formules van zijn onderwerp (een test bewaakt dat). Bij meer gekozen
onderwerpen staat elke formule één keer in de lijst, onder één kop per onderwerp.

Eén symbool staat voor één grootheid in de hele set, met twee uitzonderingen die de boeken ook maken: k (veerconstante
en de constante van Coulomb) en E (energie en elektrische veldsterkte). Intern zijn het aparte grootheden met een eigen
eenheid; een verkeerde plug kaatst dus terug. Dimensies zijn exponenten van kg, m, s en A. F (in W = F·Δx en P = F·v) is "een kracht". Elk symbool heeft
een eigen eenheid om uitkomsten te tonen: ω in rad/s, f in Hz, en niet wat de dimensie toevallig oplevert.

### Het blad: regels, gaten, inpluggen (zoals de mockup)
- **Machten tekenen:** hele machten als breuk; halve onder √; derdemachten onder ∛; andere (r^(3/4)) met de breuk in de exponent.
- **Tegels:**
  - Een gegeven toont symbool, waarde en eenheid.
  - Elk ander symbool is een gat (gestippeld); het gevraagde is goud.
  - Getallen en π zijn kleine grijpbare blokjes.
- **Een nieuwe regel** maak je door een kaartje op een lege plek van het blad te laten vallen.
- **Inpluggen:** een kaartje of een regel (aan de greep ⠿) op een gat Y laten vallen.
  - Dat mag als de formule aan één kant één letter X alleen heeft (exponent 1) met dezelfde eenheid als Y.
  - De andere kant vervangt dan **elke** Y in die regel. Een ingeplugde regel verdwijnt in het gat.
  - Een product in een gat met een macht krijgt die macht per factor: (2πr/T)² wordt 2²·π²·r²/T².
  - Een som in een gat komt tussen haakjes: m·(v₀ + a·Δt)²/2.
  - Past het niet, dan kaatst het terug met uitleg (zie "Teksten").
- **Regels wissen:** een regel van het blad slepen, of de greep tikken en dan "✕ Wis formule" (of Delete).

### Omvormen door te slepen
Een kant is een **som van termen**. Een term heeft een teken en is een product van factoren. Een factor is een
letter, getal of π, of een **groep** (een som tussen haakjes), telkens met een exponent.

- **Kant met één term (een product): je pakt factoren.**
  - **Factor naar de andere kant:** loslaten overal voorbij het = van die regel. Vermenigvuldigen wordt delen, en omgekeerd.
    - Heeft de andere kant meer termen, dan komt die hele kant onder één breukstreep of tussen haakjes: v − v₀ = a·Δt wordt (v − v₀)/Δt = a.
  - **Factor op een gelijke factor:**
    - In dezelfde term worden de exponenten samengenomen: r²/r wordt r, en m/m valt weg (doorgestreept).
    - Over het = deel je beide kanten door de gemeenschappelijke macht (doorgestreept).
    - Heeft een kant meer termen, dan mag dat enkel als de letter in **elke** term van beide kanten staat (m in m·g·h + m·v₀²/2 = m·v²/2). Dan valt ze overal weg.
- **Kant met meer termen: je pakt hele termen.**
  - Wie een factor in zo'n term grijpt, neemt de hele term mee.
  - **Term naar de andere kant:** het teken draait om.
  - Termen wegstrepen of buiten haakjes brengen kan niet (geen vraagstuk heeft het nodig).
- **Groepen** (haakjes) bewegen als één blok. De gaten erin blijven inplugdoelen.
- **Macht naar de overkant:** staat een kant uit één factor met een macht (v², T², (…)², √…), dan is die macht een greep.
  - Naar de overkant slepen trekt de wortel van beide kanten, of kwadrateert ze.
  - v² = v₀² + 2·a·Δx wordt v = √(v₀² + 2·a·Δx).
- **Minteken naar de overkant:** staat een kant uit één negatieve term (−a·Δt = v₀ − v), dan is het minteken een greep. Naar de overkant slepen vermenigvuldigt beide kanten met −1.
- **Tik op =** om links en rechts te wisselen.
- **Normaliseren na elke stap:**
  - Een kant die enkel één groep zonder exponent is, verliest haar haakjes.
  - Een groep met één term lost op in het product.
  - Een lege kant is 0; een term zonder factoren is 1.
- **Labels op het spookbeeld** zodra je boven de overkant bent (zie "Teksten").
- **Tijdens het slepen:**
  - De helft van het blad voorbij het = licht op.
  - Gelijke blokjes krijgen een magneet.
  - Geldige gaten gloeien, de andere vervagen.
- **Alles kan ook met tikken:** tik een blok of greep, dan het doel (de overkant, het =-teken, een gelijk blok, een gat).

### Reken uit
- Een regel is **klaar** als aan één kant één onbekende letter alleen staat (exponent 1, teken +) en aan de overkant enkel bekenden.
- Elke klare regel wordt eerst omgedraaid tot "X = …" en krijgt dan "= waarde eenheid" achteraan.
- **Is X het gevraagde:**
  - Juist (±1%): ✓ "Juist: … = …", en de knop "Volgende".
  - Fout: de uitkomst wordt doorstreept, met uitleg. Was een gekende valkuil gebruikt, dan de uitleg van die valkuil; anders de algemene tekst. Het vraagstuk telt niet meer als juist; de leerling werkt verder met Stap terug.
- **Is X niet het gevraagde:** "Uitgerekend. Gevraagd is …".
- **Niets klaar:** de knop zegt waarom (zie "Teksten").
- Uitkomsten verdwijnen bij de volgende wijziging. Een uitkomst die geen getal is (bv. de wortel van iets negatiefs) telt als fout.
- Enter (met de focus niet op een knop) doet hetzelfde als de knop.

### Tip (op vraag, telt als hint)
*Mijn keuze, na het uitwerken van het plan: in plaats van vaste oplossingsplannen per sjabloon zoekt de Tip zelf, met een
waarheidsfunctie per sjabloon. Zo werkt hij ook als de leerling een andere, juiste weg kiest.*
- **Waarheidsfunctie:** elk sjabloon rekent uit de getrokken gegevens met de hand **elke grootheid van de situatie** uit.
  - Dat zijn ook tussengrootheden (F_N, F_w, a_c …) en een vast gekozen massa als die wegvalt (de bal, de satelliet).
  - Het gevraagde haalt de app daaruit.
- **Een regel op het blad:**
  - klopt als beide kanten gelijk uitkomen met die waarden;
  - klopt niet als ze verschillend uitkomen;
  - is overbodig als er een letter in staat die niet bij de situatie hoort.
- **Kortste weg:** breedte-eerst over stappen "formule F in gat Y".
  - Alleen stappen die kloppen tellen.
  - De weg mag vertrekken van een regel op het blad of van een nieuwe formule.
  - Een letter die wegvalt, is geen onbekende. Dat test de app door die letter te verdubbelen: blijft de regel kloppen, dan valt ze weg.
  - Het gevraagde mag zelf niet wegvallen.
  - Bij gelijke lengte wint de weg met de minste hulpregels.
- **De tip neemt de eerste regel die past:**
  1. **Een regel klopt niet:** die regel licht op, met de uitleg van de valkuil als die gekend is, anders de algemene tekst.
  2. **Een regel is overbodig:** die regel licht op.
  3. **De kortste weg begint met een nieuwe formule:** het kaartje licht op.
  4. **Een volgende stap:**
     - het kaartje en het gat lichten op;
     - of er is een hulpregel nodig: eerst neerzetten, dan omvormen (algebratips), dan aan ⠿ inpluggen.
  5. **Algebra tot het gevraagde alleen staat:**
     - eerst een onbekende letter wegdelen die twee keer staat;
     - dan het gevraagde samennemen als het meer dan één keer staat;
     - dan termen zonder het gevraagde overbrengen;
     - dan factoren overbrengen;
     - dan een minteken of macht naar de overkant.
  6. **"Druk op Reken uit."**
  7. **Geen weg meer:** de regel licht op, met "Deze weg loopt dood".
- Wat je moet slepen en waar het naartoe moet, licht op, met één zin in de terugkoppeling. Wie herhaald op Tip drukt, wordt zo tot de oplossing geleid.
- **Valkuilen** zijn (formule, eventueel gat, uitleg). Ze geven enkel een betere uitleg; een fout vindt de app ook zonder valkuil.
- De tip gebruikt dezelfde bewerkingen als de UI. De tests lossen elk sjabloon op door enkel tips te volgen.

### Sjablonen en reeks
- **59 sjablonen:** minstens 5 per vaardigheid, niveau 1–4 (het aantal formules in het kortste plan, met enkel de
  formules van het onderwerp), plus de boot. Nieuw: golven (5), E = m·c² (4, vaardigheid energie), Coulomb (8),
  elektromagnetisme (7). Constanten zijn vaste gegevens: k = 8,99 × 10⁹ N·m²/C², e = 1,60 × 10⁻¹⁹ C,
  mₑ = 9,11 × 10⁻³¹ kg, mₚ = 1,67 × 10⁻²⁷ kg, μ₀ = 1,26 × 10⁻⁶ T·m/A, c = 3,00 × 10⁸ m/s.
- **Elk sjabloon bevat:**
  - id, thema, titel en tekst met `{sym}`-plaatsen
  - gegevens met bereik, stap en eenheid (ze worden telkens opnieuw getrokken)
  - het gevraagde met een label
  - een handgeschreven antwoordfunctie
  - een waarheidsfunctie en valkuilen (zie Tip)
  - het niveau: het aantal formules in de kortste weg
- **Inhoud:**
  - Geen negatieve uitkomsten: bv. optrekken, niet remmen.
  - "Vanuit rust" staat als gegeven v₀ = 0 m/s.
  - Geen vraagstuk dat een vierkantsvergelijking in de onbekende vraagt.
  - Getallen in Belgische notatie: gegevens exact zoals getrokken, astronomische waarden als a × 10ⁿ; uitkomsten met 3 beduidende cijfers.
- **Reeks:**
  - `count` vraagstukken uit de gekozen onderwerpen: de onderwerpen om beurten, van makkelijk naar moeilijker; binnen
    Kracht en beweging wisselt ook de vaardigheid af. Nooit twee keer hetzelfde sjabloon na elkaar.
  - Een vraagstuk dat met hulp of na een fout opgelost werd, komt na 3 andere terug, met nieuwe getallen, binnen de `count`.
  - Het wordt ook bewaard voor de volgende keer.
- **Eerste keer ooit** (vlag in storage, niet in `classroom`): de boot als uitgewerkt voorbeeld.
  - De tips verschijnen vanzelf na elke stap.
  - Rechtsboven op het blad staat "Tutorial overslaan" (op de gsm een regel lager, los van Stap terug en Begin
    opnieuw): meteen naar de reeks, en het voorbeeld komt niet meer terug. Na het oplossen verdwijnt de knop (dan
    staat Volgende er).
  - Het telt niet mee in de reeks en stuurt geen `evidence.answer`.

### Schoolwijs-koppeling
- **Manifest:**
  - `id: "formulejacht-fysica"`, title "Formulejacht: fysica", grades `["s5","s6"]`, subjects `["fysica"]`
  - modes `["learner","classroom"]`, uses `["storage"]`, languages `["nl"]`, duration `"15-25 min"`
- **Settings:**
  - `themes`: multi "Welke onderwerpen?", de 6 onderwerpen als opties (met labels), standaard alle, `minItems: 1`
  - `count`: integer 4–12, standaard 6
- **Skills** (`goals: []`): `beweging`, `krachten`, `cirkelbeweging`, `gravitatie`, `energie` (label met eindtermcode),
  `coulomb`, `elektromagnetisme`, `golven` (zonder code).
  De boot stuurt geen bewijs en heeft dus geen skill nodig.
- **errorTypes:** `verkeerde-formule`: "Formule die niet bij de situatie past".
- **Milestones:**

  | Sleutel | Label |
  |---|---|
  | `eerste-oplossing` | Eerste vraagstuk opgelost |
  | `ketting-drie` | Drie formules aan elkaar zonder hulp |
  | `alle-themas` | Elk gekozen onderwerp zonder hulp (enkel de onderwerpen die in de reeks zitten) |
  | `lange-ketting` | Vier formules aan elkaar zonder hulp |

- **Per opgelost vraagstuk:**
  ```
  evidence.answer({ item: sjabloon-id, skills: [thema], correct, hints, response, expected, ms, errorType? })
  ```
  - `correct` = zonder tip en zonder fout antwoord.
  - `errorType` = `verkeerde-formule` als er een fout antwoord was.
  - `response` = "V = 0,100 m³"; `expected` = "0,100 m³".
- **Voortgang en einde:**
  - `progress(done, count)` na elk vraagstuk.
  - Op het einde een eindscherm ("Klaar! x van de y zonder hulp", zonder herstartknop) en `evidence.complete({ score: x, max: count })`.
- **Zonder opdracht:** het keuzescherm (zie "Onderwerpen").
- **Zonder SDK:** alles werkt, de bewaring zit in het geheugen.
- **Storage:** `formulejacht.v1` = `{ guideDone: boolean, again: string[] }`.

### Teksten (exact)
**Terugkaatsen:**
- `Past niet: {A} is in {eenheid A}, {B} in {eenheid B}.`
- `Vorm de formule eerst om, zodat er aan één kant één letter alleen staat.`
- `{X} staat niet in elke term.`

**Labels op het spookbeeld:**

| Geval | Label |
|---|---|
| factor uit de teller | `÷ onder de breukstreep` |
| factor uit de noemer | `× boven de breukstreep` |
| term met + | `− aan de andere kant` |
| term met − | `+ aan de andere kant` |
| macht 2 | `√ van beide kanten` |
| macht 3 | `∛ van beide kanten` |
| macht ½ | `beide kanten kwadrateren` |
| andere macht k | `beide kanten tot de macht {1/k als breuk}` |
| minteken | `× (−1) aan beide kanten` |

**Reken uit:**
- `Nog niets uit te rekenen: {X} staat nog niet op het blad.`
- `Nog niet uit te rekenen: {Y} is nog onbekend.` / `… {Y} en {Z} zijn nog onbekend.`
- `Er staat nog een macht op {X}. Sleep ze naar de andere kant van het =.`
- `Er staat nog een minteken voor {X}. Sleep het naar de andere kant van het =.`
- `Bijna: zet {X} alleen aan één kant van het =.`
- `Uitgerekend. Gevraagd is {X}.`

**Juist:** `Juist: {label gevraagde} = {uitkomst}`

**Fout:** `Dat klopt niet.` + (uitleg van de valkuil, of `Past elke formule bij deze situatie?`) + ` Tip helpt je verder.`

**Tips:**

| Stap | Tekst |
|---|---|
| plaatsen | `Zet {naam formule} op het blad.` |
| kaartje inpluggen | `Sleep {naam formule} op het gat {Y}.` |
| hulpregel | `Vorm deze formule om tot {Y} = …` |
| regel inpluggen | `Sleep deze formule aan ⠿ op het gat {Y}.` |
| factor overbrengen | `Breng {X} naar de andere kant van het =.` (een groep: `Breng de haakjes naar de andere kant van het =.`) |
| term overbrengen | `Breng de term met {X} naar de andere kant van het =.` |
| wegdelen | `{X} staat aan beide kanten: sleep {X} op {X}.` |
| samennemen | `{X} staat twee keer in dezelfde term: sleep {X} op {X}.` |
| macht | `Sleep de macht van {X} naar de andere kant.` |
| minteken | `Sleep het minteken naar de andere kant.` |
| rekenen | `Druk op Reken uit.` |
| klopt niet | `{uitleg of: Deze formule klopt niet in deze situatie.}` + ` Zet die stap terug met Stap terug.` (regel met ingeplugde formules) of ` Wis ze: sleep ze van het blad.` (losse formule) |
| overbodig | `Deze formule heb je hier niet nodig. Wis ze: sleep ze van het blad.` |
| doodlopend | `Deze weg loopt dood. Zet een stap terug met Stap terug.` |

**Hulpregel onder het blad:** `Over het = naar de andere kant · op een gelijk blokje wegdelen · tik = om te draaien`

**Eindscherm:** `Klaar! {x} van de {N} zonder hulp.`

**Keuzescherm:** titel `Formulejacht`, vraag `Wat wil je oefenen?`, de 6 onderwerpen met hun omschrijving, knop `Start`.

### Toegankelijkheid en toetsenbord
- Kaartjes, factoren, termen, grepen, het =-teken en gaten zijn focusbaar.
  - Enter of spatie kiest ("tikken").
  - Enter op een doel voert de stap uit.
  - Esc annuleert. Delete wist een gekozen regel. Ctrl/Cmd+Z is Stap terug.
- `aria-live` meldt elke stap.
- Doelen zijn op touch ≥ 44px.
- `data-sw-reduced-motion` en `prefers-reduced-motion` zetten de animaties uit.

## Projectstructuur
```
index.html  vite.config.ts  vitest.config.ts  playwright.config.ts  tsconfig.json  package.json
public/{schoolwijs.json, cover.svg}
src/main.ts                     opstart: SDK verbinden, instellingen, reeks starten
src/sw.ts                       SDK-wrapper met standalone-terugval
src/engine/expr.ts              model (Eq, Term, Atom, Group), inlezen, normaliseren, ids
src/engine/units.ts             Belgische getallen
src/engine/evaluate.ts          uitrekenen, dimensies, klaar-check, onbekenden, "klopt"
src/engine/ops.ts               bewerkingen: inpluggen, overbrengen, wegdelen, wortel, minteken, omdraaien
src/engine/sheet.ts             blad met regels en herkomst, acties toepassen, Reken uit
src/engine/tip.ts               algebra-tips, omvormen, kortste weg, tip
src/content/{symbols,formulas,problems,draw}.ts
src/game/{series,session}.ts    reeks, herhalen, bewijs, mijlpalen
src/texts.ts                    alle vaste teksten
src/ui/{render,drag,sheet,app}.ts, src/ui/style.css
e2e/*.spec.ts  .github/workflows/schoolwijs.yml
```

## Keuzes die ik zelf maakte (graag nakijken)
- **De gebaren voor sommen** (zie "Omvormen"): termen grijp je als geheel, een factor alleen bij een product, een minteken als greep.
- **De Tip** zoekt zelf de kortste weg, met een handgeschreven waarheidsfunctie per sjabloon. Daardoor herkent hij elke foute stap, ook zonder gekende valkuil.
- **"Vanuit rust"** is een gegeven v₀ = 0 m/s.
- **Termen wegstrepen** kan niet; geen vraagstuk heeft het nodig.
- **Het uitgewerkte voorbeeld** (de boot) telt niet mee in de reeks en stuurt geen bewijs.
- **Getallen** worden per sjabloon getrokken. De handgeschreven antwoordfunctie is de controle.
- **De mijlpalen** in de tabel hierboven.

## Verificatie
- **`npm test` (Vitest):**
  - motor: alle bewerkingen, ook met sommen en groepen
  - inhoud: elke formule is dimensioneel consistent; sjablonen zijn volledig; het manifest klopt met de code
  - per sjabloon × 20 trekkingen: enkel tips volgen geeft de juiste uitkomst (±0,5%), in hoogstens 40 stappen, en het niveau klopt
  - elke valkuil geeft echt een fout antwoord
  - reeks en herhalen
- **`npx playwright test`:**
  - Op alle vijf schermmaten past alles zonder dat de pagina scrollt (enkel het blad pant).
  - De digibordtekst is 1,5×.
  - Een vraagstuk met sommen lukt via de muis.
  - Een vraagstuk lukt via tikken op 390×670.
  - Een vraagstuk lukt enkel met het toetsenbord.
  - Touch-slepen uit de lijst werkt.
  - Een valkuil gevolgd door de uitleg en Stap terug werkt.
  - De Tip leidt tot de oplossing.
  - Het uitgewerkte voorbeeld werkt.
  - Met een gemockte SDK: één `evidence.answer` per vraagstuk, één `complete`, `progress` en de mijlpalen.
  - Standalone werkt.
  - Reduced motion werkt.
- **Controlelijst van llms.txt** overlopen. Ik zeg eerlijk wat ik niet kon testen (echte iPad/Chromebook).
