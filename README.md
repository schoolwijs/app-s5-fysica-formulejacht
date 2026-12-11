# Formulejacht: fysica

Een app voor [Schoolwijs](https://www.schoolwijs.be), voor fysica in het 5de en 6de jaar secundair. De leerling lost een vraagstuk op door formules op een blad te zetten, ze in elkaar te pluggen en ze om te vormen tot de gevraagde grootheid. "Reken uit" rekent de grootheid uit, of zegt wat er nog ontbreekt.

Er zijn negen onderwerpen: kracht en beweging, gravitatie, energie, warmte en gassen, Coulomb, elektrische kringen, elektromagnetisme, trillingen en golven, en kernfysica. Bij een opdracht kiest de leerkracht de onderwerpen en het aantal vraagstukken (4 tot 12). Zonder opdracht kiest de leerling. De eerste keer lost de leerling een uitgewerkt voorbeeld op. Lost de leerling een vraagstuk op met een tip of na een fout, dan komt het later in de reeks terug, als er nog plaats is.

De vaardigheden verwijzen naar de specifieke eindtermen uitgebreide fysica van de 3de graad, van 11.01.03 tot 11.01.17. De codes staan in `public/schoolwijs.json`.

## Vraagstukken

De vraagstukken staan in [`src/content/problems.ts`](src/content/problems.ts), per vaardigheid. Het niveau is het aantal formules in de kortste oplossing: op niveau 1 volstaat één formule, op niveau 4 zijn het er vier. De tests rekenen dat na. Elke vaardigheid heeft op elk niveau minstens twee vraagstukken, zodat "Ander vraagstuk" in Verkennen altijd een andere vraag geeft.

<!-- vraagstukken: begin -->
| Onderwerp | Vaardigheid | Niveau 1 | Niveau 2 | Niveau 3 | Niveau 4 | Samen |
| --- | --- | --: | --: | --: | --: | --: |
| Kracht en beweging | Beweging | 5 | 3 | 2 | 2 | 12 |
| Kracht en beweging | Krachten | 2 | 4 | 2 | 2 | 10 |
| Kracht en beweging | Cirkelbeweging | 3 | 2 | 2 | 2 | 9 |
| Kracht en beweging | Statica | 4 | 3 | 2 | 2 | 11 |
| Gravitatie | Gravitatie | 4 | 2 | 2 | 2 | 10 |
| Energie | Energie | 4 | 8 | 2 | 2 | 16 |
| Warmte en gassen | Gassen | 3 | 3 | 2 | 2 | 10 |
| Warmte en gassen | Warmte | 4 | 2 | 2 | 2 | 10 |
| Coulomb | Coulomb | 6 | 3 | 3 | 2 | 14 |
| Elektrische kringen | Elektrische kringen | 2 | 4 | 2 | 2 | 10 |
| Elektromagnetisme | Elektromagnetisme | 6 | 2 | 2 | 2 | 12 |
| Trillingen en golven | Trillingen | 3 | 3 | 2 | 2 | 10 |
| Trillingen en golven | Golven | 6 | 3 | 2 | 2 | 13 |
| Kernfysica | Radioactiviteit | 3 | 4 | 2 | 2 | 11 |
| **Samen** | | 55 | 46 | 29 | 28 | **158** |
<!-- vraagstukken: einde -->

Een vraagstuk bekijken in de app: kies Verkennen, of open `http://localhost:5200/?t=<id>` met de `id` uit `problems.ts`.

## Zelf aan de app werken

```sh
npm ci
npm run dev        # de app op http://localhost:5200
npm test           # de unit tests (Vitest)
npm run test:e2e   # de schermen in Chromium (Playwright)
npm run build      # dist/ met index.html, schoolwijs.json en cover.svg
```

`npm run build` controleert de build ook met `scripts/check-dist.mjs`.

Zonder Schoolwijs werkt de app ook. Dan helpen deze parameters bij het testen: `?t=<sjabloon>` toont één vraagstuk, `?seed=<getal>` maakt de getallen vast en `?gids=0` slaat het voorbeeld over.

## Van GitHub naar Schoolwijs

De workflow `.github/workflows/schoolwijs.yml` roept de gedeelde workflow van Schoolwijs op. Bij elke push bouwt die de app en controleert hij ze met `check.mjs` van Schoolwijs. Bij een push naar `main` maakt hij een release `v<nummer>` met `formulejacht-fysica.zip`.

Staat deze repository bij Beheer, "Vertrouwde bronnen", dan staat een nieuwe release meteen live op Schoolwijs. Iedereen kan de laatste zip downloaden: <https://github.com/schoolwijs/app-s5-fysica-formulejacht/releases/latest/download/formulejacht-fysica.zip>.

## Ontwerp

Het ontwerp staat in [`docs/superpowers/specs/2026-12-05-formulejacht-design.md`](docs/superpowers/specs/2026-12-05-formulejacht-design.md), het plan in [`docs/superpowers/plans/2026-12-05-formulejacht-fase-b.md`](docs/superpowers/plans/2026-12-05-formulejacht-fase-b.md).

## Licentie

Je mag de app delen en aanpassen, als je de maker vermeldt en er geen geld mee verdient: [CC BY-NC 4.0](LICENSE).
