import { GUIDE, TEMPLATES } from '../src/content/problems';
import { expect, test } from '@playwright/test';
import { card, center, fac, finger, hole, mouseDrag, noPageScroll, row, side, tap, tapCard, touchDrag } from './helpers';

const SHOTS = 'test-results/shots';

test.describe('Chromebook 1366×550, muis', () => {
  test.use({ viewport: { width: 1366, height: 550 } });

  test('de boot', async ({ page }) => {
    await page.goto('/?t=boot');
    await mouseDrag(page, card(page, 'archimedes'), page.locator('#sheet'));
    await expect(hole(page, 'F_A')).toBeVisible();
    await mouseDrag(page, card(page, 'fz'), hole(page, 'F_A'));
    await expect(fac(page, 'm', 'l')).toBeVisible();
    // Reken uit kan nog niet: V staat niet alleen.
    await page.locator('#compute').click();
    await expect(page.locator('#feedback')).toContainText('alleen aan één kant');
    await mouseDrag(page, fac(page, 'g', 'l'), fac(page, 'g', 'r'));
    await expect(page.locator('#sheet .fw[data-atom="g"]')).toHaveCount(0);
    // ρ naar de andere kant: ergens onder de linkerkant loslaten volstaat.
    const l = await center(side(page, 'l'));
    await mouseDrag(page, fac(page, 'rho', 'r'), { x: l.x, y: l.y + 90 });
    await expect(fac(page, 'rho', 'l', -1)).toBeVisible();
    await expect(page.locator('.row-result')).toHaveCount(0);
    await page.locator('#compute').click();
    await expect(page.locator('#feedback')).toContainText('Juist: ondergedompeld volume = 0,100 m³');
    await expect(page.locator('.row-result.ok')).toContainText('0,100');
    await expect(side(page, 'l').locator('.fw[data-atom="V"]')).toBeVisible();
    await page.screenshot({ path: `${SHOTS}/1366-boot-opgelost.png` });
    // Stap terug haalt de uitkomst weg.
    await page.locator('#undo').click();
    await expect(page.locator('.row-result')).toHaveCount(0);
    expect(await noPageScroll(page)).toBe(true);
  });

  test('sommen: optrekken-a', async ({ page }) => {
    await page.goto('/?t=optrekken-a&seed=1');
    await mouseDrag(page, card(page, 'evrb-v'), page.locator('#sheet'));
    // De term met v₀ naar links: het teken draait om.
    await mouseDrag(page, fac(page, 'v0', 'r'), side(page, 'l'));
    await expect(side(page, 'l')).toHaveAttribute('data-terms', '2');
    await expect(side(page, 'l').locator('.term[data-sign="-"]')).toHaveCount(1);
    // Δt naar links: de hele linkerkant komt tussen haakjes, onder de breukstreep.
    const l = await center(side(page, 'l'));
    await mouseDrag(page, fac(page, 'Dt', 'r'), { x: l.x, y: l.y + 60 });
    await expect(page.locator('#sheet .grp')).toBeVisible();
    await page.screenshot({ path: `${SHOTS}/1366-optrekken-haakjes.png` });
    await page.locator('#compute').click();
    await expect(page.locator('.row-result.ok')).toBeVisible();
    await expect(page.locator('#feedback')).toContainText('Juist');
  });

  test('weigeringen', async ({ page }) => {
    await page.goto('/?t=bal-val');
    await mouseDrag(page, card(page, 'ek'), page.locator('#sheet'));
    await mouseDrag(page, card(page, 'ep'), hole(page, 'm'));
    await expect(page.locator('#toast')).toContainText('is in J');
    await expect(hole(page, 'm')).toBeVisible();

    await page.goto('/?t=kist-versnelling');
    await mouseDrag(page, card(page, 'resultante'), page.locator('#sheet'));
    await mouseDrag(page, card(page, 'newton2'), hole(page, 'F_res'));
    await mouseDrag(page, card(page, 'wrijving'), hole(page, 'F_w'));
    await mouseDrag(page, card(page, 'fz'), hole(page, 'F_N'));
    await expect(side(page, 'r')).toHaveAttribute('data-terms', '2');
    await mouseDrag(page, fac(page, 'm', 'l'), fac(page, 'm', 'r'));
    await expect(page.locator('#toast')).toContainText('staat niet in elke term');
    await expect(page.locator('#sheet .fw[data-atom="m"]')).toHaveCount(2);
  });

  test('een regel aan de greep in een gat, en van het blad af', async ({ page }) => {
    await page.goto('/?t=bal-val');
    await mouseDrag(page, card(page, 'ek'), page.locator('#sheet'));
    const s = (await page.locator('#sheet').boundingBox())!;
    await mouseDrag(page, card(page, 'ep'), { x: s.x + s.width / 2, y: s.y + s.height - 24 });
    await expect(page.locator('#sheet .eq-row')).toHaveCount(2);
    await mouseDrag(page, row(page, 1).locator('.grip'), hole(page, 'E_k'));
    await expect(page.locator('#sheet .eq-row')).toHaveCount(1);
    await expect(fac(page, 'h', 'l')).toBeVisible();
    // Van het blad slepen wist de regel.
    await mouseDrag(page, row(page).locator('.grip'), page.locator('#list'));
    await expect(page.locator('#sheet .eq-row')).toHaveCount(0);
  });
});

