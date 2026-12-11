import { expect, type Page, test } from '@playwright/test';
import { CATEGORIES, categoryOf, SKILLS } from '../src/content/formulas';
import { type Template, TEMPLATES } from '../src/content/problems';
import { followTips } from './helpers';
import { callsOf, explore, installMockSdk } from './mock-sdk';

test.use({ viewport: { width: 1366, height: 550 } });
test.setTimeout(120_000);

// De vaardigheden en niveaus komen uit de inhoud: zo kloppen de tests ook met nieuwe vaardigheden.
type Offer = { dimensions: { id: string; label: string; options: { value: string | number; label: string }[]; value?: string | number }[]; again?: string };
const series = TEMPLATES.filter((t) => t.theme !== 'drijven');
const at = (skill: string, level: number) => series.filter((t) => t.theme === skill && t.level === level);
const levelsOf = (skill: string) => [...new Set(series.filter((t) => t.theme === skill).map((t) => t.level as number))].sort();
const catLabel = (skill: string) => CATEGORIES.find((c) => c.id === categoryOf(skill))!.label;

const offers = async (page: Page) => (await callsOf(page, 'explore.offer')).map((c) => c[0] as Offer);
const values = async (page: Page) => Object.fromEntries((await offers(page)).at(-1)!.dimensions.map((d) => [d.id, d.value]));
const shown = async (page: Page): Promise<Template> => {
  const title = await page.locator('#problem h1').textContent();
  return TEMPLATES.find((t) => t.title === title)!;
};
const errors = (page: Page) => {
  const list: string[] = [];
  page.on('pageerror', (e) => list.push(e.message));
  return list;
};

