import { expect, type Page, test } from '@playwright/test';
import { card, choose, followTips, mouseDrag } from './helpers';
import { callsOf, installMockSdk } from './mock-sdk';

test.use({ viewport: { width: 1366, height: 550 } });
// Een reeks volgen met tips duurt even.
test.setTimeout(240_000);

const errors = (page: Page) => {
  const list: string[] = [];
  page.on('pageerror', (e) => list.push(e.message));
  return list;
};

test('standalone: kiezen, het voorbeeld met automatische tips, dan de reeks', async ({ page }) => {
  const errs = errors(page);
  await page.goto('/');
  // Zonder Schoolwijs is er geen versie.
  await expect(page.locator('#choose')).toBeVisible();
  await expect(page.locator('.version')).toHaveCount(0);
  await choose(page, 'kracht-beweging');
  await expect(page.locator('.problem .pill')).toHaveText('Voorbeeld');
  await expect(page.locator('#feedback')).toContainText('Zet Archimedeskracht op het blad.');
  await followTips(page, { click: false });
  await expect(page.locator('#feedback')).toContainText('Juist:');
  await page.locator('#next').click();
  await expect(page.locator('#count')).toHaveText('Vraagstuk 1 van 6');
  await expect(page.locator('.problem .pill')).toHaveCount(0);
  expect(errs).toEqual([]);
});

test('reeks met de SDK: een opdracht over Kracht en beweging', async ({ page }) => {
  await installMockSdk(page, {
    mode: 'preview',
    settings: { themes: ['kracht-beweging'], count: 4 },
    saved: { guideDone: true, again: [] },
    assignment: { id: 'a1' },
  });
  await page.goto('/?seed=3');
  await expect(page.locator('#count')).toHaveText('Vraagstuk 1 van 4');
  for (let i = 0; i < 4; i++) {
    await followTips(page);
    await expect(page.locator('#feedback')).toContainText('Juist:');
    await expect(page.locator('#next')).toContainText(i === 3 ? 'Bekijk je resultaat' : 'Volgende vraagstuk');
    await page.locator('#next').click();
  }
  await expect(page.locator('#end')).toContainText('Klaar! 0 van de 4 zonder hulp.');
  // Een opdracht slaat het keuzescherm over: de versie staat op het eindscherm.
  await expect(page.locator('#end .version')).toHaveText('Versie v12');
  await expect(page.locator('#sheet')).toBeHidden();
  await expect.poll(() => callsOf(page, 'complete')).toEqual([[{ score: 0, max: 4 }]]);
  const answers = (await callsOf(page, 'answer')).map((c) => c[0] as { skills: string[]; correct: boolean; hints: number });
  expect(answers).toHaveLength(4);
  for (const a of answers) {
    expect(['beweging', 'krachten', 'cirkelbeweging']).toContain(a.skills[0]);
    expect(a.skills).toHaveLength(1);
    expect(a.correct).toBe(false);
    expect(a.hints).toBeGreaterThanOrEqual(1);
  }
  expect((await callsOf(page, 'progress')).at(-1)).toEqual([4, 4]);
  expect(await callsOf(page, 'milestone')).toEqual([['eerste-oplossing']]);
  const sets = await callsOf(page, 'storage.set');
  expect((sets.at(-1)![1] as { again: string[] }).again.length).toBeGreaterThan(0);
  expect(await callsOf(page, 'ready')).toHaveLength(1);
});

test('dubbelklik', async ({ page }) => {
  await installMockSdk(page, { mode: 'preview', saved: { guideDone: true, again: [] } });
  await page.goto('/?t=fietser&seed=1');
  await mouseDrag(page, card(page, 'erb'), page.locator('#sheet'));
  // Twee kliks vlak na elkaar, ook al verdwijnt de knop na de eerste.
  await page.evaluate(() => {
    const b = document.getElementById('compute')!;
    b.click();
    b.click();
  });
  await expect(page.locator('#feedback')).toContainText('Juist:');
  await page.waitForTimeout(500); // Volgende neemt pas kliks aan als de leerling "Juist" kon zien
  await page.evaluate(() => {
    const b = document.getElementById('next')!;
    b.click();
    b.click();
  });
  await expect(page.locator('#end')).toContainText('Klaar! 1 van de 1 zonder hulp.');
  await expect.poll(() => callsOf(page, 'complete')).toEqual([[{ score: 1, max: 1 }]]);
  const answers = await callsOf(page, 'answer');
  expect(answers).toHaveLength(1);
  expect(answers[0][0]).toMatchObject({ item: 'fietser', correct: true, hints: 0 });
});

