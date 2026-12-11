import { expect, type Page, test } from '@playwright/test';
import { CATEGORIES, formulasFor } from '../src/content/formulas';
import { choose, followTips, noPageScroll } from './helpers';
import { callsOf, installMockSdk } from './mock-sdk';

const SHOTS = 'test-results/shots';
const tile = (page: Page, id: string) => page.locator(`#choose .cat[data-category="${id}"]`);
const start = (page: Page) => page.locator('#choose .start');
const listIds = (page: Page) => page.locator('#list .card').evaluateAll((els) => els.map((e) => (e as HTMLElement).dataset.formula));
const headings = (page: Page) => page.locator('#list .theme').allTextContents();

test.use({ viewport: { width: 1366, height: 550 } });

test('vrij oefenen: niets staat aan, Start pas na een keuze, de keuze wordt niet bewaard', async ({ page }) => {
  await installMockSdk(page, { mode: 'learner', saved: { guideDone: true, again: [] } });
  await page.goto('/');
  await expect(page.locator('#choose')).toBeVisible();
  await expect(page.locator('main.app')).toBeHidden();
  await expect(page.locator('#choose h1')).toHaveText('Formulejacht');
  await expect(page.locator('#choose')).toContainText('Wat wil je oefenen?');
  await expect(page.locator('#choose .version')).toHaveText('Versie v12');
  // Niets staat aan: de leerling moet zelf kiezen.
  for (const c of CATEGORIES) await expect(tile(page, c.id)).toHaveAttribute('aria-pressed', 'false');
  await expect(tile(page, 'kracht-beweging')).toContainText('EVRB, worp');
  await expect(start(page)).toBeDisabled();
  await expect(page.locator('#choose .choose-note')).toHaveText('Kies minstens één onderwerp.');
  // Een klik op Start doet dan niets.
  await start(page).click({ force: true });
  await expect(page.locator('#choose')).toBeVisible();
  await tile(page, 'golven').click();
  await tile(page, 'coulomb').click();
  await expect(start(page)).toBeEnabled();
  await expect(page.locator('#choose .choose-note')).toHaveText('');
  // Weer uit en aan: Start volgt.
  await tile(page, 'golven').click();
  await tile(page, 'coulomb').click();
  await expect(start(page)).toBeDisabled();
  await tile(page, 'coulomb').click();
  await tile(page, 'golven').click();
  expect(await callsOf(page, 'ready')).toHaveLength(1);
  await start(page).click();

  await expect(page.locator('#choose')).toBeHidden();
  await expect(page.locator('#count')).toHaveText('Vraagstuk 1 van 6');
  // De lijst: enkel de gekozen onderwerpen, in vaste volgorde, elke formule één keer.
  expect(await headings(page)).toEqual(['Coulomb', 'Trillingen en golven']);
  expect(await listIds(page)).toEqual(formulasFor(['coulomb', 'golven']));
  for (const [, v] of await callsOf(page, 'storage.set')) expect(v).not.toHaveProperty('categories');
  expect(await callsOf(page, 'ready')).toHaveLength(1);
});

test('ook met een oude bewaarde keuze start het scherm leeg; dan eerst het voorbeeld, met de formules van de boot', async ({ page }) => {
  await installMockSdk(page, { mode: 'learner', saved: { guideDone: false, again: [], categories: ['energie'] } });
  await page.goto('/');
  for (const c of CATEGORIES) await expect(tile(page, c.id)).toHaveAttribute('aria-pressed', 'false');
  await choose(page, 'energie');
  await expect(page.locator('.problem .pill')).toHaveText('Voorbeeld');
  expect(await headings(page)).toEqual(['Kracht en beweging']); // de Archimedeskracht hoort bij statica
  await followTips(page, { click: false });
  await page.locator('#next').click();
  await expect(page.locator('#count')).toHaveText('Vraagstuk 1 van 6');
  expect(await headings(page)).toEqual(['Energie']);
  expect(await listIds(page)).toEqual(formulasFor(['energie']));
});

test('keuzescherm met het toetsenbord', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#choose')).toBeVisible();
  // De eerste Tab gaat naar het eerste onderwerp.
  await page.keyboard.press('Tab');
  await expect(tile(page, 'kracht-beweging')).toBeFocused();
  await page.keyboard.press('Space');
  await expect(tile(page, 'kracht-beweging')).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Space');
  await expect(tile(page, 'kracht-beweging')).toHaveAttribute('aria-pressed', 'false');
  // Zonder keuze is Start toch bereikbaar, en zegt het waarom het niet gaat.
  for (let i = 0; i < CATEGORIES.length; i++) await page.keyboard.press('Tab');
  await expect(start(page)).toBeFocused();
  await expect(start(page)).toHaveAttribute('aria-disabled', 'true');
  await expect(start(page)).toHaveAccessibleDescription('Kies minstens één onderwerp.');
  await page.keyboard.press('Enter');
  await expect(page.locator('#choose')).toBeVisible();
  // Het laatste onderwerp aan (Shift+Tab terug), dan Start.
  const last = CATEGORIES.at(-1)!.id;
  await page.keyboard.press('Shift+Tab');
  await expect(tile(page, last)).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(tile(page, last)).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Tab');
  await expect(start(page)).toHaveAttribute('aria-disabled', 'false');
  await page.keyboard.press('Enter');
  await expect(page.locator('.problem .pill')).toHaveText('Voorbeeld');
});

