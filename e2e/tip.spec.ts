import { expect, test } from '@playwright/test';
import { card, fac, followTips, hole, mouseDrag } from './helpers';

test.use({ viewport: { width: 1366, height: 550 } });
// Een lang tippad (de kist: vier formules en omvormen) duurt al gauw een halve minuut.
test.setTimeout(120_000);

test('wat oplicht staat in beeld, met nette symbolen', async ({ page }) => {
  await page.goto('/?t=boot');
  await mouseDrag(page, card(page, 'archimedes'), page.locator('#sheet'));
  // Het kaartje Zwaartekracht staat bovenaan de lijst, buiten beeld.
  await expect(card(page, 'fz')).not.toBeInViewport();
  await page.locator('#tip').click();
  await expect(card(page, 'fz')).toHaveAttribute('data-tip', 'src');
  await expect(card(page, 'fz')).toBeInViewport();
  await expect(page.locator('.tip-box')).toContainText('Sleep Zwaartekracht op het gat F');
  await expect(page.locator('.tip-box sub')).toHaveText('A');
});

test('de worp met enkel tips', async ({ page }) => {
  await page.goto('/?t=worp&seed=2');
  await followTips(page);
  await expect(page.locator('#feedback')).toContainText('Juist:');
});

test('geostationair: ∛ en Reken uit', async ({ page }) => {
  await page.goto('/?t=geostationair');
  await followTips(page, {
    beforeCompute: async () => {
      await expect(page.locator('#sheet .cbrt')).toBeVisible();
    },
  });
  await expect(page.locator('#feedback')).toContainText('Juist:');
});

test('valkuil: uitleg en Stap terug', async ({ page }) => {
  await page.goto('/?t=kist-versnelling');
  await mouseDrag(page, card(page, 'newton2'), page.locator('#sheet'));
  await mouseDrag(page, card(page, 'fz'), hole(page, 'F_res'));
  await mouseDrag(page, fac(page, 'm', 'l'), fac(page, 'm', 'r'));
  await page.locator('#compute').click();
  await expect(page.locator('.row-result.wrong')).toBeVisible();
  await expect(page.locator('#feedback')).toContainText('loodrecht op de beweging');
  await expect(page.locator('#feedback')).toContainText('Tip helpt je verder');
  await page.locator('#tip').click();
  await expect(page.locator('#undo[data-tip="src"]')).toBeVisible();
  await expect(page.locator('#feedback')).toContainText('Zet die stap terug met Stap terug.');
  await followTips(page);
  await expect(page.locator('#feedback')).toContainText('Juist:');
});

test('een overbodige regel boven een foute: de tips draaien niet rond', async ({ page }) => {
  await page.goto('/?t=kist-resultante&seed=1');
  await mouseDrag(page, card(page, 'arbeid'), page.locator('#sheet'));
  const s = (await page.locator('#sheet').boundingBox())!;
  await mouseDrag(page, card(page, 'newton2'), { x: s.x + s.width / 2, y: s.y + s.height - 24 });
  await expect(page.locator('#sheet .eq-row')).toHaveCount(2);
  await mouseDrag(page, card(page, 'wrijving'), page.locator('#sheet .eq-row').nth(1).locator('.tile.hole[data-sym="F_res"]'));
  await expect(page.locator('#sheet .eq-row').nth(1)).toContainText('μ');
  await followTips(page);
  await expect(page.locator('#feedback')).toContainText('Juist:');
});

test('na een juiste eerste zet (Tijdloze formule) leiden de tips naar het antwoord', async ({ page }) => {
  await page.goto('/?t=optrekken-a&seed=1');
  await mouseDrag(page, card(page, 'evrb-tijdloos'), page.locator('#sheet'));
  await followTips(page);
  await expect(page.locator('#feedback')).toContainText('Juist:');
});