test('een echte dubbelklik op Reken uit slaat "Juist" niet over', async ({ page }) => {
  for (const [w, hgt] of [[1366, 550], [390, 670]] as const) {
    await page.setViewportSize({ width: w, height: hgt });
    await page.goto('/?t=fietser&seed=1');
    await mouseDrag(page, card(page, 'erb'), page.locator('#sheet'));
    const b = (await page.locator('#compute').boundingBox())!;
    // De tweede klik valt waar nu Volgende staat.
    await page.mouse.dblclick(b.x + b.width / 2, b.y + b.height / 2);
    await page.waitForTimeout(300);
    await expect(page.locator('#feedback')).toContainText('Juist:');
    await expect(page.locator('#next')).toBeVisible();
    await expect(page.locator('#end')).toBeHidden();
  }
});

test('falende SDK', async ({ page }) => {
  const errs = errors(page);
  await installMockSdk(page, { mode: 'learner', fail: true });
  await page.goto('/');
  await choose(page, 'kracht-beweging');
  await expect(page.locator('.problem .pill')).toHaveText('Voorbeeld');
  await followTips(page);
  await expect(page.locator('#feedback')).toContainText('Juist:');
  // Ook een geweigerd evidence.answer stopt de reeks niet.
  await page.locator('#next').click();
  await expect(page.locator('#count')).toHaveText('Vraagstuk 1 van 6');
  await followTips(page);
  await expect(page.locator('#feedback')).toContainText('Juist:');
  await expect.poll(() => callsOf(page, 'answer')).toHaveLength(1);
  await page.locator('#next').click();
  await expect(page.locator('#count')).toHaveText('Vraagstuk 2 van 6');
  expect(errs).toEqual([]);
});

test('classroom (digibord): eerst kiezen, geen voorbeeld', async ({ page }) => {
  await installMockSdk(page, { mode: 'classroom' });
  await page.goto('/');
  await expect(page.locator('#choose')).toBeVisible();
  await choose(page, 'kracht-beweging');
  await expect(page.locator('#count')).toHaveText('Vraagstuk 1 van 6');
  await expect(page.locator('.problem .pill')).toHaveCount(0);
});

test('een fout antwoord blijft fout, ook na Stap terug', async ({ page }) => {
  await installMockSdk(page, { mode: 'preview', saved: { guideDone: true, again: [] } });
  await page.goto('/?t=kist-versnelling&seed=1');
  await mouseDrag(page, card(page, 'newton2'), page.locator('#sheet'));
  await mouseDrag(page, card(page, 'fz'), page.locator('#sheet .tile.hole[data-sym="F_res"]'));
  await mouseDrag(page, page.locator('.fw[data-atom="m"][data-exp="1"]').first(), page.locator('.fw[data-atom="m"][data-exp="1"]').nth(1));
  await page.locator('#compute').click();
  await expect(page.locator('.row-result.wrong')).toBeVisible();
  await page.locator('#undo').click();
  await expect(page.locator('.row-result.wrong')).toHaveCount(0);
  await followTips(page);
  await expect(page.locator('#feedback')).toContainText('Juist:');
  const answers = await callsOf(page, 'answer');
  expect(answers).toHaveLength(1);
  // errorType komt enkel van het foute antwoord: dat blijft staan, ook na Stap terug.
  expect(answers[0][0]).toMatchObject({ item: 'kist-versnelling', correct: false, errorType: 'verkeerde-formule' });
});

test('voorbeeld: de schermlezer hoort de stap en de tip', async ({ page }) => {
  await page.goto('/');
  await choose(page, 'kracht-beweging');
  await mouseDrag(page, card(page, 'archimedes'), page.locator('#sheet'));
  await expect(page.locator('#live')).toContainText('Archimedeskracht');
  await expect(page.locator('#live')).toContainText('Sleep Zwaartekracht op het gat');
});

