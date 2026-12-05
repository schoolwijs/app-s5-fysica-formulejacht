# Formulejacht Fase B — uitvoeringsplan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Doel:** de volledige Schoolwijs-app Formulejacht (mechanica, 5e–6e middelbaar):
- ±35 vraagstuk-sjablonen
- formules in elkaar pluggen en zelf omvormen, ook met sommen
- een Tip die zelf de weg zoekt
- reeks, bewijs, mijlpalen en een uitgewerkt voorbeeld

**Architectuur:**
- Een pure rekenkern (`src/engine`) bewerkt een blad van vergelijkingen. Een kant is een som van termen; een term is een product van atomen en groepen.
- Alle bewerkingen zijn pure functies. De UI en de Tip gebruiken dezelfde `apply(sheet, action)`.
- De Tip zoekt de kortste weg met een handgeschreven waarheidsfunctie per sjabloon.
- De UI is gewone TS en DOM, overgezet van de goedgekeurde mockup (`mockup/src`).

**Stack:**
- Vite 8 + TypeScript 7; `vite-plugin-singlefile` bouwt één `index.html`.
- Vitest 5 voor de logica, Playwright (chromium) voor de UI.
- Geen runtime-dependencies.

**Ontwerp:** `docs/superpowers/specs/2026-12-05-formulejacht-design.md`. Lees het volledig.
- De exacte teksten staan onder "Teksten (exact)".
- Het Schoolwijs-contract staat op https://www.schoolwijs.be/llms.txt.
- Referentiecode van de mockup:
  - `mockup/src/drag.ts`: sleeplaag
  - `mockup/src/render.ts`: weergave
  - `mockup/src/main.ts`: FLIP, tikken, toasts, Reken uit
  - `mockup/src/style.css`
  - `e2e/mockup.spec.ts`: hulpjes voor muis- en touch-slepen

## Global Constraints
- **Taal:** UI en teksten in het Nederlands (Vlaams). Getallen met een decimale komma.
- **Pakketten:** geen nieuwe. Enkel de bestaande devDependencies (vite, vite-plugin-singlefile, typescript, vitest, @playwright/test).
- **Verboden in `src/`:**
  - `alert`, `confirm`, `prompt`, `eval`, `new Function`
  - `document.cookie`, `indexedDB`, `localStorage` (bewaren gaat via `sw.storage`)
  - workers, `fetch`, URL's naar andere websites
- **Paden:** relatief (`base: './'`). Enkel `/_sdk/v1.js` en `/_sdk/v1/theme.css` zijn absolute paden.
- **Maten:** in `rem`. Bij `@media (min-width: 1600px) and (min-height: 800px)`, en bij `html[data-sw-reading='large']` binnen die query, is de lettergrootte `150%`.
- **Past zonder paginascroll** in 1920×870, 1366×550, 1024×610, 768×870 en 390×670. Enkel het blad pant; de formulelijst scrollt intern.
- **Niet tonen:** XP, tijdsdruk, een eigen herstartknop.
- **Exponenten** blijven veelvouden van 1/12: `q(x) = Math.round(x * 12) / 12`.
- **Animaties staan uit** bij `prefers-reduced-motion: reduce`, of als `html[data-sw-reduced-motion]` bestaat en niet `"false"` is.
- **Commits:** op branch `formulejacht-mockup`, en elk bericht eindigt met `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- **Testen:** `npm test` (vitest) en `npm run test:e2e` (playwright) slagen na elke taak.

## Review Focus
1. **Vrij spel brengt het blad in toestanden die de Tip nooit zag:** rare volgorde van omvormen, foute regels, losse hulpregels.
   - Verwacht: de Tip antwoordt altijd, crasht nooit, en leidt terug naar het juiste antwoord.
   - Getest in Taak 5, "tip na willekeurig spel".
2. **Machten anders dan 2:** r³ wordt ∛, r^(3/2), en (som)^½.
   - Verwacht: de greep, het label en de tekening kloppen, en Reken uit werkt.
   - Getest in Taak 2, "wortel met andere machten", en Taak 9, e2e "geostationair".
3. **Dubbele triggers:** dubbelklik op Reken uit of Volgende, of Enter ingedrukt houden.
   - Verwacht: precies één `evidence.answer` per vraagstuk en één `complete`.
   - Getest in Taak 10, e2e "dubbelklik".
4. **Lange regels op de gsm:** een gat rechts buiten beeld.
   - Verwacht: het blad pant automatisch mee tijdens het slepen, en loslaten op dat gat lukt.
   - Getest in Taak 7, e2e "autopan".
5. **De SDK is er wel, maar faalt** (`storage.get` en `evidence.answer` weigeren).
   - Verwacht: de app start en werkt verder, zonder onopgevangen fouten.
   - Getest in Taak 6, unit "sw vangt fouten op", en Taak 10, e2e "falende SDK".

---

### Taak 1: Rekenkern — model, inlezen, normaliseren, uitrekenen, getallen; symbolen en formules

**Bestanden:**
- Maak:
  - `src/content/symbols.ts`, `src/content/formulas.ts`
  - `src/engine/expr.ts`, `src/engine/units.ts`, `src/engine/evaluate.ts`
- Test:
  - `src/engine/expr.test.ts`, `src/engine/units.test.ts`, `src/engine/evaluate.test.ts`
  - `src/content/formulas.test.ts`
- Wijzig: `tsconfig.json` (`include` krijgt `"src"` erbij)

**Interfaces — levert:**
```ts
// src/content/symbols.ts
export type Dim = [number, number, number]; // [kg, m, s]
export interface SymbolInfo { base: string; sub?: string; label: string; unit: string; dim: Dim }
export const SYMBOLS: Record<string, SymbolInfo>;
export function dimOf(atom: string): Dim;          // '#…' en 'pi' → [0,0,0]
export function plainSymbol(atom: string): string; // 'Dt' → 'Δt', 'v0' → 'v₀', 'F_res' → 'F_res', 'rho' → 'ρ'

// src/content/formulas.ts
export type Theme = 'beweging' | 'krachten' | 'cirkelbeweging' | 'gravitatie' | 'energie';
export const THEMES: { id: Theme; label: string; code: string }[];
export interface Formula { id: string; name: string; group: Theme | 'drijven'; src: string }
export const FORMULAS: Formula[];
export function formula(id: string): Formula;

// src/engine/expr.ts
export interface Atom { k: 'atom'; id: string; atom: string; exp: number } // atom: symbool, 'pi' of '#2'
export interface Group { k: 'group'; id: string; terms: Term[]; exp: number }
export type Factor = Atom | Group;
export interface Term { id: string; sign: 1 | -1; facs: Factor[] } // facs [] = 1
export type Side = 'l' | 'r';
export interface Eq { id: string; l: Term[]; r: Term[] }           // kant [] = 0; Eq.id is de regel-id
export type MkId = () => string;
export const other: (s: Side) => Side;
export const q: (x: number) => number;
export const isConst: (atom: string) => boolean;                  // '#…' of 'pi'
export function parseEq(src: string, mkId: MkId): Eq;
export function normalize(eq: Eq): Eq;
export interface Loc { side: Side; term: Term; factor: Factor | null; nested: boolean }
export function locate(eq: Eq, id: string): Loc | null; // id van een bovenste term, of van een factor (ook genest)
export function atomsOf(terms: Term[]): Atom[];         // recursief, in leesvolgorde
export function shape(eq: Eq): string;                  // tekst zonder ids, voor tests

// src/engine/units.ts
export const sup: (n: number | string) => string;
export function fmt(x: number, sig?: number): string; // overgezet uit mockup/src/algebra.ts, zelfde gedrag
export function fmtGiven(x: number): string;

