import { expect, test } from '@playwright/test';
import { card, fac, hole, mouseDrag, row, side, tabTo } from './helpers';

test.describe('1366×550', () => {
  test.use({ viewport: { width: 1366, height: 550 } });

  test('de boot enkel met het toetsenbord', async ({ page }) => {
    await page.goto('/?t=boot');
    const enter = async (ms = 500) => {
      await page.keyboard.press('Enter');
      await page.waitForTimeout(ms);
    };
    await tabTo(page, card(page, 'archimedes'));
    await enter(100);
    await tabTo(page, page.locator('.new-eq'));
    await enter();
    await expect(hole(page, 'F_A')).toBeVisible();

    await tabTo(page, card(page, 'fz'));
    await enter(100);
    await tabTo(page, hole(page, 'F_A'));
    await enter();
    await expect(fac(page, 'm', 'l')).toBeVisible();
    await expect(page.locator('#live')).toContainText('ingeplugd voor');

    // g op g: wegdelen.
    await tabTo(page, fac(page, 'g', 'l').locator('.f'));
    await enter(100);
    await expect(fac(page, 'g', 'l')).toHaveClass(/selected/);
    await expect(fac(page, 'g', 'r')).toHaveClass(/valid/);
    await tabTo(page, fac(page, 'g', 'r').locator('.f'));
    await enter(900);
    await expect(page.locator('#sheet .fw[data-atom="g"]')).toHaveCount(0);

    // ρ naar de andere kant: ρ kiezen, dan de linkerkant.
    await tabTo(page, fac(page, 'rho', 'r').locator('.f'));
    await enter(100);
    await expect(side(page, 'l')).toHaveClass(/valid/);
    await tabTo(page, side(page, 'l'));
    await enter();
    await expect(fac(page, 'rho', 'l', -1)).toBeVisible();

    await tabTo(page, page.locator('#compute'));
    await enter();
    await expect(page.locator('#feedback')).toContainText('Juist:');
  });

  test('Esc, Delete en Ctrl+Z', async ({ page }) => {
    await page.goto('/?t=boot');
    await card(page, 'archimedes').click();
    await expect(card(page, 'archimedes')).toHaveClass(/selected/);
    await page.keyboard.press('Escape');
    await expect(page.locator('.card.selected')).toHaveCount(0);

    await mouseDrag(page, card(page, 'archimedes'), page.locator('#sheet'));
    await row(page).locator('.grip').click();
    await expect(row(page)).toHaveClass(/selected/);
    await page.keyboard.press('Delete');
    await expect(page.locator('#sheet .eq-row')).toHaveCount(0);
    await page.keyboard.press('Control+z');
    await expect(page.locator('#sheet .eq-row')).toHaveCount(1);
  });

  test('minder animatie', async ({ page }) => {
    const settled = async () => {
      await page.waitForTimeout(50);
      expect(await page.evaluate(() => document.getAnimations().length)).toBe(0);
      expect(await page.locator('#drag-layer').evaluate((el) => el.childElementCount)).toBe(0);
    };
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/?t=boot');
    await mouseDrag(page, card(page, 'archimedes'), page.locator('#sheet'), 0);
    await settled();
    await mouseDrag(page, card(page, 'fz'), hole(page, 'F_A'), 0);
    await settled();

    // Ook als Schoolwijs het vraagt (data-sw-reduced-motion), zonder de mediaquery.
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.goto('/?t=boot');
    await page.evaluate(() => document.documentElement.setAttribute('data-sw-reduced-motion', 'true'));
    await mouseDrag(page, card(page, 'archimedes'), page.locator('#sheet'), 0);
    await settled();
  });
});

test.describe('iPad 1024×610, touch', () => {
  test.use({ viewport: { width: 1024, height: 610 }, hasTouch: true });

  test('touch-doelen ≥ 44px', async ({ page }) => {
    await page.goto('/?t=startbaan');
    await card(page, 'evrb-tijdloos').tap();
    await page.locator('.empty-drop').tap();
    await page.waitForTimeout(500);
    await card(page, 'newton2').tap();
    await page.locator('.new-eq').tap();
    await page.waitForTimeout(500);
    await expect(page.locator('#sheet .eq-row')).toHaveCount(2);
    const small = await page.evaluate(() =>
      [...document.querySelectorAll<HTMLElement>('#sheet .tile, #sheet .grip, button')]
        .filter((el) => el.offsetParent !== null)
        .map((el) => ({ what: el.className || el.id, h: el.getBoundingClientRect().height }))
        .filter((x) => x.h < 43.5),
    );
    expect(small).toEqual([]);
    // Een tik net boven de kleine macht van v² kiest toch die macht.
    const hd = row(page).locator('.exp-handle');
    const b = (await hd.boundingBox())!;
    const hit = await page.evaluate(
      ({ x, y }) => !!document.elementFromPoint(x, y)?.closest('.exp-handle'),
      { x: b.x + b.width / 2, y: b.y + b.height / 2 - 18 },
    );
    expect(hit).toBe(true);
  });
});
