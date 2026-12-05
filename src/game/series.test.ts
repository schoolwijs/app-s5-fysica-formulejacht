import { describe, expect, it } from 'vitest';
import { mulberry32 } from '../content/draw';
import { type Theme, THEMES } from '../content/formulas';
import { template } from '../content/problems';
import { planSeries, type QueueItem, requeue } from './series';

const ALL_THEMES = THEMES.map((t) => t.id);
const noRepeats = (q: QueueItem[]) => q.every((x, i) => i === 0 || q[i - 1].id !== x.id);

describe('reeks', () => {
  it("6 vraagstukken over alle thema's: eerst level 1, elk thema in de eerste 5, nooit twee gelijke na elkaar", () => {
    for (let s = 1; s <= 20; s++) {
      const q = planSeries(ALL_THEMES, 6, [], mulberry32(s));
      expect(q.length).toBe(6);
      expect(template(q[0].id).level).toBe(1);
      expect(new Set(q.slice(0, 5).map((x) => template(x.id).theme))).toEqual(new Set(ALL_THEMES));
      expect(noRepeats(q)).toBe(true);
      expect(q.every((x) => !x.again)).toBe(true);
      // Van makkelijk naar moeilijker: het laatste is minstens zo moeilijk als het eerste.
      expect(template(q[5].id).level).toBeGreaterThanOrEqual(template(q[0].id).level);
    }
  });

  it('12 uit één thema hergebruikt sjablonen, maar nooit twee keer na elkaar', () => {
    for (const th of ALL_THEMES)
      for (let s = 1; s <= 10; s++) {
        const q = planSeries([th], 12, [], mulberry32(s));
        expect(q.length).toBe(12);
        expect(q.every((x) => template(x.id).theme === th)).toBe(true);
        expect(noRepeats(q)).toBe(true);
      }
  });

  it('nog niet gebruikte sjablonen gaan voor', () => {
    const q = planSeries(['cirkelbeweging'], 6, [], mulberry32(3));
    expect(new Set(q.map((x) => x.id)).size).toBe(6);
  });

  it('bewaarde sjablonen komen op een plaats ≥ 1 met hetzelfde thema, als again', () => {
    const stored = ['slinger', 'kist-versnelling', 'satelliet-f', 'bestaat-niet'];
    const themes: Theme[] = ['krachten', 'cirkelbeweging'];
    const q = planSeries(themes, 6, stored, mulberry32(5));
    const again = q.map((x, i) => ({ ...x, i })).filter((x) => x.again);
    // Hoogstens floor(6/3) = 2, in volgorde, enkel uit de gekozen thema's.
    expect(again.map((x) => x.id).sort()).toEqual(['kist-versnelling', 'slinger']);
    for (const x of again) {
      expect(x.i).toBeGreaterThanOrEqual(1);
      expect(template(x.id).theme).toBe(themes[x.i % 2]);
    }
    expect(noRepeats(q)).toBe(true);
  });

  it('requeue', () => {
    const q: QueueItem[] = ['a', 'b', 'c', 'd', 'e', 'f'].map((id) => ({ id, again: false }));
    expect(requeue(q, 0, 'x')[4]).toEqual({ id: 'x', again: true });
    // Nooit meteen het volgende vraagstuk: dan is er geen plaats meer (het komt de volgende keer terug).
    expect(requeue(q, 4, 'x')).toEqual(q);
    expect(requeue(q, 5, 'x')).toEqual(q);
    const withAgain = q.map((x, i) => (i === 4 ? { ...x, again: true } : x));
    const r = requeue(withAgain, 0, 'x');
    expect(r[4]).toEqual({ id: 'e', again: true });
    expect(r[3]).toEqual({ id: 'x', again: true });
    expect(q[4]).toEqual({ id: 'e', again: false }); // de invoer verandert niet
  });

  it('requeue zet een sjabloon nooit naast zichzelf, ook niet als alles terugkomt', () => {
    for (let seed = 1; seed <= 200; seed++) {
      for (const count of [4, 6, 12]) {
        let q = planSeries(['beweging', 'krachten', 'energie'], count, [], mulberry32(seed));
        // Een leerling die bij elk vraagstuk hulp nodig heeft.
        for (let pos = 0; pos < q.length; pos++) {
          const before = q;
          q = requeue(q, pos, q[pos].id);
          const i = q.findIndex((x, k) => x !== before[k]);
          if (i >= 0) expect(i, `seed ${seed}, count ${count}, pos ${pos}`).toBeGreaterThanOrEqual(pos + 2);
        }
        for (let i = 1; i < q.length; i++) expect(q[i].id, `seed ${seed}, count ${count}: ${q.map((x) => x.id).join(' ')}`).not.toBe(q[i - 1].id);
      }
    }
  });
});
