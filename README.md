# Formulejacht: fysica

Een app voor [Schoolwijs](https://www.schoolwijs.be), voor fysica in het 5de en 6de jaar secundair. De leerling lost een vraagstuk op door formules op een blad te zetten, ze in elkaar te pluggen en ze om te vormen tot de gevraagde grootheid. "Reken uit" rekent de grootheid uit, of zegt wat er nog ontbreekt.

Er zijn zes onderwerpen: kracht en beweging, gravitatie, energie, Coulomb, elektromagnetisme en golven. Bij een opdracht kiest de leerkracht de onderwerpen en het aantal vraagstukken (4 tot 12). Zonder opdracht kiest de leerling. De eerste keer lost de leerling een uitgewerkt voorbeeld op. Lost de leerling een vraagstuk op met een tip of na een fout, dan komt het later in de reeks terug, als er nog plaats is.

De vaardigheden verwijzen naar de specifieke eindtermen uitgebreide fysica van de 3de graad, van 11.01.03 tot 11.01.17. De codes staan in `public/schoolwijs.json`.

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