test('na Start staat de focus op het vraagstuk', async ({ page }) => {
  await page.goto('/');
  await choose(page, 'golven');
  await expect(page.locator('#problem h1')).toBeFocused();
  await expect(page.locator('#problem h1')).toHaveText('De boot');
});

test('een onbekend sjabloon (?t=): gewoon kiezen, en de eerste keer het voorbeeld', async ({ page }) => {
  await page.goto('/?t=bestaat-niet');
  await choose(page, 'golven');
  await expect(page.locator('.problem .pill')).toHaveText('Voorbeeld');
});

test('met een opdracht: geen keuzescherm, de onderwerpen van de leerkracht', async ({ page }) => {
  await installMockSdk(page, {
    mode: 'learner',
    settings: { themes: ['coulomb'], count: 4 },
    saved: { guideDone: true, again: [], categories: ['golven'] },
    assignment: { id: 'a1' },
  });
  await page.goto('/');
  await expect(page.locator('#count')).toHaveText('Vraagstuk 1 van 4');
  await expect(page.locator('#choose')).toBeHidden();
  expect(await headings(page)).toEqual(['Coulomb']);
  expect(await listIds(page)).toEqual(formulasFor(['coulomb']));
  expect(await callsOf(page, 'ready')).toHaveLength(1);
});

test('een los vraagstuk (?t=): geen keuzescherm, de formules van zijn onderwerp', async ({ page }) => {
  await page.goto('/?t=platen&seed=1');
  await expect(page.locator('#choose')).toBeHidden();
  expect(await listIds(page)).toEqual(formulasFor(['coulomb']));
  await page.goto('/?t=boot');
  expect(await listIds(page)).toEqual(formulasFor(['kracht-beweging'], ['archimedes']));
});

for (const id of ['twee-ladingen', 'platen', 'massaspectrometer', 'inductie', 'transformator', 'touwgolf', 'zon', 'kerncentrale']) {
  test(`${id}: enkel met tips naar het antwoord`, async ({ page }) => {
    test.setTimeout(120_000);
    await page.goto(`/?t=${id}&seed=2`);
    await followTips(page);
    await expect(page.locator('#feedback')).toContainText('Juist:');
  });
}

for (const [w, h] of [[1920, 870], [1366, 550], [1024, 610], [768, 870], [390, 670]] as const) {
  test(`keuzescherm past in ${w}×${h}`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    // Binnen Schoolwijs, want daar staat ook de versie op het scherm.
    await installMockSdk(page, { mode: 'learner', saved: { guideDone: true, again: [] } });
    await page.goto('/');
    await expect(page.locator('#choose')).toBeVisible();
    await page.waitForTimeout(400); // de kaart is ingeschoven
    await page.screenshot({ path: `${SHOTS}/kies-${w}x${h}.png` });
    // Geen naam loopt onder het vinkje door.
    const overflow = await page.locator('#choose .cat').evaluateAll((els) =>
      els
        .filter((el) => {
          const box = el.getBoundingClientRect();
          const right = box.right - parseFloat(getComputedStyle(el).paddingRight) + 1;
          return [...el.children].some((c) => c.getBoundingClientRect().right > right);
        })
        .map((el) => (el as HTMLElement).dataset.category),
    );
    expect(overflow).toEqual([]);
    expect(await noPageScroll(page)).toBe(true);
    for (const sel of ['#choose h1', '#choose .cat-grid', '#choose .start', '#choose .version']) {
      const b = (await page.locator(sel).boundingBox())!;
      expect(b.x, sel).toBeGreaterThanOrEqual(0);
      expect(b.y, sel).toBeGreaterThanOrEqual(0);
      expect(b.x + b.width, sel).toBeLessThanOrEqual(w + 0.5);
      expect(b.y + b.height, sel).toBeLessThanOrEqual(h + 0.5);
    }
  });
}

// De nieuwe vraagstukken met de langste tekst en de meeste getallen als a × 10ⁿ.
for (const [w, h] of [[1920, 870], [1366, 550], [1024, 610], [390, 670]] as const) {
  test(`lange nieuwe vraagstukken passen in ${w}×${h}`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    for (const id of ['platen', 'waterstof', 'massaspectrometer', 'inductie']) {
      await page.goto(`/?t=${id}&seed=3`);
      await page.locator('#tip').click();
      await page.waitForTimeout(200);
      expect(await noPageScroll(page), id).toBe(true);
      for (const sel of ['#problem', '#sheet', '#compute', '#feedback', '.asked-chip']) {
        const b = (await page.locator(sel).boundingBox())!;
        expect(b.y, `${id} ${sel}`).toBeGreaterThanOrEqual(0);
        expect(b.x + b.width, `${id} ${sel}`).toBeLessThanOrEqual(w + 0.5);
        expect(b.y + b.height, `${id} ${sel}`).toBeLessThanOrEqual(h + 0.5);
      }
    }
  });
}