test.describe('iPad liggend 1024×610, touch', () => {
  test.use({ viewport: { width: 1024, height: 610 }, hasTouch: true });

  test('touch: kaartje naar het blad en in een gat', async ({ page }) => {
    await page.goto('/?t=boot');
    const sheet = await center(page.locator('#sheet'));
    await touchDrag(page, card(page, 'archimedes'), sheet, { x: -30, y: 0 });
    await expect(hole(page, 'F_A')).toBeVisible();
    await touchDrag(page, card(page, 'fz'), await center(hole(page, 'F_A')), { x: -30, y: 0 });
    await expect(fac(page, 'm', 'l')).toBeVisible();
  });
});

test.describe('gsm 390×670, tikken', () => {
  test.use({ viewport: { width: 390, height: 670 }, hasTouch: true, isMobile: true });

  test('gsm: satelliet-T met tikken', async ({ page }) => {
    await page.goto('/?t=satelliet-T&seed=4');
    await tapCard(page, 'fc', 'new');
    await tapCard(page, 'gravitatiewet', hole(page, 'F_c'));
    await tapCard(page, 'baansnelheid', hole(page, 'v'));
    await page.screenshot({ path: `${SHOTS}/390-satelliet-ingeplugd.png` });
    const t = (l: Parameters<typeof tap>[1], ms?: number) => tap(page, l, ms);
    await t(fac(page, 'm', 'l'));
    await t(fac(page, 'm', 'r'), 900);
    await t(fac(page, 'r', 'r', -1));
    await t(fac(page, 'r', 'r', 2), 700);
    await t(fac(page, 'T', 'r'));
    await t(row(page).locator('.eqsign'));
    for (const a of ['G', 'M', 'r']) {
      await t(fac(page, a, 'l'));
      await t(row(page).locator('.eqsign'));
    }
    await t(fac(page, 'r', 'r', 1));
    await t(fac(page, 'r', 'r', 2), 700);
    await t(row(page).locator('.exp-handle'));
    await t(side(page, 'r'));
    await t(page.locator('#compute'));
    await expect(page.locator('.row-result.ok')).toBeVisible();
    await expect(page.locator('#feedback')).toContainText('× 10');
    await page.screenshot({ path: `${SHOTS}/390-satelliet-opgelost.png` });
    expect(await noPageScroll(page)).toBe(true);
  });

  test('autopan', async ({ page }) => {
    await page.goto('/?t=satelliet-T&seed=4');
    await tapCard(page, 'fc', 'new');
    await tapCard(page, 'gravitatiewet', hole(page, 'F_c'));
    const scroller = page.locator('#sheet-scroll');
    expect(await scroller.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true);
    await scroller.evaluate((el) => (el.scrollLeft = 0));
    // Het gat v staat rechts buiten beeld.
    const sBox = (await page.locator('#sheet').boundingBox())!;
    const vLeft = () => page.locator('#sheet .tile.hole[data-sym="v"]').evaluate((el) => el.getBoundingClientRect().left);
    expect(await vLeft()).toBeGreaterThan(sBox.x + sBox.width - 10);
    const before = await scroller.evaluate((el) => el.scrollLeft);

    // Eén gebaar: het kaartje omhoog uit de lade, naar de rechterrand van het blad, even wachten, dan op het gat.
    const a = await center(card(page, 'baansnelheid'));
    const f = await finger(page, a);
    await f.move({ x: a.x, y: a.y - 30 }, 4);
    await f.move({ x: sBox.x + sBox.width - 8, y: sBox.y + sBox.height / 2 });
    await page.waitForTimeout(600);
    expect(await scroller.evaluate((el) => el.scrollLeft)).toBeGreaterThan(before);
    const v = await page.locator('#sheet .tile.hole[data-sym="v"]').evaluate((el) => {
      const b = el.getBoundingClientRect();
      return { x: b.left + b.width / 2, y: b.top + b.height / 2 };
    });
    expect(v.x).toBeLessThan(sBox.x + sBox.width);
    await f.move(v, 8);
    await f.up();
    await expect(page.locator('#sheet .tile.hole[data-sym="v"]')).toHaveCount(0);
    await expect(page.locator('#sheet .fw[data-atom="T"]')).toBeVisible();
  });
});

for (const [w, h] of [[1920, 870], [1366, 550], [1024, 610], [768, 870], [390, 670]] as const) {
  test(`past in ${w}×${h}`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    await page.goto('/?t=satelliet-T&seed=4');
    await tapCard(page, 'fc', 'new');
    await tapCard(page, 'gravitatiewet', hole(page, 'F_c'));
    await tapCard(page, 'baansnelheid', hole(page, 'v'));
    await page.screenshot({ path: `${SHOTS}/past-${w}x${h}.png` });
    expect(await noPageScroll(page)).toBe(true);
    for (const sel of ['#problem', '#sheet', '#compute', '#feedback']) {
      const b = (await page.locator(sel).boundingBox())!;
      expect(b, sel).not.toBeNull();
      expect(b.x, sel).toBeGreaterThanOrEqual(0);
      expect(b.y, sel).toBeGreaterThanOrEqual(0);
      expect(b.x + b.width, sel).toBeLessThanOrEqual(w + 0.5);
      expect(b.y + b.height, sel).toBeLessThanOrEqual(h + 0.5);
    }
  });
}

test('gsm: wat gevraagd is, staat altijd in beeld', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 670 });
  for (const t of [...TEMPLATES, GUIDE]) {
    await page.goto(`/?t=${t.id}&seed=1`);
    const chip = page.locator('.asked-chip');
    await expect(chip, t.id).toBeInViewport({ ratio: 1 });
  }
});

test('digibord', async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 870 });
  await page.goto('/?t=boot');
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).fontSize)).toBe('24px');
});
