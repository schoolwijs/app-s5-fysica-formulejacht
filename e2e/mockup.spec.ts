import { expect, type Locator, type Page, test } from '@playwright/test';

const SHOTS = 'test-results/shots';
type Pt = { x: number; y: number };

async function center(l: Locator): Promise<Pt> {
  await l.scrollIntoViewIfNeeded();
  const b = (await l.boundingBox())!;
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
}

/** Slepen met de muis, in kleine stapjes zoals een mens. */
async function mouseDrag(page: Page, from: Locator, to: Locator | Pt) {
  const a = await center(from);
  const b = 'x' in to ? to : await center(to);
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  await page.mouse.move(a.x - 10, a.y + 2, { steps: 3 });
  await page.mouse.move(b.x, b.y, { steps: 18 });
  await page.mouse.up();
  await page.waitForTimeout(800);
}

/** Echte touch-events via CDP, zodat touch-action en pointercancel meespelen. */
async function touchDrag(page: Page, from: Locator, to: Pt, firstMove: Pt) {
  const cdp = await page.context().newCDPSession(page);
  const a = await center(from);
  const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', x: number, y: number) =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 1 }] });
  await send('touchStart', a.x, a.y);
  const path: [number, number][] = [];
  for (let i = 1; i <= 4; i++) path.push([a.x + (firstMove.x * i) / 4, a.y + (firstMove.y * i) / 4]);
  const s = path[path.length - 1];
  for (let i = 1; i <= 16; i++) path.push([s[0] + ((to.x - s[0]) * i) / 16, s[1] + ((to.y - s[1]) * i) / 16]);
  for (const [x, y] of path) {
    await send('touchMove', x, y);
    await page.waitForTimeout(16);
  }
  await send('touchEnd', to.x, to.y);
  await page.waitForTimeout(700);
}

const card = (page: Page, id: string) => page.locator(`.card[data-formula="${id}"]`);
const row = (page: Page, i = 0) => page.locator('#sheet .eq-row').nth(i);
const hole = (page: Page, atom: string, i = 0) => row(page, i).locator(`.tile.hole[data-atom="${atom}"]`).first();
const side = (page: Page, s: 'l' | 'r', i = 0) => row(page, i).locator(`.side[data-side="${s}"]`);
const fac = (page: Page, atom: string, s: 'l' | 'r', exp?: number, i = 0) =>
  side(page, s, i).locator(`.fw[data-atom="${atom}"]${exp === undefined ? '' : `[data-exp="${exp}"]`}`).first();
const noPageScroll = (page: Page) => page.evaluate(() => document.documentElement.scrollHeight <= innerHeight);

