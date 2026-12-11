# Formulejacht: fysica

Een Schoolwijs-app: leerlingen van de 3de graad lossen fysicavraagstukken op door formules op een blad te slepen,
in elkaar te pluggen en om te vormen. Het contract met Schoolwijs staat op https://www.schoolwijs.be/llms.txt.
Het ontwerp staat in `docs/superpowers/specs/`.

## Werken

- `npm test` (unit), `npm run build` (build en controle van `dist/`), `npx playwright test` (e2e).
- Controleer de gebouwde app ook met het script van Schoolwijs, zoals llms.txt zegt. Zet `check.mjs` niet in de repo.
- Eén commit per wijziging, met een korte Nederlandse zin zoals in `git log`.

## Vraagstukken

De vraagstukken staan in `src/content/problems.ts`. Het niveau is het aantal formules in de kortste oplossing; de tests
rekenen het na. Elke vaardigheid heeft op elk niveau van 1 tot 4 minstens twee vraagstukken.

Voeg je een vraagstuk toe of verwijder je er een, werk dan de tabel in `README.md` bij, tussen
`<!-- vraagstukken: begin -->` en `<!-- vraagstukken: einde -->`. `src/content/readme.test.ts` faalt als de tabel niet
klopt en toont de juiste tabel.

## Formules

De formules staan in `src/content/formulas.ts`, hun grootheden in `src/content/symbols.ts`. Een formule mag op elk gat
met dezelfde eenheid; of die gelijkstelling klopt, beoordeelt de leerling. Een nieuwe formule heeft dus een eenheid die
klopt (de tests rekenen ze na) en grootheden met een eigen interne naam, ook als ze er hetzelfde uitzien (`k` en `kC`).

### Namen van formules

De naam staat op de kaart in de formulelijst en in de tips: "Zet Veerkracht (wet van Hooke) op het blad."

1. **Eerst de grootheid** die de formule geeft, met een hoofdletter: "Veerkracht", "Kinetische energie". De leerling
   zoekt in de lijst naar wat hij nodig heeft: het gevraagde of een gat op het blad.
2. **Een eigennaam komt tussen haakjes achteraan**, met een kleine letter: "Veerkracht (wet van Hooke)",
   "Elektrische kracht (wet van Coulomb)", "Inductiespanning (wet van Faraday)". Niet omgekeerd: niet
   "Wet van Hooke (veerkracht)".
3. **Zit de eigennaam al in de grootheid**, dan valt hij weg: "Archimedeskracht", "Lorentzkracht op een lading".
4. **Elke naam is uniek.** Geven twee formules dezelfde grootheid, zeg dan waarin ze verschillen: "Baansnelheid uit
   de omlooptijd" en "Baansnelheid uit de hoeksnelheid". Anders weet de leerling niet welke kaart een tip bedoelt.
5. **Staat er links geen grootheid alleen**, zoals bij U_p/U_s = N_p/N_s, dan is de naam het verband of de toepassing:
   "Transformator", "Hefboomwet".

`src/content/formulas.test.ts` controleert regels 2 en 4.
