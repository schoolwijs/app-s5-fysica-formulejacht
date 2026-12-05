import { expect, type Locator, type Page, test } from '@playwright/test';

const SHOTS = 'test-results/shots';

async function center(l: Locator) {
  await l.scrollIntoViewIfNeeded();
  const b = (await l.boundingBox())!;
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
}

/** Slepen met de muis, in kleine stapjes zoals een mens. */
async function mouseDrag(page: Page, from: Locator, to: Locator) {
  const a = await center(from);
  const b = await center(to);
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  await page.mouse.move(a.x - 10, a.y, { steps: 3 });
  await page.mouse.move(b.x, b.y, { steps: 18 });
  await page.mouse.up();
  await page.waitForTimeout(650);
}

/** Echte touch-events via CDP, zodat touch-action en pointercancel meespelen. */
async function touchDrag(page: Page, from: Locator, to: { x: number; y: number }, firstMove: { x: number; y: number }) {
  const cdp = await page.context().newCDPSession(page);
  const a = await center(from);
  const send = (type: 'touchStart' | 'touchMove' | 'touchEnd', x: number, y: number) =>
    cdp.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 1 }],
    });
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
  await page.waitForTimeout(650);
}

const card = (page: Page, id: string) => page.locator(`.card[data-formula="${id}"]`);
const hole = (page: Page, sym: string) => page.locator(`#sheet .tile.hole[data-sym="${sym}"]`).first();

test.describe('breed scherm (Chromebook 1366×550), muis', () => {
  test.use({ viewport: { width: 1366, height: 550 } });

  test('de boot oplossen door te slepen, en een blokje eruit halen', async ({ page }) => {
    await page.goto('/');
    await page.screenshot({ path: `${SHOTS}/1366-leeg.png` });
    await mouseDrag(page, card(page, 'archimedes'), page.locator('#sheet'));
    await expect(hole(page, 'F_A')).toBeVisible();
    await mouseDrag(page, card(page, 'drijven'), hole(page, 'F_A'));
    await mouseDrag(page, card(page, 'fz'), hole(page, 'F_z'));
    await expect(page.locator('.deriv')).toContainText('0,100 m³');
    await expect(page.locator('.chip.gone')).toContainText('valt weg');
    await page.screenshot({ path: `${SHOTS}/1366-boot-opgelost.png` });

    // Twee keer klikken kiest het buitenste blokje (drijven); dat eruit slepen neemt het geneste mee.
    const inner = page.locator('#sheet .grp .grp').first();
    await inner.click();
    await inner.click();
    await expect(page.locator('#sheet .grp.selected')).toHaveCount(1);
    await expect(page.locator('#sheet .grp.selected .grp')).toHaveCount(1);
    await mouseDrag(page, inner, card(page, 'vermogen'));
    await expect(page.locator('#sheet .grp')).toHaveCount(0);
    await expect(hole(page, 'F_A')).toBeVisible();

    // Stap terug zet het terug.
    await page.keyboard.press('Control+z');
    await expect(page.locator('.deriv')).toContainText('0,100 m³');

    // Pagina scrollt niet.
    const overflow = await page.evaluate(() => document.documentElement.scrollHeight > innerHeight);
    expect(overflow).toBe(false);
  });

  test('de vallende bal: m valt weg', async ({ page }) => {
    await page.goto('/');
    await page.locator('.tab', { hasText: '2' }).click();
    await mouseDrag(page, card(page, 'ek'), page.locator('#sheet'));
    await mouseDrag(page, card(page, 'behoud'), hole(page, 'E_k'));
    await mouseDrag(page, card(page, 'ep'), hole(page, 'E_p'));
    await expect(page.locator('.deriv')).toContainText('15,3 m/s');
    await page.screenshot({ path: `${SHOTS}/1366-bal-opgelost.png` });
  });

  test('een formule die niet past, kaatst terug', async ({ page }) => {
    await page.goto('/');
    await mouseDrag(page, card(page, 'archimedes'), page.locator('#sheet'));
    await mouseDrag(page, card(page, 'ek'), hole(page, 'V'));
    await expect(page.locator('#sheet .grp')).toHaveCount(0);
  });

  test('touch: horizontaal slepen vanuit de lijst werkt', async ({ page }) => {
    await page.goto('/');
    const sheet = await center(page.locator('#sheet'));
    await touchDrag(page, card(page, 'archimedes'), sheet, { x: -30, y: 0 });
    await expect(hole(page, 'F_A')).toBeVisible();
  });
});

test.describe('gsm (390×670), tikken', () => {
  test.use({ viewport: { width: 390, height: 670 }, hasTouch: true, isMobile: true });

  test('de satelliet: eerst de valkuil, dan de juiste weg', async ({ page }) => {
    await page.goto('/');
    await page.locator('.tab', { hasText: '3' }).tap();
    await page.screenshot({ path: `${SHOTS}/390-satelliet-leeg.png` });
    const tapPlace = async (id: string, target: Locator) => {
      await card(page, id).tap();
      await target.tap();
      await page.waitForTimeout(700);
    };
    await tapPlace('baansnelheid', page.locator('.empty-drop'));
    await tapPlace('fc', hole(page, 'v'));
    await tapPlace('cirkelgrav', hole(page, 'F_c'));
    // Valkuil: "aan het aardoppervlak" geldt niet in een baan.
    await tapPlace('oppervlak', hole(page, 'F_g'));
    await tapPlace('fz', hole(page, 'F_z'));
    await expect(page.locator('.wrong-box')).toContainText('Dat klopt niet');
    await page.screenshot({ path: `${SHOTS}/390-satelliet-fout.png` });

    await page.locator('#undo').tap();
    await page.locator('#undo').tap();
    await tapPlace('gravitatiewet', hole(page, 'F_g'));
    await expect(page.locator('.deriv')).toContainText('5,55 × 10³ s');
    await page.screenshot({ path: `${SHOTS}/390-satelliet-opgelost.png` });

    const pans = await page.evaluate(() => {
      const s = document.getElementById('sheet-scroll')!;
      return s.scrollWidth > s.clientWidth;
    });
    console.log('blad pant op gsm:', pans);
    const overflow = await page.evaluate(() => document.documentElement.scrollHeight > innerHeight);
    expect(overflow).toBe(false);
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