test('Verkennen: het aanbod bij de start, en springen naar vraagstuk, Tip, Opgelost, Ander vraagstuk en voorbeeld', async ({ page }) => {
  const errs = errors(page);
  await installMockSdk(page, { mode: 'preview', saved: { guideDone: true, again: [] } });
  await page.goto('/?seed=4');
  await expect(page.locator('#choose')).toBeVisible();

  // Bij de start, ook op het keuzescherm: alles te kiezen, maar er staat nog niets.
  await expect.poll(async () => (await offers(page)).length).toBe(1);
  const [first] = await offers(page);
  expect(first.dimensions.map((d) => [d.id, d.label])).toEqual([['skill', 'Vaardigheid'], ['niveau', 'Niveau'], ['toon', 'Toon']]);
  expect(first.dimensions[0].options).toEqual(SKILLS.filter((s) => series.some((t) => t.theme === s.id)).map((s) => ({ value: s.id, label: s.label })));
  expect(first.dimensions[1].options.map((o) => o.value)).toEqual([...new Set(series.map((t) => t.level as number))].sort());
  expect(first.dimensions[2].options.map((o) => o.label)).toEqual(['Voorbeeld', 'Vraagstuk', 'Tip', 'Opgelost']);
  expect(first.dimensions.every((d) => d.value === undefined)).toBe(true);
  expect(first.again).toBe('Ander vraagstuk');
  await page.evaluate(() => ((window as unknown as { mark: number }).mark = 1));

  // Een vaardigheid en een niveau met minstens twee sjablonen, zodat Ander vraagstuk een ander sjabloon geeft.
  const pair = SKILLS.flatMap((s) => levelsOf(s.id).map((l) => [s.id, l] as const)).find(([s, l]) => at(s, l).length >= 2)!;
  const [skill, level] = pair;
  await explore(page, { skill, niveau: level, toon: 'vraagstuk' });
  await expect(page.locator('#choose')).toBeHidden();
  await expect(page.locator('#count')).toHaveText('Vraagstuk 1 van 6');
  const t1 = await shown(page);
  expect([t1.theme, t1.level]).toEqual([skill, level]);
  expect(await page.locator('#list .theme').allTextContents()).toContain(catLabel(skill));
  expect(await values(page)).toEqual({ skill, niveau: level, toon: 'vraagstuk' });
  const text = await page.locator('.problem-text').textContent();

  // Tip en Opgelost: hetzelfde vraagstuk, met dezelfde getallen.
  await explore(page, { skill, niveau: level, toon: 'tip' });
  await expect(page.locator('#feedback .tip-box')).toBeVisible();
  expect(await shown(page)).toBe(t1);
  await expect(page.locator('.problem-text')).toHaveText(text!);
  expect(await values(page)).toEqual({ skill, niveau: level, toon: 'tip' });
  await page.waitForTimeout(800); // de animatie is klaar
  await page.screenshot({ path: 'test-results/shots/verkennen-tip.png' });

  await explore(page, { skill, niveau: level, toon: 'opgelost' });
  await expect(page.locator('#feedback')).toContainText('Juist:');
  await expect(page.locator('#next')).toBeVisible();
  await expect(page.locator('#compute')).toBeHidden();
  expect(await shown(page)).toBe(t1);
  await expect(page.locator('.problem-text')).toHaveText(text!);
  expect(await values(page)).toEqual({ skill, niveau: level, toon: 'opgelost' });
  await page.waitForTimeout(800); // de animatie is klaar
  await page.screenshot({ path: 'test-results/shots/verkennen-opgelost.png' });

  // Ander vraagstuk: een ander sjabloon van dezelfde vaardigheid en hetzelfde niveau, op een leeg blad.
  await explore(page, { skill, niveau: level, toon: 'vraagstuk' }, true);
  await expect(page.locator('#problem h1')).not.toHaveText(t1.title);
  const t2 = await shown(page);
  expect([t2.theme, t2.level]).toEqual([skill, level]);
  await expect(page.locator('#next')).toBeHidden();
  await expect(page.locator('#sheet .eq-row')).toHaveCount(0);
  expect(await values(page)).toEqual({ skill, niveau: level, toon: 'vraagstuk' });

  // Een niveau dat de vaardigheid niet heeft: het dichtste dat bestaat, en dat staat dan in het aanbod.
  const top = Math.max(...series.map((t) => t.level));
  const low = SKILLS.find((s) => levelsOf(s.id).length && !levelsOf(s.id).includes(top))!.id;
  const near = Math.max(...levelsOf(low));
  await explore(page, { skill: low, niveau: top, toon: 'vraagstuk' });
  await expect.poll(async () => (await shown(page))?.theme).toBe(low);
  expect((await shown(page)).level).toBe(near);
  expect(await values(page)).toEqual({ skill: low, niveau: near, toon: 'vraagstuk' });

  // Het uitgewerkte voorbeeld.
  await explore(page, { skill: low, niveau: near, toon: 'voorbeeld' });
  await expect(page.locator('.problem .pill')).toHaveText('Voorbeeld');
  expect(await values(page)).toEqual({ skill: low, niveau: near, toon: 'voorbeeld' });

  // Daarna loopt de reeks gewoon verder, en het aanbod volgt het volgende vraagstuk.
  await explore(page, { skill, niveau: level, toon: 'opgelost' });
  await expect(page.locator('#feedback')).toContainText('Juist:');
  await page.waitForTimeout(500); // Volgende neemt pas kliks aan als "Juist" even te zien was
  await page.locator('#next').click();
  await expect(page.locator('#count')).toHaveText('Vraagstuk 2 van 6');
  const t3 = await shown(page);
  await expect.poll(() => values(page)).toEqual({ skill: t3.theme, niveau: t3.level, toon: 'vraagstuk' });
  // Ook een Tip van de leerling zelf staat in het aanbod.
  await page.locator('#tip').click();
  await expect.poll(() => values(page)).toEqual({ skill: t3.theme, niveau: t3.level, toon: 'tip' });

  // Zonder herladen, en hetzelfde aanbod gaat niet twee keer na elkaar.
  expect(await page.evaluate(() => (window as unknown as { mark?: number }).mark)).toBe(1);
  const all = (await offers(page)).map((o) => JSON.stringify(o));
  for (let i = 1; i < all.length; i++) expect(all[i]).not.toBe(all[i - 1]);
  expect(errs).toEqual([]);
});

