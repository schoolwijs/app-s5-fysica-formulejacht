// Hulpjes voor de e2e-tests: slepen met de muis en met echte touch, en locators op het blad.

import type { Locator, Page } from '@playwright/test';

export type Pt = { x: number; y: number };

export async function center(l: Locator): Promise<Pt> {
  await l.scrollIntoViewIfNeeded();
  const b = (await l.boundingBox())!;
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
}

/** Slepen met de muis, in kleine stapjes zoals een mens. */
export async function mouseDrag(page: Page, from: Locator, to: Locator | Pt, wait = 800) {
  const a = await center(from);
  const b = 'x' in to ? to : await center(to);
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  await page.mouse.move(a.x - 10, a.y + 2, { steps: 3 });
  await page.mouse.move(b.x, b.y, { steps: 18 });
  await page.mouse.up();
  await page.waitForTimeout(wait);
}

/** Eén vinger via CDP (echte touch-events, zodat touch-action en pointercancel meespelen). */
export async function finger(page: Page, at: Pt) {
  const cdp = await page.context().newCDPSession(page);
  let pos = at;
  const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', p: Pt) =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: p.x, y: p.y, id: 1 }] });
  await send('touchStart', at);
  return {
    async move(to: Pt, steps = 16) {
      const from = pos;
      for (let i = 1; i <= steps; i++) {
        pos = { x: from.x + ((to.x - from.x) * i) / steps, y: from.y + ((to.y - from.y) * i) / steps };
        await send('touchMove', pos);
        await page.waitForTimeout(16);
      }
    },
    async up(wait = 700) {
      await send('touchEnd', pos);
      await page.waitForTimeout(wait);
    },
  };
}

/** Slepen met touch: eerst een korte beweging (firstMove) die beslist of het slepen of scrollen is. */
export async function touchDrag(page: Page, from: Locator, to: Pt, firstMove: Pt) {
  const a = await center(from);
  const f = await finger(page, a);
  await f.move({ x: a.x + firstMove.x, y: a.y + firstMove.y }, 4);
  await f.move(to);
  await f.up();
}

export const card = (page: Page, id: string) => page.locator(`.card[data-formula="${id}"]`);
export const row = (page: Page, i = 0) => page.locator('#sheet .eq-row').nth(i);
export const hole = (page: Page, atom: string, i = 0) => row(page, i).locator(`.tile.hole[data-sym="${atom}"]`).first();
export const side = (page: Page, s: 'l' | 'r', i = 0) => row(page, i).locator(`.side[data-side="${s}"]`);
export const fac = (page: Page, atom: string, s: 'l' | 'r', exp?: number, i = 0) =>
  side(page, s, i).locator(`.fw[data-atom="${atom}"]:not([data-nested])${exp === undefined ? '' : `[data-exp="${exp}"]`}`).first();
export const noPageScroll = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollHeight <= innerHeight && document.documentElement.scrollWidth <= innerWidth);

/** Tikken (of klikken) met een korte pauze, zodat animaties klaar zijn. */
export async function tap(page: Page, l: Locator, ms = 450) {
  await l.click();
  await page.waitForTimeout(ms);
}

/** Zet een kaartje met tikken op het blad (in een gat, of als nieuwe regel). */
export async function tapCard(page: Page, id: string, target: Locator | 'new') {
  await tap(page, card(page, id), 150);
  if (target === 'new') {
    const empty = page.locator('.empty-drop');
    await tap(page, (await empty.count()) ? empty : page.locator('.new-eq'));
  } else await tap(page, target);
}

/** Druk Tab (hoogstens max keer) tot het element de focus heeft. */
export async function tabTo(page: Page, target: Locator, max = 300) {
  for (let i = 0; i < max; i++) {
    if (await target.evaluate((el) => el === document.activeElement, undefined, { timeout: 2000 }).catch(() => false)) return;
    await page.keyboard.press('Tab');
  }
  throw new Error(`tabTo: geen focus op ${target}`);
}

/**
 * Volg de tips tot Reken uit (hoogstens 40 keer): klik Tip (tenzij click false), en doe wat oplicht:
 * zonder doel klik je de bron, anders sleep je de bron naar het doel.
 */
export async function followTips(page: Page, opts: { click?: boolean; beforeCompute?: () => Promise<void> } = {}) {
  const click = opts.click ?? true;
  for (let i = 0; i < 40; i++) {
    if (click) await page.locator('#tip').click();
    await page.waitForTimeout(150);
    const src = page.locator('[data-tip="src"]').first();
    const dst = page.locator('[data-tip="dst"]').first();
    if (!(await src.count())) throw new Error('followTips: er licht niets op');
    if (await dst.count()) {
      await mouseDrag(page, src, dst);
      continue;
    }
    // "Wis ze: sleep ze van het blad": de greep licht op, zonder doel.
    if (await src.evaluate((el) => el.classList.contains('grip'))) {
      await mouseDrag(page, src, page.locator('#list'));
      continue;
    }
    const isCompute = await src.evaluate((el) => el.id === 'compute');
    if (isCompute) await opts.beforeCompute?.();
    await src.click();
    await page.waitForTimeout(500);
    if (isCompute) return;
  }
  throw new Error('followTips: na 40 tips nog niet klaar');
}

/** Op het keuzescherm de onderwerpen aanvinken en op Start klikken. */
export async function choose(page: Page, ...ids: string[]) {
  for (const id of ids) await page.locator(`#choose .cat[data-category="${id}"]`).click();
  await page.locator('#choose .start').click();
}