// src/engine/evaluate.ts
export type Values = Record<string, number>;
export function atomValue(atom: string, v: Values): number;   // '#n' → n, 'pi' → π, onbekend → NaN
export function evalTerms(terms: Term[], v: Values): number;   // [] → 0
export function isKnown(atom: string, v: Values): boolean;     // constante of in v
export function unknownsIn(eq: Eq, v: Values): string[];        // uniek, in leesvolgorde, recursief
export function headAtom(eq: Eq, side: Side): string | null;    // één term, teken +, één niet-constant atoom met exp 1
export function readySide(eq: Eq, v: Values): Side | null;      // kop is onbekend, overkant enkel bekenden; links eerst
export function rowResult(eq: Eq, v: Values): { atom: string; value: number } | null; // enkel als readySide === 'l'
export function holds(eq: Eq, truth: Values, tol?: number): boolean | null; // null als een atoom geen waarde heeft
export function close(a: number, b: number, rel?: number): boolean;         // standaard rel 0.01; NaN → false
export function sideDim(terms: Term[]): Dim | null;                          // null bij lege kant of ongelijke termen
```

**Symbolen** (sleutel: weergave, label, eenheid, dimensie [kg,m,s]):

| Sleutel | Weergave | Label | Eenheid | Dimensie |
|---|---|---|---|---|
| m | m | massa | kg | 1,0,0 |
| M | M | massa van het hemellichaam | kg | 1,0,0 |
| g | g | valversnelling | m/s² | 0,1,−2 |
| G | G | gravitatieconstante | N·m²/kg² | −1,3,−2 |
| rho | ρ | dichtheid | kg/m³ | 1,−3,0 |
| V | V | volume | m³ | 0,3,0 |
| F_A, F_z, F_res, F_c, F_g, F_w, F_m, F_N, F_v, F | F met index | archimedeskracht, zwaartekracht, resulterende kracht, centripetale kracht, gravitatiekracht, wrijvingskracht, motor- of trekkracht, normaalkracht, veerkracht, kracht | N | 1,1,−2 |
| mu | μ | wrijvingscoëfficiënt | (leeg) | 0,0,0 |
| k | k | veerconstante | N/m | 1,0,−2 |
| u | u | uitrekking | m | 0,1,0 |
| a | a | versnelling | m/s² | 0,1,−2 |
| a_c | a met index c | centripetale versnelling | m/s² | 0,1,−2 |
| v | v | snelheid | m/s | 0,1,−1 |
| v0 | v met index 0 | beginsnelheid | m/s | 0,1,−1 |
| Dx | Δx | verplaatsing | m | 0,1,0 |
| Dt | Δt | tijdsduur | s | 0,0,1 |
| h | h | hoogte | m | 0,1,0 |
| r | r | straal | m | 0,1,0 |
| T | T | omlooptijd | s | 0,0,1 |
| omega | ω | hoeksnelheid | rad/s | 0,0,−1 |
| f | f | frequentie | Hz | 0,0,−1 |
| E_k, E_p, E_el, W | E met index, W | kinetische, potentiële en elastische energie, arbeid | J | 1,2,−2 |
| P | P | vermogen | W | 1,2,−3 |

**Formules** (in deze volgorde; `id` · naam · groep · bron):

| Groep | Formules |
|---|---|
| beweging | `erb` Eenparige beweging `v = Dx/Dt` · `evrb-v` Snelheid bij EVRB `v = v0 + a*Dt` · `evrb-x` Verplaatsing bij EVRB `Dx = v0*Dt + a*Dt^2/2` · `evrb-tijdloos` Tijdloze formule `v^2 = v0^2 + 2*a*Dx` · `worp-x` Horizontale worp `Dx = v0*Dt` · `val` Vrije val `h = g*Dt^2/2` |
| krachten | `newton2` Tweede wet van Newton `F_res = m*a` · `fz` Zwaartekracht `F_z = m*g` · `wrijving` Wrijvingskracht `F_w = mu*F_N` · `resultante` Resulterende kracht `F_res = F_m - F_w` · `hooke` Wet van Hooke `F_v = k*u` |
| cirkelbeweging | `baansnelheid` Baansnelheid `v = 2*pi*r/T` · `hoeksnelheid` Hoeksnelheid `omega = 2*pi/T` · `v-omega` Baan- en hoeksnelheid `v = omega*r` · `ac` Centripetale versnelling `a_c = v^2/r` · `fc` Centripetale kracht `F_c = m*v^2/r` · `frequentie` Frequentie `f = 1/T` |
| gravitatie | `gravitatiewet` Gravitatiewet `F_g = G*m*M/r^2` · `gveld` Gravitatieveld `g = G*M/r^2` |
| energie | `ek` Kinetische energie `E_k = m*v^2/2` · `ep` Potentiële energie `E_p = m*g*h` · `eel` Elastische energie `E_el = k*u^2/2` · `arbeid` Arbeid `W = F*Dx` · `vermogen` Vermogen `P = W/Dt` · `vermogen-v` Vermogen en snelheid `P = F*v` |
| drijven | `archimedes` Archimedeskracht `F_A = rho*V*g` |

**THEMES:**

| id | label | code |
|---|---|---|
| beweging | Beweging | 11.01.07 |
| krachten | Krachten | 11.01.06 |
| cirkelbeweging | Cirkelbeweging | 11.01.08 |
| gravitatie | Gravitatie | 11.01.13 |
| energie | Energie | 11.01.03 |

**Inlezen:**
- Grammatica: `som := ['-'] product (('+'|'-') product)*`; `product := macht (('*'|'/') macht)*`; `macht := basis ['^' getal]`; `basis := getal | naam | '(' som ')'`.
  - Een getal wordt atoom `'#n'`; `pi` wordt atoom `'pi'`.
  - Haakjes rond één term lossen op in factoren, met de macht per factor. Haakjes rond meer termen worden een `Group`.

**`shape`-formaat:**
- Termen worden gescheiden door ` + ` of ` - `; een negatieve eerste term begint met `-`. Factoren worden gescheiden door een spatie.
- Atomen:
  - `'#2'` wordt `2`.
  - Een exponent ≠ 1 wordt `^` + `String(Math.round(exp * 1000) / 1000)`.
- Een groep wordt `(…)`, met `^exp` als exp ≠ 1.
- Een lege term wordt `1`; een lege kant wordt `0`.

**`normalize`** werkt van binnen naar buiten en behoudt de ids van wat blijft:
1. Weg: atomen met exp 0, atomen `'#1'` en groepen met exp 0.
2. **Groep met één term**, als het teken + is of de exp geheel is: de groep wordt de factoren van die term, met exp × groep-exp. Het teken (−1)^exp gaat naar de omringende term.
3. **Term die enkel uit één groep met exp 1 bestaat:** de termen van die groep komen in de omringende lijst, met hun teken × het teken van de term.

**`fmtGiven`:**
- Is |x| ≥ 1e5, of 0 < |x| < 1e-3: dan `a × 10ⁿ`. De mantisse komt uit `toPrecision(12)`, zonder nullen achteraan.
- Anders `Number(x.toPrecision(12))` met een komma.

**`holds`:**
- Waar als |L − R| ≤ tol·max(|L|, |R|), met tol standaard 1e-6.
- Waar als beide 0 zijn.
- Onwaar bij NaN.

- [ ] **Stap 1: Schrijf de falende tests**

```ts
// src/engine/expr.test.ts
let n = 0; const mk = () => `t${n++}`;
it('leest formules in als termen en factoren', () => {
  expect(shape(parseEq('v = Dx/Dt', mk))).toBe('v = Dx Dt^-1');
  expect(shape(parseEq('Dx = v0*Dt + a*Dt^2/2', mk))).toBe('Dx = v0 Dt + a Dt^2 2^-1');
  expect(shape(parseEq('F_res = F_m - F_w', mk))).toBe('F_res = F_m - F_w');
  expect(shape(parseEq('v^2 = v0^2 + 2*a*Dx', mk))).toBe('v^2 = v0^2 + 2 a Dx');
  expect(shape(parseEq('f = 1/T', mk))).toBe('f = T^-1');
  expect(shape(parseEq('x = (a + b)^2*c', mk))).toBe('x = (a + b)^2 c');
  expect(shape(parseEq('x = (a*b)^2', mk))).toBe('x = a^2 b^2');
});
it('geeft elke vergelijking, term en factor een eigen id')       // alle ids in parseEq('Dx = v0*Dt + a*Dt^2/2') zijn uniek
it('normaliseert groepen, nullen en enen, en behoudt ids')
// ([+ (a b)^2] = c) → 'a^2 b^2 = c' ; ([+ (-a)^3]) → '-a^3' ; ([+ (-a)^0.5]) blijft '(-a)^0.5'
// 'c + (a - b)' → 'c + a - b' ; 'c - (a - b)' → 'c - a + b' ; 'a^0 b' → 'b' ; '#1 b' → 'b'
// de id van a is na normalize dezelfde
it('vindt termen en factoren terug, ook genest') // locate op een atoom in een groep → nested true

// src/engine/units.test.ts
it('fmt zoals de mockup', () => { expect(fmt(0.1)).toBe('0,100'); expect(fmt(15.344)).toBe('15,3');
  expect(fmt(5546)).toBe('5,55 × 10³'); expect(fmt(6.67e-11)).toBe('6,67 × 10⁻¹¹'); });
it('fmtGiven toont gegevens exact', () => {
  for (const [x, s] of [[1000,'1000'],[0.25,'0,25'],[9.81,'9,81'],[0,'0'],[0.05,'0,05'],[86164,'86164'],
    [6.77e6,'6,77 × 10⁶'],[5.97e24,'5,97 × 10²⁴'],[6.67e-11,'6,67 × 10⁻¹¹'],[3.7e8 + 14e6,'3,84 × 10⁸']] as const)
    expect(fmtGiven(x)).toBe(s);
});

// src/engine/evaluate.test.ts
it('rekent sommen, producten en groepen uit')  // 'Dx = v0*Dt + a*Dt^2/2' rechts met {v0:2,Dt:3,a:4} → 24; 'x = (a+b)^2*c' {a:1,b:2,c:3} → 27
it('somt onbekenden op in leesvolgorde')       // parseEq('F_c = m*v^2/r'), {r:1} → ['F_c','m','v']
it('herkent een kop')                          // 'v = …' l → 'v'; '2*v', 'v^2', '-v', 'pi' → null
it('readySide en rowResult')                   // 'm/rho = V' {m:100,rho:1000} → 'r'; na omwisselen 'l' en waarde 0.1; met onbekende rechts → null
it('holds')                                    // 'F_z = m*g' met {F_z:981,m:100,g:9.81} → true; F_z:900 → false; zonder F_z → null; '0 = 0' → true
it('close')                                    // close(100.5,100) true; close(102,100) false; close(NaN,1) false

// src/content/formulas.test.ts
it('elke formule leest in, gebruikt enkel gekende symbolen en is dimensioneel consistent', () => {
  for (const f of FORMULAS) { const eq = parseEq(f.src, mk);
    for (const a of atomsOf([...eq.l, ...eq.r])) expect(isConst(a.atom) || a.atom in SYMBOLS).toBe(true);
    expect(sideDim(eq.l)).not.toBeNull(); expect(sideDim(eq.l)).toEqual(sideDim(eq.r)); }
});
it('26 formules, unieke ids, elke groep bestaat')
```

- [ ] **Stap 2: Voer ze uit en zie ze falen**

Voer uit: `npx vitest run src/`
Verwacht: FAIL (de modules bestaan nog niet).

- [ ] **Stap 3: Schrijf de modules met de signaturen hierboven**
  - Zet `fmt` en `sup` over uit `mockup/src/algebra.ts`.

- [ ] **Stap 4: Voer de tests uit**

Voer uit: `npm test`
Verwacht: alles PASS (de mockup-tests blijven groen).

- [ ] **Stap 5: Commit:** `git add src tsconfig.json && git commit -m "Rekenkern: model met termen en groepen, inlezen, uitrekenen, getallen"`

---

### Taak 2: Bewerkingen — inpluggen, overbrengen, wegdelen, wortel, minteken

**Bestanden:**
- Maak: `src/engine/ops.ts`
- Test: `src/engine/ops.test.ts`

**Interfaces:**
- **Gebruikt:** alles uit `expr.ts`, `evaluate.ts` (`headAtom`) en `dimOf` uit Taak 1.
- **Levert:**
```ts
export function heads(eq: Eq): Side[];
export function plugFor(src: Eq, hole: string): { head: Side; insert: Term[] } | null; // eerst kop === hole, anders zelfde dimensie
export function substitute(target: Eq, hole: string, insert: Term[], mkId: MkId): { eq: Eq; added: string[] };
export function moveFactor(eq: Eq, fid: string, mkId: MkId): Eq | null;
export function moveTerm(eq: Eq, tid: string): Eq | null;
export interface Combined { eq: Eq; kind: 'cancel' | 'merge'; gone: string[]; changed: string[] }
export function combine(eq: Eq, aId: string, bId: string): Combined | 'not-every-term' | null;
export function canRoot(eq: Eq, side: Side): boolean;
export function rootBoth(eq: Eq, side: Side, mkId: MkId): Eq | null;
export function canNegate(eq: Eq, side: Side): boolean;
export function negateBoth(eq: Eq): Eq;
export function swap(eq: Eq): Eq;
```
Elk resultaat gaat door `normalize`. Wat verschuift, houdt zijn id (nodig voor FLIP).

**`substitute`:** vervangt elk atoom (ook genest) met `atom === hole`. Dat atoom heeft exp e.
- `insert` is één term met teken +: de factoren komen in de plaats, met exp × e.
- `insert` is één term met teken − en e = 1: idem, en het teken van de omringende term draait om.
- Anders: een `Group { terms: insert, exp: e }`.
- De ids:
  - De eerste vervanging houdt de ids van `insert`; latere krijgen nieuwe (diep).
  - `added` = de ids van de ingevoegde bovenste factoren.

**`moveFactor`:**
- `fid` moet een bovenste factor zijn van een kant met precies één term; anders `null`.
- De factor gaat uit de term. Een lege term blijft staan als "1".
- De overkant:
  - is ze `[]`, dan blijft ze `[]`;
  - heeft ze één term, dan komt de factor erbij met −exp;
  - heeft ze meer termen, dan wordt ze `[Term{+, [Group{oude termen, exp 1}, factor^−exp]}]`.

**`moveTerm`:** de bovenste term gaat naar de overkant, achteraan, met het teken omgekeerd.

**`combine(a, b)`:**
- a en b zijn bovenste atomen met hetzelfde `atom` en een verschillende id; anders `null`.
- **Dezelfde term:** de exp van b wordt q(ea + eb), a verdwijnt. `cancel` als het resultaat 0 is, anders `merge`.
- **Dezelfde kant, andere termen:** `null`.
- **Andere kant, exponenten met hetzelfde teken:**
  - Elke bovenste term aan beide kanten moet een direct atoom met die letter hebben, met een exponent van datzelfde teken; anders `'not-every-term'`.
  - Per term is er een vertegenwoordiger: a in de term van a, b in de term van b, elders het eerste passende atoom.
  - c = teken · min |exp van de vertegenwoordigers|. Elke vertegenwoordiger krijgt exp − c. Het resultaat is `cancel`.
- **Andere kant, exponenten met tegengesteld teken:** beide kanten moeten precies één term hebben, anders `null`. b krijgt q(eb − ea), a verdwijnt: `merge`, of `cancel` bij 0.

**`canRoot`:** de kant is één term met teken +, met één factor met exp > 0 en ≠ 1.

**`rootBoth`:**
- k = die exp; de factor krijgt exp 1.
- De overkant:
  - is ze `[]`, dan blijft ze `[]`;
  - is ze één term met teken +, dan krijgt elke factor exp q(exp/k);
  - anders wordt ze `[Term{+, [Group{termen, q(1/k)}]}]`.

**`canNegate`:** de kant is één term met teken −. **`negateBoth`** keert het teken van alle bovenste termen aan beide kanten om.

- [ ] **Stap 1: Schrijf de falende tests**

`card(id)` = `parseEq(formula(id).src, mk)`. `fa(eq, atom, side?, exp?)` en `te(eq, atom)` zoeken een atoom en een bovenste term zoals `f()` in `mockup/src/sheet.test.ts`.

```ts
it('de boot')   // F_A in archimedes ← fz: 'm g = rho V g'; combine(g_l, g_r): kind 'cancel', gone.length 2, 'm = rho V';
                // moveFactor(rho): 'm rho^-1 = V'; swap: 'V = m rho^-1'