test('Verkennen met ?t= en na het eindscherm: een nieuwe reeks, met de formules van het gekozen onderwerp', async ({ page }) => {
  const errs = errors(page);
  await installMockSdk(page, { mode: 'preview', saved: { guideDone: true, again: [] } });
  await page.goto('/?t=fietser&seed=1');
  const fietser = TEMPLATES.find((t) => t.id === 'fietser')!;
  await expect.poll(() => values(page)).toEqual({ skill: fietser.theme, niveau: fietser.level, toon: 'vraagstuk' });
  await followTips(page);
  await expect.poll(() => values(page)).toEqual({ skill: fietser.theme, niveau: fietser.level, toon: 'opgelost' });
  await page.locator('#next').click();
  await expect(page.locator('#end')).toBeVisible();

  // Een vaardigheid van een ander onderwerp dan de fietser.
  const other = SKILLS.find((s) => categoryOf(s.id) !== categoryOf(fietser.theme) && levelsOf(s.id).length)!.id;
  const level = levelsOf(other)[0];
  await explore(page, { skill: other, niveau: level, toon: 'vraagstuk' });
  await expect(page.locator('#end')).toBeHidden();
  await expect(page.locator('#sheet')).toBeVisible();
  await expect(page.locator('#count')).toHaveText('Vraagstuk 1 van 1');
  expect((await shown(page)).theme).toBe(other);
  expect(await page.locator('#list .theme').allTextContents()).toContain(catLabel(other));
  await followTips(page);
  await expect(page.locator('#feedback')).toContainText('Juist:');
  await page.locator('#next').click();
  await expect(page.locator('#end')).toContainText('van de 1 zonder hulp.');
  expect(errs).toEqual([]);
});

test('Verkennen: een aanbod bij elke start, in elke modus', async ({ page }) => {
  // Een opdracht begint meteen met een vraagstuk: het aanbod zegt welk.
  await installMockSdk(page, { mode: 'learner', settings: { themes: ['golven'] }, saved: { guideDone: true, again: [] }, assignment: { id: 'a1' } });
  await page.goto('/?seed=2');
  await expect(page.locator('#count')).toHaveText('Vraagstuk 1 van 6');
  const t = await shown(page);
  await expect.poll(() => values(page)).toEqual({ skill: t.theme, niveau: t.level, toon: 'vraagstuk' });
  expect(await offers(page)).toHaveLength(1);
});

test('Verkennen: de eerste keer het voorbeeld; een kapotte explore.offer stopt de app niet', async ({ page }) => {
  const errs = errors(page);
  await installMockSdk(page, { mode: 'learner', settings: { themes: ['golven'] }, saved: { guideDone: false, again: [] }, assignment: { id: 'a1' } });
  await page.goto('/');
  await expect(page.locator('.problem .pill')).toHaveText('Voorbeeld');
  await expect.poll(() => values(page)).toEqual({ skill: undefined, niveau: undefined, toon: 'voorbeeld' });

  const broken = await page.context().newPage();
  const brokenErrs = errors(broken);
  await installMockSdk(broken, { mode: 'preview', fail: true, saved: { guideDone: true, again: [] } });
  await broken.goto('/?t=fietser&seed=1');
  await expect(broken.locator('#count')).toHaveText('Vraagstuk 1 van 1');
  const fietser = TEMPLATES.find((t) => t.id === 'fietser')!;
  await explore(broken, { skill: fietser.theme, niveau: fietser.level, toon: 'opgelost' });
  await expect(broken.locator('#feedback')).toContainText('Juist:');
  expect(brokenErrs).toEqual([]);
  expect(errs).toEqual([]);
});