test('voorbeeld: Overslaan gaat meteen naar de reeks, en het voorbeeld komt niet terug', async ({ page }) => {
  await installMockSdk(page, { mode: 'learner', saved: { guideDone: false, again: [] } });
  await page.goto('/');
  await choose(page, 'golven');
  await expect(page.locator('.problem .pill')).toHaveText('Voorbeeld');
  const skip = page.locator('#skip');
  await expect(skip).toHaveText('Tutorial overslaan');
  await expect(skip).toHaveAccessibleName('Tutorial overslaan');
  await skip.click();
  await expect(page.locator('#count')).toHaveText('Vraagstuk 1 van 6');
  await expect(page.locator('.problem .pill')).toHaveCount(0);
  await expect(page.locator('#skip')).toBeHidden();
  // De knop is weg: de focus staat op het vraagstuk.
  await expect(page.locator('#problem h1')).toBeFocused();
  expect(await page.locator('#list .theme').allTextContents()).toEqual(['Trillingen en golven']);
  // Bewaard: de volgende keer geen voorbeeld. Geen bewijs voor het voorbeeld.
  expect((await callsOf(page, 'storage.set')).at(-1)![1]).toMatchObject({ guideDone: true });
  expect(await callsOf(page, 'answer')).toHaveLength(0);
  // De reeks loopt gewoon verder.
  await followTips(page);
  await page.locator('#next').click();
  await expect(page.locator('#count')).toHaveText('Vraagstuk 2 van 6');
});

test('voorbeeld: na het oplossen geen Overslaan meer, enkel Volgende', async ({ page }) => {
  await page.goto('/');
  await choose(page, 'kracht-beweging');
  await expect(page.locator('#skip')).toBeVisible();
  await followTips(page, { click: false });
  await expect(page.locator('#feedback')).toContainText('Juist:');
  await expect(page.locator('#skip')).toBeHidden();
  await expect(page.locator('#next')).toBeVisible();
});

const box = async (page: Page, sel: string) => (await page.locator(sel).boundingBox())!;
const overlap = (a: { x: number; y: number; width: number; height: number }, b: typeof a) =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

for (const [w, hgt] of [[1920, 870], [1366, 550], [1024, 610], [768, 870], [390, 670], [360, 640]] as const) {
  test(`voorbeeld met Tutorial overslaan past in ${w}×${hgt}`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: hgt });
    await page.goto('/');
    await choose(page, 'kracht-beweging');
    await expect(page.locator('#skip')).toBeVisible();
    // De tip wijst naar Nieuwe formule onderaan het blad.
    await expect(page.locator('#sheet .new-eq')).toBeVisible();
    await page.waitForTimeout(300);
    expect(await page.evaluate(() => document.scrollingElement!.scrollHeight <= innerHeight + 1)).toBe(true);
    // In het blad, rechts bovenaan; los van Stap terug, Begin opnieuw en Nieuwe formule.
    const sheet = await box(page, '#sheet');
    const s = await box(page, '#skip');
    expect(s.x).toBeGreaterThanOrEqual(sheet.x);
    expect(s.y).toBeGreaterThanOrEqual(sheet.y);
    expect(s.x + s.width).toBeLessThanOrEqual(sheet.x + sheet.width);
    expect(s.y + s.height).toBeLessThanOrEqual(sheet.y + sheet.height);
    expect(sheet.x + sheet.width - (s.x + s.width)).toBeLessThan(20);
    expect(s.y - sheet.y).toBeLessThan(80);
    expect(overlap(s, await box(page, '#sheet .new-eq'))).toBe(false);
    // De naam past in de knop.
    expect(await page.locator('#skip').evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
    // Ook met een formule op het blad blijft alles vrij.
    await mouseDrag(page, card(page, 'archimedes'), page.locator('#sheet'));
    await expect(page.locator('#sheet .eq-row')).toHaveCount(1);
    await expect(page.locator('#undo')).toBeVisible();
    for (const sel of ['#undo', '#clear', '#sheet .eq-row']) expect(overlap(await box(page, '#skip'), await box(page, sel)), sel).toBe(false);
    // Duidelijk los van de bewerkknoppen: minstens 12px ernaast, of op een eigen regel eronder.
    const [sk, cl] = [await box(page, '#skip'), await box(page, '#clear')];
    expect(sk.x - (cl.x + cl.width) >= 12 || sk.y >= cl.y + cl.height).toBe(true);
    await page.screenshot({ path: `test-results/shots/overslaan-${w}x${hgt}.png` });
  });
}