it('de vallende bal') // E_k in ek ← ep: 'm g h = m v^2 2^-1'; m wegdelen; moveFactor(#2): 'g h 2 = v^2';
                      // canRoot r true, l false; rootBoth(r): 'g^0.5 h^0.5 2^0.5 = v'
it('een tweede formule apart omvormen en inpluggen') // plugFor(ep,'m') null; ep: g en h overbrengen → plugFor(…,'m') niet null;
                      // m in ek vervangen: 'E_k = E_p g^-1 h^-1 v^2 2^-1'; added = de ids van de insert
it('de satelliet: samennemen aan dezelfde kant en over het =') // de mockup-test, met evaluatie T ≈ 2π√(r³/GM) (verhouding 1 op 1e-9)
it('som: v = v0 + a·Δt naar a') // moveTerm(v0): 'v - v0 = a Dt'; moveFactor(Dt): '(v - v0) Dt^-1 = a'
it('som: factor uit een kant met meer termen kan niet') // moveFactor(v0 in 'v = v0 + a Dt') === null
it('som: tijdloze formule naar v') // rootBoth(l) op 'v^2 = v0^2 + 2 a Dx': 'v = (v0^2 + 2 a Dx)^0.5'
it('minteken') // 'v = v0 + a Dt': moveTerm(a Dt) → 'v - a Dt = v0'; moveTerm(v) → '-a Dt = v0 - v';
               // canNegate(l) true; negateBoth → 'a Dt = -v0 + v'
it('inpluggen in en met een som') // resultante: F_res ← [m a] → 'm a = F_m - F_w'; F_w ← wrijving → 'm a = F_m - mu F_N';
               // F_N ← fz → 'm a = F_m - mu m g'; archimedes F_A ← resultante → 'F_m - F_w = rho V g';
               // ek v ← evrb-v → 'E_k = m (v0 + a Dt)^2 2^-1'; ac v ← baansnelheid → 'a_c = 2^2 pi^2 r^2 T^-2 r^-1'
it('plugFor kiest de exacte letter, anders dezelfde eenheid') // fz op 'F_z' en op 'F_N' → head 'l'; evrb-tijdloos op 'v' → null
it('wegdelen in elke term') // 'm g h + m v0^2 2^-1 = m v^2 2^-1': combine(m van term 1 links, m rechts) → 'g h + v0^2 2^-1 = v^2 2^-1';
               // 'm a = F_m - mu m g': combine(m links, m in mu m g) → 'not-every-term'
it('combine-regels') // de mockup-gevallen ('r^2 = r G' → 'r = G', gone [b], changed [a]; 'r^-1 = r^2' → '1 = r^3');
               // andere letters → null; zelfde kant, andere termen → null
it('wortel met andere machten') // 'r^3 = G M' → 'r = G^0.333 M^0.333' (exp exact 4/12); 'r^1.5 = x' → 'r = x^0.667';
               // 'v^0.5 = a' → 'v = a^2'; canRoot false bij exp 1, exp < 0, twee factoren, teken −; 'v^2 = -x' → 'v = (-x)^0.5'
```

- [ ] **Stap 2: `npx vitest run src/engine/ops.test.ts`.** Verwacht: FAIL.
- [ ] **Stap 3: Schrijf `src/engine/ops.ts` volgens de regels hierboven.**
- [ ] **Stap 4: `npm test`.** Verwacht: PASS.
- [ ] **Stap 5: Commit:** `git commit -m "Rekenkern: bewerkingen met sommen, groepen en mintekens"`

---

### Taak 3: Het blad — regels met herkomst, acties, Reken uit

**Bestanden:**
- Maak: `src/engine/sheet.ts`
- Test: `src/engine/sheet.test.ts`

**Interfaces:**
- **Gebruikt:** Taak 1 en 2.
- **Levert:**
```ts
export interface Plug { formula: string; hole: string }
export interface Row { eq: Eq; base: string; plugs: Plug[] }     // regel-id = eq.id
export interface Sheet { rows: Row[] }
export type Action =
  | { k: 'place'; formula: string }
  | { k: 'plugCard'; formula: string; row: string; hole: string }
  | { k: 'plugRow'; from: string; row: string; hole: string }
  | { k: 'moveFactor'; row: string; fid: string }
  | { k: 'moveTerm'; row: string; tid: string }
  | { k: 'combine'; row: string; a: string; b: string }
  | { k: 'root'; row: string; side: Side }
  | { k: 'negate'; row: string }
  | { k: 'swap'; row: string }
  | { k: 'remove'; row: string };
export type Refusal =
  | { refused: 'mismatch'; src: string; hole: string }   // src = eerste kop-letter van de bron
  | { refused: 'no-head' }
  | { refused: 'not-every-term'; atom: string }
  | { refused: 'invalid' };
export interface Anim { added?: string[]; gone?: string[]; changed?: string[]; kind?: 'cancel' | 'merge'; newRow?: string; removedRow?: string }
export function apply(sheet: Sheet, a: Action, mkId: MkId): { sheet: Sheet; anim: Anim } | Refusal;
export const isRefusal: (x: unknown) => x is Refusal;
export type Why =
  | { k: 'absent'; atom: string } | { k: 'unknowns'; atoms: string[] }
  | { k: 'power'; atom: string } | { k: 'minus'; atom: string } | { k: 'alone'; atom: string };
export interface ComputeResult {
  sheet: Sheet;                                         // regels die rechts klaar waren, zijn omgedraaid
  results: { row: string; atom: string; value: number }[];
  asked: { row: string; value: number } | null;         // de laatste regel met het gevraagde als kop
  why: Why | null;                                       // enkel als asked null is
}
export function compute(sheet: Sheet, values: Values, asked: string): ComputeResult;
```

**Regels voor `apply`:**
- `apply` verandert de invoer nooit.
- **`place`:** een nieuwe regel `{ eq: parseEq(src), base: formula, plugs: [] }` achteraan, met `anim.newRow`.
- **`plugCard` / `plugRow`:**
  - Geeft `plugFor` `null`:
    - zonder koppen → `no-head`;
    - anders → `mismatch` met de eerste kop-letter.
  - Bij succes:
    - `plugs` van de doelregel krijgt `{ formula, hole }`;
    - bij `plugRow` komt daar `{ formula: from.base, hole }, ...from.plugs` bij, en verdwijnt de bronregel (`removedRow`).
- **De andere acties:** geeft de bewerking `null`, dan volgt `invalid`. `'not-every-term'` → die weigering, met de letter.

**`why`:**
- Geen regel bevat het gevraagde → `absent`.
- Anders neemt `why` de regel met het gevraagde en de minste andere onbekenden; bij gelijkheid de laatste:
  - er zijn andere onbekenden → `unknowns`;
  - anders, als de kant met het gevraagde één term met één factor is:
    - teken − → `minus`;
    - exp ≠ 1 → `power`;
  - anders → `alone`.

- [ ] **Stap 1: Schrijf de falende tests**

```ts
it('place, plugCard en plugRow houden de herkomst bij') // place archimedes; plugCard fz op F_A: plugs [{formula:'fz',hole:'F_A'}];
       // place ep, g en h overbrengen; plugRow die regel op m van ek: plugs [{formula:'ep',hole:'m'}], 1 regel minder
it('weigert met de juiste reden') // plugCard ep op m van ek → {refused:'mismatch',src:'E_p',hole:'m'};
       // plugCard evrb-tijdloos op v → {refused:'no-head'}; combine m/m in 'm a = F_m - mu m g' → {refused:'not-every-term',atom:'m'}
it('verandert het blad niet')    // structuredClone ervoor === erna na elke actie
it('Reken uit draait om en rekent') // boot-pad tot 'm rho^-1 = V' → compute: sheet heeft 'V = m rho^-1', asked.value 0.1
it('Reken uit zegt waarom niet')  // absent (enkel fz, gevraagd V); unknowns ['F_A'] (enkel archimedes);
       // power ('g h 2 = v^2'); minus ('-a = (v0 - v) Dt^-1' met v0, v, Dt gekend); alone ('m = rho V')