test.describe('breed scherm (Chromebook 1366×550), muis', () => {
  test.use({ viewport: { width: 1366, height: 550 } });

  test('de boot: inpluggen op eenheid, zelf wegdelen, overbrengen en omdraaien', async ({ page }) => {
    await page.goto('/');
    await page.screenshot({ path: `${SHOTS}/1366-leeg.png` });
    await mouseDrag(page, card(page, 'archimedes'), page.locator('#sheet'));
    await expect(hole(page, 'F_A')).toBeVisible();
    // F_z = m·g past op F_A: allebei een kracht (N).
    await mouseDrag(page, card(page, 'fz'), hole(page, 'F_A'));
    await expect(fac(page, 'm', 'l')).toBeVisible();
    await expect(fac(page, 'g', 'r')).toBeVisible();
    await page.screenshot({ path: `${SHOTS}/1366-boot-ingeplugd.png` });

    // Reken uit kan nog niet: V staat niet alleen. De knop zegt waarom.
    await page.locator('#compute').click();
    await expect(page.locator('.info-box')).toContainText('alleen aan één kant');
    await page.waitForTimeout(350);
    await page.screenshot({ path: `${SHOTS}/1366-reken-uit-nog-niet.png` });

    // Niets valt vanzelf weg: de leerling sleept g op g.
    await mouseDrag(page, fac(page, 'g', 'l'), fac(page, 'g', 'r'));
    await expect(page.locator('#sheet .fw[data-atom="g"]')).toHaveCount(0);

    // ρ naar de andere kant: ergens onder de linkerkant loslaten volstaat (niet op een blokje mikken).
    const l = await center(side(page, 'l'));
    await mouseDrag(page, fac(page, 'rho', 'r'), { x: l.x, y: l.y + 90 });
    await expect(fac(page, 'rho', 'l', -1)).toBeVisible();
    // Er verschijnt niets vanzelf; "Reken uit" draait "m/ρ = V" om tot "V = m/ρ" en rekent.
    await expect(page.locator('.row-result')).toHaveCount(0);
    await expect(page.locator('#next')).toBeHidden();
    await page.locator('#compute').click();
    await page.waitForTimeout(400);
    await expect(side(page, 'l').locator('.fw[data-atom="V"]')).toBeVisible();
    await expect(page.locator('.row-result')).toContainText('0,100');
    await expect(page.locator('.deriv')).toContainText('Juist');
    await expect(page.locator('#next')).toBeVisible();
    await page.screenshot({ path: `${SHOTS}/1366-boot-opgelost.png` });

    // Stap terug (linksboven op het blad) haalt de uitkomst weg en zet de regel terug.
    await page.locator('#undo').click();
    await expect(page.locator('.row-result')).toHaveCount(0);
    expect(await noPageScroll(page)).toBe(true);
  });

  test('de vallende bal: tweede formule op het blad, inpluggen, wortel trekken', async ({ page }) => {
    await page.goto('/');
    await page.locator('.tab', { hasText: '2' }).click();
    await mouseDrag(page, card(page, 'ek'), page.locator('#sheet'));
    // Een tweede formule onderaan op het blad.
    const s = (await page.locator('#sheet').boundingBox())!;
    await mouseDrag(page, card(page, 'ep'), { x: s.x + s.width / 2, y: s.y + s.height - 24 });
    await expect(page.locator('#sheet .eq-row')).toHaveCount(2);
    await page.screenshot({ path: `${SHOTS}/1366-bal-twee-regels.png` });

    // E_p = m·g·h als geheel in het gat E_k pluggen.
    await mouseDrag(page, row(page, 1).locator('.grip'), hole(page, 'E_k'));
    await expect(page.locator('#sheet .eq-row')).toHaveCount(1);
    await expect(fac(page, 'h', 'l')).toBeVisible();

    await mouseDrag(page, fac(page, 'm', 'l'), fac(page, 'm', 'r'));
    await expect(page.locator('#sheet .fw[data-atom="m"]')).toHaveCount(0);
    await mouseDrag(page, fac(page, '#2', 'r'), side(page, 'l'));
    await row(page).locator('.eqsign').click();
    await page.waitForTimeout(400);
    // v² = g·h·2: de ² naar de overkant is worteltrekken.
    await mouseDrag(page, row(page).locator('.exp-handle'), side(page, 'r'));
    await page.locator('#compute').click();
    await expect(page.locator('.row-result')).toContainText('15,3');
    await page.screenshot({ path: `${SHOTS}/1366-bal-opgelost.png` });
  });

  test('een formule met een andere eenheid kaatst terug, met uitleg', async ({ page }) => {
    await page.goto('/');
    await mouseDrag(page, card(page, 'archimedes'), page.locator('#sheet'));
    await mouseDrag(page, card(page, 'ep'), hole(page, 'V'));
    await expect(page.locator('.toast')).toContainText('Past niet');
    await expect(hole(page, 'V')).toBeVisible();
    await expect(page.locator('#sheet .eq-row')).toHaveCount(1);
    await page.screenshot({ path: `${SHOTS}/1366-past-niet.png` });
  });

  test('touch: horizontaal slepen vanuit de lijst werkt', async ({ page }) => {
    await page.goto('/');
    const sheet = await center(page.locator('#sheet'));
    await touchDrag(page, card(page, 'archimedes'), sheet, { x: -30, y: 0 });
    await expect(hole(page, 'F_A')).toBeVisible();
  });
});

test('tussenstanden tijdens het slepen (screenshots om naar te kijken)', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 550 });
  await page.goto('/');
  await mouseDrag(page, card(page, 'archimedes'), page.locator('#sheet'));
  await mouseDrag(page, card(page, 'fz'), hole(page, 'F_A'));
  const hold = async (from: Locator, to: Locator | Pt, name: string) => {
    const a = await center(from);
    const b = 'x' in to ? to : await center(to);
    await page.mouse.move(a.x, a.y);
    await page.mouse.down();
    await page.mouse.move(a.x + 8, a.y, { steps: 3 });
    await page.mouse.move(b.x, b.y, { steps: 14 });
    await page.waitForTimeout(250);
    await page.screenshot({ path: `${SHOTS}/1366-sleep-${name}.png` });
    return async () => {
      await page.mouse.up();
      await page.waitForTimeout(800);
    };
  };
  // Een blokje over het =-teken, onder de formule: de hele overkant licht op, met ÷ op het blokje.
  const r = await center(side(page, 'r'));
  let release = await hold(fac(page, 'm', 'l'), { x: r.x, y: r.y + 80 }, 'overkant');
  await page.mouse.move((await center(side(page, 'l'))).x, (await center(side(page, 'l'))).y, { steps: 6 });
  await release();
  // Boven een gelijk blokje: de magneet.
  release = await hold(fac(page, 'g', 'l'), fac(page, 'g', 'r'), 'gelijk-blokje');
  await page.mouse.up();
  await page.waitForTimeout(260);
  await page.screenshot({ path: `${SHOTS}/1366-doorstrepen.png` });
  await page.waitForTimeout(800);
  // Een kaartje boven het blad met al een formule: nieuwe regel of gat.
  const sb = (await page.locator('#sheet').boundingBox())!;
  release = await hold(card(page, 'ek'), { x: sb.x + sb.width / 2, y: sb.y + sb.height - 22 }, 'nieuwe-regel');
  await release();
});

test.describe('gsm (390×670), tikken', () => {
  test.use({ viewport: { width: 390, height: 670 }, hasTouch: true, isMobile: true });

  test('de satelliet helemaal met tikken', async ({ page }) => {
    await page.goto('/');
    await page.locator('.tab', { hasText: '3' }).tap();
    const t = async (l: Locator, ms = 450) => {
      await l.tap();
      await page.waitForTimeout(ms);
    };
    await t(card(page, 'fc'));
    await t(page.locator('.empty-drop'));
    await t(card(page, 'gravitatiewet'));
    await t(hole(page, 'F_c'));
    await t(card(page, 'baansnelheid'));
    await t(hole(page, 'v'));
    await page.screenshot({ path: `${SHOTS}/390-satelliet-ingeplugd.png` });

    await t(fac(page, 'm', 'l'));
    await t(fac(page, 'm', 'r'), 900);
    await t(fac(page, 'r', 'r', -1));
    await t(fac(page, 'r', 'r', 2), 700);
    await t(fac(page, 'T', 'r'));
    await t(row(page).locator('.eqsign'));
    for (const a of ['G', 'M']) {
      await t(fac(page, a, 'l'));
      await t(row(page).locator('.eqsign'));
    }
    await t(fac(page, 'r', 'l'));
    await t(row(page).locator('.eqsign'));
    await page.screenshot({ path: `${SHOTS}/390-satelliet-omgevormd.png` });
    await t(fac(page, 'r', 'r', 1));
    await t(fac(page, 'r', 'r', 2), 700);
    await t(row(page).locator('.exp-handle'));
    await t(side(page, 'r'));
    await t(page.locator('#compute'));
    await expect(page.locator('.row-result')).toContainText('5,55 × 10³');
    await page.screenshot({ path: `${SHOTS}/390-satelliet-opgelost.png` });
    expect(await noPageScroll(page)).toBe(true);
  });
});

test('digibord (1920×870): tekst anderhalve keer groter', async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 870 });
  await page.goto('/');
  const fs = await page.evaluate(() => getComputedStyle(document.documentElement).fontSize);
  expect(fs).toBe('24px');
  await page.locator('.tab', { hasText: '3' }).click();
  await page.screenshot({ path: `${SHOTS}/1920-satelliet.png` });
});