```

- [ ] **Stap 2:** `npx vitest run src/engine/sheet.test.ts` → FAIL.
- [ ] **Stap 3: Schrijf `src/engine/sheet.ts`.**
- [ ] **Stap 4:** `npm test` → PASS.
- [ ] **Stap 5: Commit:** `git commit -m "Rekenkern: blad met herkomst, acties en Reken uit"`

---

### Taak 4: Inhoud — sjablonen, trekken, waarheidsfuncties

**Bestanden:**
- Maak: `src/content/problems.ts`, `src/content/draw.ts`
- Test: `src/content/problems.test.ts`

**Interfaces:**
- **Gebruikt:** `SYMBOLS`, `Theme`, `THEMES`, `Values`, `fmtGiven`.
- **Levert:**
```ts
// problems.ts
export interface GivenSpec { sym: string; label: string; min: number; max: number; step: number } // min === max: vast
export interface Trap { formula: string; hole?: string; why: string }
export interface Template {
  id: string; theme: Theme | 'drijven'; level: 1 | 2 | 3 | 4; title: string;
  text: string;              // met {sym} voor elk gegeven
  givens: GivenSpec[]; asked: string; askedLabel: string;
  truth: (v: Values) => Values; // alle grootheden van de situatie, gegevens ongewijzigd erin
  traps?: Trap[];
}
export const TEMPLATES: Template[]; // 35, zonder de boot
export const GUIDE: Template;       // de boot
export function template(id: string): Template; // ook 'boot'
// draw.ts
export function mulberry32(seed: number): () => number;
export function draw(t: Template, rnd: () => number): Values; // k = floor(rnd·(n+1)), waarde = Number((min + k·step).toPrecision(12))
export interface Drawn { t: Template; values: Values; truth: Values; text: string }
export function drawProblem(t: Template, rnd: () => number): Drawn; // text: {sym} → fmtGiven(waarde) + ' ' + eenheid (geen spatie bij lege eenheid)
```

**Teksten van de vraagstukken:**
- 1 tot 3 zinnen, een alledaagse situatie, in het Nederlands.
- Elk gegeven staat er als `{sym}`. Het gevraagde staat er in woorden, niet als symbool.
- "Vanuit rust" geef je als het gegeven v₀ = 0.
- De boot neemt tekst, titel, gegevens en `askedLabel` "ondergedompeld volume" over uit `mockup/src/model.ts`, met `{m}` en `{rho}` als plaatshouders.
- Titels en `askedLabel` schrijf je zelf. `askedLabel` is een kort zelfstandig naamwoord met kleine letter.

**g = 9,81** is overal een vast gegeven (label "valversnelling"), tenzij hieronder anders staat. **G = 6,67e-11** is vast (label "gravitatieconstante").

**Massa's die je vrij kiest** (de bal 0,5 kg, de satelliet 1000 kg, het karretje van de achtbaan 500 kg) staan enkel in `truth`, niet bij de gegevens.

**Tabel van de sjablonen:**
- "niv" is het aantal formules in de kortste weg.
- Bereik: `min–max/stap`.
- **Waarheid:** de grootheden naast de gegevens.

| id | thema | niv | gegevens | gevraagd | waarheid | valkuil |
|---|---|---|---|---|---|---|
| fietser | beweging | 1 | Dx 400–1200/50; Dt 60–240/10 | v | v=Dx/Dt | |
| optrekken-v | beweging | 1 | v0 5–15/1; a 1–3/0.1; Dt 3–10/1 | v | v=v0+aDt; Dx=v0Dt+aDt²/2 | erb |
| optrekken-a | beweging | 1 | v0 2–10/1; v 15–30/1; Dt 4–12/1 | a | a=(v−v0)/Dt; Dx=(v0+v)Dt/2 | erb |
| startbaan | beweging | 1 | v0 0; v 60–80/1; Dx 1200–2000/100 | a | a=(v²−v0²)/(2Dx); Dt=(v−v0)/a | erb |
| val-tijd | beweging | 1 | h 5–45/5; g | Dt | Dt=√(2h/g) | |
| worp | beweging | 2 | h 0.80–1.20/0.05; v0 1.5–4.0/0.1; g | Dx | Dt=√(2h/g); Dx=v0Dt | |
| optrekken-afstand | beweging | 2 | v0 4–12/1; v 20–30/1; Dt 5–12/1 | Dx | a=(v−v0)/Dt; Dx=v0Dt+aDt²/2 | erb |
| worp-hoogte | beweging | 2 | Dx 1.0–3.0/0.1; v0 2.0–5.0/0.1; g | h | Dt=Dx/v0; h=gDt²/2 | |
| kar | krachten | 1 | m 20–60/5; F_res 40–150/5 | a | a=F_res/m | |
| maan | krachten | 1 | m 70–110/5; g 1.62 (valversnelling op de maan) | F_z | F_z=mg | |
| optrekken-kracht | krachten | 2 | m 900–1500/50; v0 0; v 20–30/1; Dt 8–14/1 | F_res | a=(v−v0)/Dt; F_res=ma; Dx=(v0+v)Dt/2 | erb |
| slee | krachten | 2 | m 10–40/5; F_m 60–150/5; F_w 10–40/5 | a | F_res=F_m−F_w; a=F_res/m | |
| veer-blok | krachten | 2 | m 0.5–2.0/0.1; k 50–200/10; u 0.02–0.10/0.01 | a | F_v=ku; F_res=F_v; a=F_res/m | |
| veer-massa | krachten | 2 | m 0.2–1.0/0.1; k 20–100/5; g | u | F_z=F_v=mg; u=F_v/k | |
| kist-resultante | krachten | 3 | m 30–80/5; mu 0.20–0.50/0.05; F_m 400–600/10; g | F_res | F_z=F_N=mg; F_w=μF_N; F_res=F_m−F_w; a=F_res/m | fz→F_res |
| kist-versnelling | krachten | 4 | zoals kist-resultante | a | zoals kist-resultante | fz→F_res |
| draaimolen | cirkelbeweging | 1 | r 2.0–6.0/0.5; T 4–12/1 | v | v=2πr/T; ω=2π/T; f=1/T; a_c=v²/r | |
| ventilator | cirkelbeweging | 1 | T 0.02–0.10/0.01 | omega | ω=2π/T; f=1/T | frequentie→omega |
| centrifuge | cirkelbeweging | 2 | r 0.10–0.30/0.05; T 0.010–0.050/0.005 | a_c | v=2πr/T; a_c=v²/r; ω=2π/T; f=1/T | |
| bocht | cirkelbeweging | 1 | m 800–1400/50; v 10–25/1; r 40–120/10 | F_c | F_c=mv²/r; a_c=v²/r | |
| slinger | cirkelbeweging | 3 | m 0.5–2.0/0.1; r 0.8–1.6/0.1; f 0.5–2.0/0.1 | F_c | T=1/f; v=2πr/T; ω=2πf; a_c=v²/r; F_c=mv²/r | frequentie→omega |
| wasmachine | cirkelbeweging | 2 | f 10–20/1 | omega | T=1/f; ω=2π/T | frequentie→omega |
| aarde-maan | gravitatie | 1 | m 7.35e22 (maan); M 5.97e24 (aarde); r 3.70e8–4.00e8/1e6; G | F_g | F_g=GmM/r² | |
| g-planeet | gravitatie | 1 | M 5.0e23–7.0e23/1e22; r 3.2e6–3.6e6/1e5; G | g | g=GM/r² | |
| massa-planeet | gravitatie | 1 | g 3.0–12.0/0.1 (aan het oppervlak); r 3.0e6–7.0e6/1e5; G | M | M=gr²/G | |
| satelliet-v | gravitatie | 2 | r 6.70e6–7.50e6/1e4; M 5.97e24; G | v | **ORBIT:** m=1000; v=√(GM/r); F_g=F_c=GmM/r²; a_c=g=GM/r²; T=2πr/v; ω=v/r; f=1/T | |
| satelliet-T | gravitatie | 3 | zoals satelliet-v | T | ORBIT | |
| geostationair | gravitatie | 3 | T 86164; M 5.97e24; G | r | r=∛(GMT²/(4π²)), dan ORBIT | |
| satelliet-f | gravitatie | 4 | zoals satelliet-v | f | ORBIT | |
| bal-val | energie | 2 | h 5–30/1; g | v | m=0.5; E_p=E_k=mgh; v=√(2gh) | |
| lift | energie | 2 | m 500–1200/50; h 10–40/5; Dt 10–40/5; g | P | W=E_p=mgh; P=W/Dt | |
| veerkanon | energie | 2 | k 200–600/20; u 0.05–0.15/0.01; m 0.02–0.10/0.01 | v | E_el=E_k=ku²/2; v=u√(k/m) | |
| arbeid | energie | 1 | F 50–300/10; Dx 2–20/1 | W | W=FDx | |
| achtbaan | energie | 2 | v 10–30/1; g | h | m=500; h=v²/(2g); E_k=E_p=mv²/2 | |
| paard-slee | energie | 3 | m 100–300/10; mu 0.05–0.20/0.01; v 1.0–3.0/0.1; g | P | F_z=F_N=mg; F_w=F=F_m=μF_N; P=Fv | fz→F |
| boot (GUIDE) | drijven | 2 | m 100; rho 1000; g | V | F_z=F_A=mg; V=m/ρ | |

**Uitleg bij de valkuilen:**
- `erb` (zonder gat): `v = Δx/Δt geldt enkel bij een constante snelheid. Hier versnelt het voertuig.`
- `fz` → `F_res`: `De zwaartekracht staat loodrecht op de beweging. Ze is hier niet de resulterende kracht.`
- `frequentie` → `omega`: `f = 1/T is het aantal toeren per seconde. De hoeksnelheid is ω = 2π/T.`
- `fz` → `F`: `Het paard trekt horizontaal. Die kracht is even groot als de wrijvingskracht, niet als de zwaartekracht.`

- [ ] **Stap 1: Schrijf de falende tests**

```ts
it('35 sjablonen met unieke ids; elk thema ≥ 5; niveaus 1–4 komen voor; GUIDE heeft id boot')
it('gegevens en gevraagde zijn symbolen; het gevraagde is geen gegeven; elke {plaats} in de tekst is een gegeven')
it('50 trekkingen per sjabloon: binnen het bereik en op de stap; truth bevat elk gegeven ongewijzigd en het gevraagde;
    alle waarden zijn eindig; het gevraagde is > 0; elke sleutel van truth staat in SYMBOLS')
it('drawProblem vult de tekst in') // boot met seed 1: de tekst bevat '100 kg'; mulberry32(1) geeft telkens dezelfde reeks
```

- [ ] **Stap 2:** `npx vitest run src/content` → FAIL.
- [ ] **Stap 3: Schrijf `problems.ts` en `draw.ts` volgens de tabel.**
- [ ] **Stap 4:** `npm test` → PASS.
- [ ] **Stap 5: Commit:** `git commit -m "Inhoud: 35 sjablonen met waarheidsfuncties en valkuilen"`

---

### Taak 5: De Tip — omvormen, kortste weg, tip

**Bestanden:**
- Maak: `src/engine/tip.ts`
- Test: `src/engine/tip.test.ts`

**Interfaces:**
- **Gebruikt:** Taak 1–4.
- **Levert:**
```ts
export interface TipInput { asked: string; values: Values; truth: Values; traps: Trap[] }
export const tipInput: (d: Drawn) => TipInput;
export function nextAlgebra(eq: Eq, target: string, values: Values): Action | 'done' | null; // acties met row = eq.id
export function isolate(src: string, target: string, values: Values): Eq | null;           // target alleen links
export function dependsOn(eq: Eq, atom: string, truth: Values): boolean;  // ×2 en ×3.7 op atom breekt holds
export function openUnknowns(eq: Eq, input: TipInput): string[];          // onbekend, ≠ asked, en de regel hangt ervan af
export interface Step { formula: string; hole: string; head: string; helper: boolean }
export interface Route { from: { row: string } | { formula: string }; steps: Step[] }
export function shortestRoute(sheet: Sheet, input: TipInput): Route | null;
export function level(input: TipInput): number | null;    // 1 + steps van de kortste route op een leeg blad
export type Tip =
  | { k: 'wrong'; row: string; why: string | null; hasPlugs: boolean }
  | { k: 'unneeded'; row: string }
  | { k: 'place'; formula: string }
  | { k: 'helper'; formula: string; atom: string }
  | { k: 'plug-card'; formula: string; row: string; hole: string }
  | { k: 'plug-row'; from: string; row: string; hole: string }
  | { k: 'algebra'; row: string; action: Action }
  | { k: 'compute' }
  | { k: 'stuck'; row: string };
export function tip(sheet: Sheet, input: TipInput): Tip;
export function tipAction(t: Tip): Action | null;  // place/helper → place; plug-* → plugCard/plugRow; algebra → action; anders null
```

**`nextAlgebra`** (de eerste regel die past):
1. **Wegdelen:** voor elke onbekende letter u ≠ target (niet in `values`, niet constant), in leesvolgorde, met ≥ 2 bovenste voorkomens: probeer `combine` op de paren (1e,2e), (1e,3e), … Het eerste `Combined` wordt de actie.
2. **Samennemen:** staat target ≥ 2 keer bovenaan, probeer dan op dezelfde manier paren van target.
3. **Klaar:** `headAtom(eq, l|r) === target` → `'done'`.
4. **Omvormen:** target staat één keer, eventueel in een groep. S is zijn kant, T de bovenste term die hem bevat, F de bovenste factor van T die hem bevat.
   - a. S heeft meer termen → `moveTerm` (de eerste term ≠ T).
   - b. T heeft andere factoren → `moveFactor` (de eerste factor ≠ F).
   - c. T heeft teken − → `negate`.
   - d. F.exp > 0 en ≠ 1 → `root(S)`. F.exp < 0 → `moveFactor(F)`.
   - e. Anders → `null`.

**`isolate`:**
- Leest de formule in en volgt `nextAlgebra` tot `'done'`, hoogstens 30 stappen.
- Komt target niet precies één keer voor, of loopt het vast → `null`.
- Op het einde staat de kop links (`swap` als dat nodig is).
- Cache per (src, target).

**`shortestRoute`** (algoritme):
```
holdsF(F)     = holds(parseEq(F.src), truth) === true
isolatable(F, X) = X komt precies één keer voor in F, en is geen constante
toestand      = { eq, depth, helpers, first: Step | null, from }
sleutel(eq)   = gesorteerde openUnknowns(eq) + '|' + (bevat asked && dependsOn(eq, asked))
doel(eq)      = openUnknowns leeg && bevat asked && dependsOn(eq, asked)

beginwaarden:
  - elke regel die klopt (holds === true), met depth 0, from {row}
  - elke formule F met holdsF(F), met depth 1, from {formula: F.id}

breedte-eerst over depth, met maxDepth 5:
  kanten vanuit eq, voor elke u in openUnknowns(eq), voor elke F met holdsF(F) en elke X in F met:
    isolatable(F, X), dimOf(X) == dimOf(u), (X == u || X niet gegeven), close(truth[X], truth[u], 1e-6)
  dan:
    helper = !heads(card F).some(s => headAtom(card F, s) === X)
    rhs    = isolate(F.src, X, values).r
    nieuwe eq = substitute(eq, u, rhs)
  kaartpluggen gaan voor hulpregels
  per sleutel blijft de eerste bezoeker; op dezelfde depth wint wie minder helpers heeft
  de eerste depth met doelen bepaalt de route:
    - minste helpers
    - daarna een bestaande regel voor een nieuwe formule
    - daarna de regel met meer plugs, dan de vroegste
```

**`tip`** (in deze volgorde):
1. **Elke regel, van boven naar onder:**
   - `holds(eq, truth) === false` → `wrong`.
     - `why` = de eerste valkuil met `formula ∈ {base, ...plugs.formula}`, en als er een `hole` is, met een plug `{formula, hole}`. Anders `null`.
     - `hasPlugs` = `plugs.length > 0`.
   - `holds === null` → `unneeded`.
2. **De route:** `route = shortestRoute(...)`.
   - Geen route → `stuck`, op de regel met het gevraagde, anders de laatste regel.
   - Bij een leeg blad zonder route: `stuck` met row `''`.
3. **De route vertrekt van een nieuwe formule** → `place`.
4. **De route heeft stappen.** Neem de eerste stap {formula F, hole u, head X}:
   - Er is een andere regel met `base === F`:
     - X is er een kop van → `plug-row`;
     - anders → `algebra` met `nextAlgebra(helper.eq, X)`; is die `null` → `stuck` op de hulpregel.
   - Het kaartje heeft kop X → `plug-card`.
   - Anders → `helper`.
5. **Geen stappen meer** → `nextAlgebra(main.eq, asked)`:
   - `'done'` en `readySide` niet null → `compute`;
   - een actie → `algebra`;
   - anders → `stuck`.

- [ ] **Stap 1: Schrijf de falende tests**

```ts
const solve = (d: Drawn) => { /* begin met een leeg blad en een eigen mkId; hoogstens 40 keer:
   t = tip(sheet, tipInput(d)); bij 'compute' → compute(sheet, d.values, asked), en verwacht close(asked.value, truth[asked], 0.005);
   anders: a = tipAction(t), verwacht a niet null en apply(...) geen Refusal */ };
it('isolate vormt elke formule naar elke letter die één keer voorkomt', () => { /* voor elke F en X: willekeurige
   positieve waarden voor alle andere atomen, X uit de rechterkant berekenen, dan holds(parseEq(F.src), alles) === true */ });
it('isolate weigert een letter die twee keer staat')           // isolate(evrb-x, 'Dt') === null
it('nextAlgebra: geostationair klassiek pad')                   // 'G m M r^-2 = m 2^2 pi^2 r^2 T^-2 r^-1':
   // achtereenvolgens combine (m), combine (r^-2 met r^2), combine (r^4 met r^-1), 3× moveFactor, root(r), dan 'done'
it('tip-reeks voor de boot')  // kinds: place(archimedes), plug-card(fz → F_A), algebra(combine), algebra(moveFactor), compute
it('tip-reeks voor de worp')  // place(worp-x), helper(val, Dt), 3× algebra op de hulpregel, plug-row(→ Dt), compute
it('elk sjabloon (ook de boot) × 5 trekkingen wordt opgelost door enkel tips te volgen')
it('het niveau van elk sjabloon klopt')                        // level(tipInput(d)) === t.level, 5 trekkingen
it('elke valkuil is echt fout')  // met gat: er is een X in F met isolatable, dezelfde dimensie als het gat, en
   // !close(evalTerms(isolate(F,X).r, truth), truth[hole], 0.01); zonder gat: holds(card F, truth) === false
it('fout, overbodig en doodlopend')
   // kist-versnelling: place newton2, plugCard fz → F_res → {k:'wrong', why: <uitleg fz→F_res>, hasPlugs: true}
   // optrekken-a: place erb → {k:'wrong', why: <uitleg erb>, hasPlugs: false}
   // boot: place ek → {k:'unneeded'}
   // boot met truth zonder F_z: place archimedes → {k:'stuck', row: <die regel>}
it('tip na willekeurig spel') // Review Focus 1: voor 8 sjablonen × 3 seeds:
   // 30 willekeurige geldige acties (place, plugCard, plugRow, moveFactor, moveTerm, combine, root, negate, swap
   // op willekeurige elementen; weigeringen overslaan), na elke actie gooit tip() niet;
   // daarna tips volgen (wrong/unneeded/stuck → 'remove' van die regel) tot het juiste antwoord, in hoogstens 60 stappen
it('tip is snel genoeg')       // satelliet-f halverwege: tip() < 100 ms
```

- [ ] **Stap 2:** `npx vitest run src/engine/tip.test.ts` → FAIL.
- [ ] **Stap 3: Schrijf `src/engine/tip.ts`.**
  - Wijkt een berekend niveau af van de tabel in Taak 4: controleer de gevonden route met de hand.
    - Is die route juiste fysica, pas dan `level` in het sjabloon aan.
    - Anders zit de fout in de waarheid of de zoekfunctie.
  - Noteer elke aanpassing in het commitbericht.
- [ ] **Stap 4:** `npm test` → PASS.
- [ ] **Stap 5: Commit:** `git commit -m "Tip: omvormen, kortste weg met waarheidsfunctie, tips"`

---

### Taak 6: Reeks, bewijs, mijlpalen en de SDK-koppeling

**Bestanden:**
- Maak: `src/game/series.ts`, `src/game/session.ts`, `src/sw.ts`
- Test: `src/game/series.test.ts`, `src/game/session.test.ts`, `src/sw.test.ts`

**Interfaces:**
- **Gebruikt:** `Template`, `TEMPLATES`, `Theme`, `plainSymbol`, `fmt`, `SYMBOLS`.
- **Levert:**
```ts
// series.ts
export interface QueueItem { id: string; again: boolean }
export function planSeries(themes: Theme[], count: number, stored: string[], rnd: () => number): QueueItem[];
export function requeue(queue: QueueItem[], pos: number, id: string): QueueItem[];
// session.ts
export const MILESTONES: Record<'eerste-oplossing' | 'ketting-drie' | 'alle-themas' | 'lange-ketting', string>; // labels uit het ontwerp
export type MilestoneId = keyof typeof MILESTONES;
export interface ProblemRecord { id: string; theme: Theme; level: number; hints: number; wrong: boolean; startedAt: number }
export interface AnswerInput { item: string; skills: string[]; correct: boolean; hints: number; response: string; expected: string; ms: number; errorType?: 'verkeerde-formule' }
export interface Progress { themes: Theme[]; correctThemes: Theme[]; reached: MilestoneId[] }
export function outcome(rec: ProblemRecord, value: number, truth: number, asked: string, now: number, p: Progress):
  { correct: boolean; answer: AnswerInput; milestones: MilestoneId[] };
export function updateAgain(again: string[], id: string, correct: boolean): string[];
// sw.ts
export interface Saved { guideDone: boolean; again: string[] }
export interface Sw {
  mode: 'learner' | 'classroom' | 'preview' | 'assign' | 'guest' | 'standalone';
  themes: Theme[]; count: number;
  params: { t?: string; seed?: number; gids?: boolean }; // enkel ingevuld in standalone en preview
  ready(): void; progress(done: number, total: number): void;
  answer(a: AnswerInput): void; milestone(id: MilestoneId): void;
  complete(score: number, max: number): Promise<void>;  // wacht eerst op alle lopende sends
  load(): Promise<Saved>; save(s: Saved): void;
}
export function connect(win?: Window & { Schoolwijs?: unknown }): Promise<Sw>;
```

**`planSeries`:**
- De pool: `TEMPLATES` met thema ∈ themes. maxLevel = de hoogste level in de pool.
- **Plaats i:**
  - thema = themes[i % themes.length];
  - doel = 1 + floor(i·maxLevel/count);
  - kies in dat thema, eerst uit de nog ongebruikte sjablonen (zijn ze op, dan alle), het sjabloon met de kleinste |level − doel|;
  - bij gelijkheid de lagere level, daarna `rnd`;
  - nooit hetzelfde id als de vorige plaats, als er een alternatief is.
- **Bewaarde sjablonen:** hoogstens floor(count/3), in volgorde, met een thema ∈ themes. Elk vervangt de plaats i ≥ 1 met hetzelfde thema en het dichtste level, die nog niet vervangen is. Die plaats krijgt `again: true`.

**`requeue`:**
- j = min(pos + 4, lengte − 1). Is j ≤ pos, dan verandert er niets.
- Anders: zoek van j terug tot pos + 1 de eerste plaats met `again: false`, en vervang ze door `{id, again: true}`.

**`outcome`:**
- `correct` = hints === 0 && !wrong.
- `answer`:
  - `item` = id, `skills` = [theme], `ms` = now − startedAt;
  - `response` = `${plainSymbol(asked)} = ${fmt(value)} ${unit}`;
  - `expected` = `${fmt(truth)} ${unit}`;
  - `errorType` enkel als `wrong`.
- **Nieuwe mijlpalen** (niet in `reached`):
  - `eerste-oplossing` altijd;
  - bij correct en level ≥ 3: `ketting-drie`;
  - bij correct en level 4: `lange-ketting`;
  - bij correct, als elk thema in `themes` in `correctThemes` ∪ {theme} zit: `alle-themas`.

**`connect`:**
- **Zonder `win.Schoolwijs`:** modus `standalone`, standaardwaarden en opslag in het geheugen.
- **Met `win.Schoolwijs`:** `await Schoolwijs.connect()`.
- **Instellingen:**
  - `themes` wordt gefilterd op gekende thema's; leeg → alle;
  - `count` wordt een geheel getal geknipt op 4–12, standaard 6.
- **Bewaren:** sleutel `formulejacht.v1`.
  - `load` geeft `{guideDone: false, again: []}` bij null, ongeldige data of een fout.
- **Fouten:** elke SDK-belofte gaat door een `send` die fouten opvangt met `console.warn`, zoals in het voorbeeld van llms.txt.
- **Testparameters:** `?t=`, `?seed=` en `?gids=0`, enkel in de modus standalone of preview.

- [ ] **Stap 1: Schrijf de falende tests**

```ts
// series.test.ts
it('6 vraagstukken over alle thema\'s: eerst level 1, elk thema in de eerste 5, nooit twee gelijke na elkaar')
it('12 uit één thema hergebruikt sjablonen, maar nooit twee keer na elkaar')
it('bewaarde sjablonen komen op een plaats ≥ 1 met hetzelfde thema, als again')
it('requeue') // pos 0, lengte 6 → index 4; pos 4 → index 5; pos 5 → ongewijzigd; slaat again-plaatsen over
// session.test.ts
it('outcome: correct zonder tip of fout; errorType enkel bij fout; response en expected in Belgische notatie')
it('mijlpalen') // eerste keer → eerste-oplossing; level-3 correct → ketting-drie; level 4 → ook lange-ketting;
                // alle-themas pas als elk gekozen thema correct is; nooit een mijlpaal die al in reached zit
it('updateAgain') // fout → toegevoegd (uniek); later correct → verwijderd
// sw.test.ts (een nep-win)
it('zonder Schoolwijs: standalone, standaardwaarden, opslag in het geheugen')
it('met Schoolwijs: instellingen gefilterd en geknipt; answer en milestone gaan door; complete wacht op lopende sends')
it('sw vangt fouten op') // Review Focus 5: storage.get en evidence.answer weigeren → load geeft de standaard, geen onopgevangen rejection
it('testparameters enkel in standalone en preview')
```

- [ ] **Stap 2:** `npx vitest run src/game src/sw.test.ts` → FAIL.
- [ ] **Stap 3: Schrijf de drie modules.**
- [ ] **Stap 4:** `npm test` → PASS.
- [ ] **Stap 5: Commit:** `git commit -m "Reeks, bewijs, mijlpalen en SDK-koppeling met terugval"`

---

### Taak 7: De UI — schermindeling, weergave, slepen, tikken, Reken uit

De mockup-UI gaat over naar de nieuwe rekenkern, met sommen, groepen, mintekens en ∛.
`src/main.ts` start hier één vraagstuk via `?t=<id>` (standaard `boot`) en `?seed=<n>`. De echte flow volgt in Taak 10.

**Bestanden:**
- **Maak:**
  - `index.html`, gebaseerd op `mockup/index.html`, met een `#tip`-knop in de voet (verborgen tot Taak 9)
  - `vite.config.ts`
  - `src/main.ts`, `src/texts.ts`
  - `src/ui/render.ts`, `src/ui/drag.ts`, `src/ui/sheet.ts`, `src/ui/app.ts`, `src/ui/style.css`
  - `e2e/helpers.ts`, `e2e/sheet.spec.ts`
- **Wijzig:**
  - `package.json`: scripts `"dev": "vite --host"` en `"build": "vite build"`
  - `playwright.config.ts`: webServer `npx vite --port 5200 --strictPort`, baseURL `http://localhost:5200`
- **Verwijder:** `e2e/mockup.spec.ts`. Haal de hulpjes `mouseDrag`, `touchDrag` en `center` eerst naar `e2e/helpers.ts`.

**Interfaces — levert** (Taak 9 en 10 bouwen hierop):
```ts
// src/ui/render.ts
export function renderEq(eq: Eq, mode: 'card' | 'sheet', ctx?: { givens: Values; asked: string }): HTMLElement;
export function symbolNode(atom: string): HTMLElement;
// src/ui/sheet.ts
export type Verdict = 'ok' | 'wrong' | 'other' | 'none'; // juist gevraagde, fout gevraagde, ander resultaat, niets
export interface SheetHooks { onChange(): void; onComputed(r: ComputeResult, verdict: Verdict): void }
export class SheetView {
  constructor(root: HTMLElement, list: HTMLElement, problem: Drawn, hooks: SheetHooks);
  get sheet(): Sheet;
  apply(a: Action): void; undo(): void; clear(): void; compute(): void;
  destroy(): void;              // haalt listeners weg; app.ts maakt per vraagstuk een nieuwe
}
// src/ui/app.ts
export function showProblem(d: Drawn, hooks: SheetHooks): SheetView; // vult #problem, #list en #sheet
```

**`vite.config.ts`:**
```ts
export default defineConfig({ base: './', plugins: [viteSingleFile(), sdkTags()], build: { outDir: 'dist', emptyOutDir: true }, server: { port: 5200 } });
// sdkTags: transformIndexHtml { order: 'post' } zet direct na <head>:
// <script src="/_sdk/v1.js"></script><link rel="stylesheet" href="/_sdk/v1/theme.css">
```

**DOM-afspraken** (de e2e-tests en de Tip steunen hierop):
- **Formulelijst:**
  - `.card[data-formula=<id>]` in `#list`, gegroepeerd onder koppen (THEMES-labels, plus "Drijven").
  - Kaartjes tekent `renderEq(eq, 'card')`.
- **Regel:** `.eq-row[data-eq]` bevat:
  - `.grip[data-eq]`;
  - `.eq` met daarin `.side[data-eq][data-side][data-terms=<n>]`, `button.eqsign[data-eq]` en de tweede `.side`.
- **Term:** `.term[data-tid][data-sign="+"|"-"]`. Het teken staat in `.sign`.
  - In een kant met één negatieve term is `.sign` een `.neg-handle[data-eq][data-side]`.
- **Factor:**
  - Een atoom is `.fw[data-fid][data-atom][data-exp]`. Daarbinnen staat `.f.tile.given`, `.f.tile.hole[data-sym]` (het gevraagde krijgt `.asked`) of `.f.plain`.
  - Een groep is `.fw.grp[data-fid]`, met haakjes en een exponent.
  - Factoren in een groep krijgen `data-nested`. Ze zijn niet sleepbaar, maar gaten erin zijn wel doelen.
- **Machten per term:**
  - noemer 1: breuk;
  - noemer 2: `.sqrt`;
  - noemer 3: `.cbrt` met teken ∛;
  - noemer 4, 6 of 12: `sup` met `p/q`.
  - `.exp-handle[data-eq][data-side]` staat op de macht (of het wortelteken) als `canRoot` waar is.
- **Overige:** `#sheet`, `#sheet-scroll`, `.new-eq`, `#undo`, `#clear`, `#compute`, `#tip`, `#next`, `#feedback`, `#toast`, `#live`, `.row-result.ok|.wrong`.

**Slepen** (`drag.ts` is de mockup-versie, met `DragSpec.kind` uitgebreid met `'term' | 'neg'`):

| Bron | Doel → actie |
|---|---|
| kaartje | gat → `plugCard`; lege plek op het blad of `.new-eq` → `place` |
| greep | gat in een andere regel → `plugRow`; buiten het blad → `remove` |
| factor (kant met één term) | overkant → `moveFactor`; gelijk bovenste atoom → `combine` (bij `null` en boven de overkant: `moveFactor`) |
| factor in een kant met meer termen | sleept de hele term: overkant → `moveTerm` |
| `.exp-handle` | overkant → `root` |
| `.neg-handle` | overkant → `negate` |

- Een tik op `=` → `swap`.
- **De overkant:** elke x voorbij het midden van het =-teken, binnen het blad (zoals de mockup).
- **Labels:** `body[data-drop]` zet de labels uit het ontwerp ("Labels op het spookbeeld"). Het label voor een macht hangt af van k (2, 3, ½, ander).
- **Tikken:** eerst een bron kiezen, dan een doel, zoals in de mockup. De doelen voor factor, term, exp en neg zijn de `.side` aan de overkant en gelijke atomen.

**Na elke actie:**
- `apply` → FLIP en ploep. Een weigering geeft een toast met de tekst uit het ontwerp en het terugvliegen.
- De historie werkt voor Stap terug.
- Uitkomsten van Reken uit verdwijnen.

**Vraagstukpaneel:**
- Titel, "Vraagstuk n van N" (ingevuld vanaf Taak 10), de tekst, gegeven-chips en een gouden "Gevraagd"-chip.
- Onder 800px is de tekst ingeklapt tot 2 regels; een tik klapt hem open.
- Een te brede regel krimpt eerst tot 0,8× (`fitRows` uit de mockup).

**Reken uit** gebruikt `compute`:
- **Het gevraagde klopt** (`close` 1%): `.row-result.ok` en `Juist: {askedLabel} = {fmt} {eenheid}`.
- **Het gevraagde klopt niet:** `.row-result.wrong` en de fouttekst. De uitleg is de valkuil van die regel (zelfde zoektocht als `tip` stap 1), anders `Past elke formule bij deze situatie?`.
- **Een ander resultaat:** `Uitgerekend. Gevraagd is {X}.`
- **Geen resultaat:** de `why`-tekst.

**`src/texts.ts`:**
- Alle vaste teksten uit "Teksten (exact)": weigeringen, labels, Reken uit, Juist en Fout.
- Daarnaast de `aria-live`-meldingen:
  - `{naam} staat op het blad.`
  - `{naam} ingeplugd voor {Y}.`
  - `{X} naar de andere kant gebracht.`
  - `Term met {X} naar de andere kant gebracht.`
  - `{X} weggedeeld.` / `{X} samengenomen.`
  - `Macht naar de andere kant gebracht.`
  - `Beide kanten maal −1.`
  - `Links en rechts gewisseld.`
  - `Formule gewist.`
  - `Stap teruggezet.`

- [ ] **Stap 1: Schrijf de falende e2e-tests** (`e2e/sheet.spec.ts`)

```ts
// 1366×550, muis
test('de boot', …)            // /?t=boot: archimedes naar het blad; fz op hole F_A; g op g; ρ naar de overkant; #compute
                             // → feedback bevat 'Juist: ondergedompeld volume = 0,100 m³'
test('sommen: optrekken-a', …) // /?t=optrekken-a&seed=1: evrb-v naar het blad; de term met v0 (fac v0 rechts) naar side l
                             // → side l heeft data-terms 2; Δt naar side l → .grp zichtbaar; #compute → .row-result.ok
test('weigeringen', …)        // /?t=bal-val: ek op het blad, ep op hole m → #toast bevat 'is in J'; daarna
                             // /?t=kist-versnelling: resultante, newton2 op F_res, wrijving op F_w, fz op F_N, m links op m rechts
                             // → #toast bevat 'staat niet in elke term'
// 1024×610, touch via CDP
test('touch: kaartje naar het blad en in een gat', …) // /?t=boot, touchDrag zoals in de mockup
// 390×670, tikken
test('gsm: satelliet-T met tikken', …) // klassiek pad: fc, gravitatiewet op F_c, baansnelheid op v, m/m, r samennemen,
                             // overbrengen, macht → #compute → .row-result.ok en de feedback bevat '× 10'
test('autopan', …)            // Review Focus 4: 390×670 /?t=satelliet-T: fc en gravitatiewet ingeplugd; baansnelheid met touch
                             // naar de rechterrand, 600 ms wachten (scrollLeft van #sheet-scroll stijgt), dan naar hole v → ingeplugd
// schermmaten
for (const [w, h] of [[1920,870],[1366,550],[1024,610],[768,870],[390,670]])
  test(`past in ${w}×${h}`, …) // /?t=satelliet-T met de lange regel: geen paginascroll (scrollHeight ≤ innerHeight,
                             // scrollWidth ≤ innerWidth); #problem, #sheet, #compute en #feedback volledig in beeld
test('digibord', …)           // 1920×870: getComputedStyle(html).fontSize === '24px'
```

- [ ] **Stap 2: `npm run test:e2e -- e2e/sheet.spec.ts`.** Verwacht: FAIL (er is nog geen app).
- [ ] **Stap 3: Bouw de UI.**
  - Zet `mockup/src/{drag,render,main}.ts` en `style.css` over naar de modules hierboven.
  - `src/ui/sheet.ts` houdt de toestand en de historie bij, rendert, doet FLIP en vertaalt gebaren naar `Action`s.
  - `src/ui/app.ts` doet de schermindeling, het vraagstukpaneel, de formulelijst en de voet.
- [ ] **Stap 4: Voer de tests uit.**
  - `npm run test:e2e && npm test && npm run build`. Verwacht: PASS.
  - `grep -c '/_sdk/v1.js' dist/index.html` geeft `1`.
- [ ] **Stap 5: Commit:** `git commit -m "UI: blad met sommen, slepen, tikken en Reken uit op de nieuwe rekenkern"`

---

### Taak 8: Toetsenbord, toegankelijkheid, minder animatie

**Bestanden:**
- Wijzig: `src/ui/sheet.ts`, `src/ui/app.ts`, `src/ui/style.css`
- Test: `e2e/keyboard.spec.ts`

**Gedrag:**
- **Focusbaar** (`tabindex=0`, `role=button`, `aria-label`): kaartjes, grepen, bovenste factoren, termen, `.exp-handle`, `.neg-handle`, `=`, gaten en `.side`.
- **Enter of spatie** = tikken: eerst een bron kiezen, dan een doel.
- **Esc** annuleert de keuze.
- **Delete** wist een gekozen regel.
- **Ctrl/Cmd+Z** doet Stap terug.
- **Enter** zonder keuze en met de focus niet op een knop doet Reken uit.
- **Focus:** een gekozen bron krijgt `.selected`, geldige doelen `.valid`. De focus schuift het doel in beeld (`scrollIntoView({block:'nearest', inline:'nearest'})`).
- **`#live`** meldt elke stap met de teksten uit Taak 7.
- **Touch-doelen:** bij `@media (pointer: coarse)` zijn tegels, grepen en knoppen minstens `2.75rem` (44px) hoog. Handles krijgen een onzichtbare grotere raakzone (`::after` met `inset: -0.6rem`), zodat ze klein blijven in beeld.
- **Minder animatie:** `motionOK()` is onwaar volgens de Global Constraints. Ghost, FLIP en ploep duren dan 0 ms.

- [ ] **Stap 1: Schrijf de falende e2e-tests**

```ts
// tabTo(page, locator): druk Tab (hoogstens 300 keer) tot locator focus heeft
test('de boot enkel met het toetsenbord', …) // tabTo archimedes + Enter, tabTo .new-eq + Enter; tabTo fz + Enter,
                                            // tabTo hole F_A + Enter; g op g; ρ + Enter, tabTo side l + Enter;
                                            // tabTo #compute + Enter → 'Juist:'; #live bevat 'ingeplugd voor'
test('Esc, Delete en Ctrl+Z', …)            // kies een kaartje, Esc → niets gekozen; kies een greep, Delete → regel weg;
                                            // Control+Z → regel terug
test('minder animatie', …)                  // emulateMedia({reducedMotion:'reduce'}); na een sleep is
                                            // document.getAnimations().length 0 en #drag-layer leeg na 50 ms
test('touch-doelen ≥ 44px', …)              // 1024×610 met hasTouch: elke .tile, .grip en knop is ≥ 44 px hoog; een tik
                                            // 18 px boven het midden van een .exp-handle kiest die handle (elementFromPoint)
```

- [ ] **Stap 2:** `npm run test:e2e -- e2e/keyboard.spec.ts` → FAIL.
- [ ] **Stap 3: Bouw het gedrag hierboven.**
- [ ] **Stap 4:** `npm run test:e2e` → PASS.
- [ ] **Stap 5: Commit:** `git commit -m "Toetsenbord, aria-live en minder animatie"`

---

### Taak 9: De Tip in de UI

**Bestanden:**
- Wijzig: `src/ui/sheet.ts`, `src/ui/app.ts`, `src/texts.ts`, `src/ui/style.css`, `index.html` (`#tip` zichtbaar)
- Test: `e2e/tip.spec.ts`

**Interfaces — levert:**
```ts
// texts.ts
export function tipText(t: Tip, eq: (row: string) => Eq | undefined): string; // teksten uit de tabel "Tips" in het ontwerp
// sheet.ts (SheetView)
showTip(t: Tip): void;    // zet .tip-hl en data-tip="src" / data-tip="dst"; wist ze bij de volgende wijziging
```

**Wat oplicht per tip:**

| Tip | src | dst |
|---|---|---|
| `place` / `helper` | kaartje | `.new-eq` |
| `plug-card` | kaartje | gat |
| `plug-row` | greep | gat |
| `algebra` moveFactor/moveTerm | factor/term | `.side` aan de overkant |
| `algebra` combine | a | b |
| `algebra` root/negate | handle | `.side` aan de overkant |
| `compute` | `#compute` | (geen) |
| `wrong` met plugs | `#undo` | (geen); de regel krijgt `.tip-hl` |
| `wrong` zonder plugs / `unneeded` | greep | (geen) |
| `stuck` | `#undo` | (geen) |

**Teksten** uit het ontwerp, met de naam van de formule en symbolen via `plainSymbol`.
- **Algebra:** het woord {X} hangt af van de actie:
  - moveFactor: het atoom, of "de haakjes" bij een groep;
  - moveTerm: het eerste atoom van de term;
  - combine: het atoom; "wegdelen" over het =, "samennemen" in dezelfde term;
  - root: het atoom van de kant.

**Gebeurtenis:** `#tip` roept `onHint()` op (Taak 10 telt die).

- [ ] **Stap 1: Schrijf de falende e2e-tests**

```ts
// e2e/helpers.ts: followTips(page, {click = true}) — herhaal hoogstens 40 keer: (klik #tip als click);
//   src = [data-tip=src], dst = [data-tip=dst]; zonder dst → klik src (stopt na #compute); anders mouseDrag(src, dst)
test('de worp met enkel tips', …)          // 1366×550 /?t=worp&seed=2 → 'Juist:'
test('geostationair: ∛ en Reken uit', …)   // Review Focus 2: /?t=geostationair → net voor #compute is .cbrt zichtbaar; 'Juist:'
test('valkuil: uitleg en Stap terug', …)   // /?t=kist-versnelling: newton2 op het blad, fz op F_res, m op m, dan #compute
                                          // → .row-result.wrong en de feedback bevat 'loodrecht op de beweging' en 'Tip helpt je verder';
                                          // #tip → #undo[data-tip=src]; daarna de rest met followTips → 'Juist:'
```

- [ ] **Stap 2:** `npm run test:e2e -- e2e/tip.spec.ts` → FAIL.
- [ ] **Stap 3: Bouw `tipText`, `showTip` en de knop.**
- [ ] **Stap 4:** `npm run test:e2e && npm test` → PASS.
- [ ] **Stap 5: Commit:** `git commit -m "Tip in de UI: oplichten en uitleg"`

---

### Taak 10: Reeks, Schoolwijs-bewijs en het uitgewerkte voorbeeld

**Bestanden:**
- Wijzig: `src/main.ts` (herschreven), `src/ui/app.ts`, `index.html` (`section#end`), `src/ui/style.css`
- Test: `e2e/flow.spec.ts`, `e2e/mock-sdk.ts` (`installMockSdk(page, {mode, settings, saved, fail?})` via `addInitScript`; die zet `window.Schoolwijs` en houdt elke oproep bij in `window.__sw.calls`)

**De flow (`src/main.ts`):**
1. **Opstart:**
   - `sw = await connect()`, `saved = await sw.load()`.
   - De wachtrij: `params.t` → `[{id: t, again: false}]`, anders `planSeries(sw.themes, sw.count, saved.again, rnd)`. Met `params.seed` is `rnd` = `mulberry32(seed)`.
   - Na de eerste weergave: `sw.ready()`.
2. **Het uitgewerkte voorbeeld** komt eerst als:
   - `!params.t`, `!saved.guideDone`, `sw.mode !== 'classroom'` en `params.gids !== false`.
   - Het toont de pill "Voorbeeld".
   - Na elke wijziging toont het vanzelf de tip, zonder hints te tellen.
   - Is het opgelost: `saved.guideDone = true`, `sw.save(saved)`. Er gaat geen bewijs uit. "Volgende" start de reeks.
3. **Per vraagstuk:**
   - Een `ProblemRecord` met `startedAt`. `#tip` telt `hints++`. Een fout antwoord zet `wrong = true` (dat blijft, ook na Stap terug).
   - **Bij het eerste juiste antwoord van dit vraagstuk:**
     - `outcome` → `sw.answer` één keer (een vlag `answered` bewaakt dat), mijlpalen via `sw.milestone`, en `sw.progress(done, total)`;
     - `saved.again = updateAgain(...)`, `sw.save`;
     - is het niet correct: `requeue`.
   - **"Volgende":** de tekst is "Volgende vraagstuk →", of "Bekijk je resultaat" bij het laatste.
4. **Einde:**
   - Het blad verdwijnt. `#end` toont `Klaar! {x} van de {N} zonder hulp.`
   - Daarna één keer `await sw.complete(x, N)`; een vlag bewaakt dat.
   - Er komt geen herstartknop.

- [ ] **Stap 1: Schrijf de falende e2e-tests**

```ts
test('standalone: het voorbeeld met automatische tips, dan de reeks', …) // / → pill 'Voorbeeld' en
   // 'Zet Archimedeskracht op het blad.' zonder klik; followTips({click:false}) → 'Juist:'; #next → 'Vraagstuk 1 van 6'
test('reeks met de SDK', …) // installMockSdk mode 'preview', settings {themes:['beweging'],count:4}, saved {guideDone:true,again:[]}:
   // 4× followTips + #next → #end bevat 'Klaar! 0 van de 4 zonder hulp.'; calls: answer ×4 (skills ['beweging'],
   // correct false, hints ≥ 1), complete ×1 {score:0,max:4}, laatste progress [4,4], milestone 'eerste-oplossing' ×1,
   // storage.set met again niet leeg
test('dubbelklik', …)       // Review Focus 3: preview /?t=fietser&seed=1: erb naar het blad, #compute twee keer snel
   // → answer ×1 {item:'fietser', correct:true, hints:0}; #next twee keer snel → complete ×1 {score:1,max:1}
test('falende SDK', …)      // Review Focus 5: mode 'learner', storage.get en evidence.answer weigeren → het voorbeeld
   // verschijnt; followTips lost het op; geen pageerror
test('classroom: geen voorbeeld', …) // mode 'classroom', lege opslag → meteen vraagstuk 1
```

- [ ] **Stap 2:** `npm run test:e2e -- e2e/flow.spec.ts` → FAIL.
- [ ] **Stap 3: Bouw de flow.**
- [ ] **Stap 4:** `npm run test:e2e && npm test` → PASS.
- [ ] **Stap 5: Commit:** `git commit -m "Reeks, bewijs, mijlpalen en het uitgewerkte voorbeeld"`

---

### Taak 11: Inpakken, opruimen, controlelijst

**Bestanden:**
- **Maak:**
  - `public/schoolwijs.json`, `public/cover.svg`
  - `.github/workflows/schoolwijs.yml`
  - `scripts/check-dist.mjs`, `src/manifest.test.ts`
- **Verwijder:**
  - `mockup/`, `vite.mockup.config.ts`
  - de scripts `mockup` en `mockup:build`
  - `dist-mockup` uit `.gitignore`
  - `mockup/**` uit `vitest.config.ts` en `tsconfig.json`
- **Wijzig:** `package.json`, met het script `"check": "vite build && node scripts/check-dist.mjs"`

**`public/schoolwijs.json`:**
```json
{
  "schemaVersion": 1,
  "id": "formulejacht-mechanica",
  "title": "Formulejacht: mechanica",
  "summary": "Los fysicavraagstukken op door formules in elkaar te pluggen en zelf om te vormen.",
  "cover": "cover.svg",
  "languages": ["nl"],
  "grades": ["s5", "s6"],
  "subjects": ["fysica"],
  "duration": "15-25 min",
  "modes": ["learner", "classroom"],
  "uses": ["storage"],
  "skills": {
    "beweging": { "label": "Beweging: EVRB en horizontale worp (11.01.07)", "goals": [] },
    "krachten": { "label": "Krachten: wetten van Newton (11.01.06)", "goals": [] },
    "cirkelbeweging": { "label": "Eenparige cirkelbeweging (11.01.08)", "goals": [] },
    "gravitatie": { "label": "Gravitatie (11.01.13)", "goals": [] },
    "energie": { "label": "Arbeid en energie (11.01.03)", "goals": [] }
  },
  "errorTypes": { "verkeerde-formule": "Formule die niet bij de situatie past" },
  "milestones": {
    "eerste-oplossing": "Eerste vraagstuk opgelost",
    "ketting-drie": "Drie formules aan elkaar zonder hulp",
    "alle-themas": "Elk gekozen thema zonder hulp",
    "lange-ketting": "Vier formules aan elkaar zonder hulp"
  },
  "settings": {
    "themes": { "type": "multi", "label": "Welke thema's?", "minItems": 1,
      "options": [
        { "value": "beweging", "label": "Beweging" }, { "value": "krachten", "label": "Krachten" },
        { "value": "cirkelbeweging", "label": "Cirkelbeweging" }, { "value": "gravitatie", "label": "Gravitatie" },
        { "value": "energie", "label": "Energie" }],
      "default": ["beweging", "krachten", "cirkelbeweging", "gravitatie", "energie"] },
    "count": { "type": "integer", "label": "Aantal vraagstukken", "min": 4, "max": 12, "default": 6 }
  }
}
```

**`cover.svg`:**
- 960×540, vrolijk en zonder tekst. Het belangrijkste staat in het midden.
- Gebruik geen lettertypes en geen andere bestanden.
- Motief: een tegel die in een gestippeld gat valt, met een planeet en een satelliet in een baan erachter.

**Workflow:**
- Bij elke push: checkout v7, setup-node met `node-version: 22`, `npm ci`, `npm run check`.
- Daarna upload-artifact v7 met `name: formulejacht-mechanica` en `path: dist`.

**`check-dist.mjs`:** faalt met een melding tenzij:
- `dist` precies `index.html`, `schoolwijs.json` en `cover.svg` bevat;
- `index.html` `src="/_sdk/v1.js"` en `href="/_sdk/v1/theme.css"` bevat;
- `index.html` geen `http://` of `https://` bevat, buiten `http://www.w3.org/`-namespaces;
- `index.html` geen `eval(`, `new Function`, `alert(`, `confirm(`, `prompt(`, `localStorage`, `indexedDB` of `document.cookie` bevat.

- [ ] **Stap 1: Schrijf de falende test** (`src/manifest.test.ts`)
  - De skills zijn precies de ids uit THEMES.
  - De milestones zijn precies de sleutels van MILESTONES.
  - `errorTypes` bevat `verkeerde-formule`.
  - De opties van `settings.themes` zijn de THEMES; `count` is 4/12/6.
  - `id` past op `/^[a-z0-9-]{2,40}$/`.
  - Elke `goals` is leeg.
- [ ] **Stap 2:** `npx vitest run src/manifest.test.ts` → FAIL.
- [ ] **Stap 3: Maak de bestanden, en verwijder de mockup.**
- [ ] **Stap 4: Volledige verificatie.**
  - Voer uit: `npm test && npm run test:e2e && npm run check`. Verwacht: alles PASS, en `check-dist: ok`.
  - Open `dist/index.html` via `file://` in Playwright: de app start in standalone (het voorbeeld is zichtbaar).
- [ ] **Stap 5: Overloop de controlelijst van llms.txt** punt per punt. Noteer in het eindverslag wat niet getest kon worden: een echte iPad, een echte Chromebook, en het opladen in Schoolwijs.
- [ ] **Stap 6: Commit en proefversie.**
  - Commit: `git commit -m "Inpakken: manifest, cover, workflow, controle van de build; mockup weg"`
  - Publiceer `dist/index.html` als privé Paradev-pagina, zodat de gebruiker kan proberen op een iPad: `paradev pages publish dist/index.html --title "Formulejacht" --label "Fase B"`.
