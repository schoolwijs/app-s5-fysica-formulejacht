import { describe, expect, it } from 'vitest';
import { mulberry32 } from '../content/draw';
import { CATEGORIES, type CategoryId, categoryOf, SKILLS } from '../content/formulas';
import { template } from '../content/problems';
import { planSeries, type QueueItem, requeue } from './series';

const ALL_CATS = CATEGORIES.map((c) => c.id);
const noRepeats = (q: QueueItem[]) => q.every((x, i) => i === 0 || q[i - 1].id !== x.id);
const catOf = (x: QueueItem) => categoryOf(template(x.id).theme);
const skillOf = (x: QueueItem) => template(x.id).theme;

describe('reeks', () => {
  it('evenveel vraagstukken als onderwerpen: eerst niveau 1, elk onderwerp één keer, nooit twee gelijke na elkaar', () => {
    const n = ALL_CATS.length;
    for (let s = 1; s <= 20; s++) {
      const q = planSeries(ALL_CATS, n, [], mulberry32(s));
      expect(q.length).toBe(n);
      expect(template(q[0].id).level).toBe(1);
      // Elk onderwerp één keer, om beurten in vaste volgorde (vanaf een willekeurig onderwerp).
      expect([...q.map(catOf)].sort()).toEqual([...ALL_CATS].sort());
      const i0 = ALL_CATS.indexOf(catOf(q[0]));
      expect(q.map(catOf)).toEqual(ALL_CATS.map((_, i) => ALL_CATS[(i0 + i) % n]));
      expect(noRepeats(q)).toBe(true);
      expect(q.every((x) => !x.again)).toBe(true);
      // Van makkelijk naar moeilijker: het laatste is minstens zo moeilijk als het eerste.
      expect(template(q[n - 1].id).level).toBeGreaterThanOrEqual(template(q[0].id).level);
    }
  });

  it('12 uit één onderwerp blijven in dat onderwerp, nooit twee keer na elkaar', () => {
    for (const c of ALL_CATS)
      for (let s = 1; s <= 10; s++) {
        const q = planSeries([c], 12, [], mulberry32(s));
        expect(q.length).toBe(12);
        expect(q.every((x) => catOf(x) === c), c).toBe(true);
        expect(noRepeats(q)).toBe(true);
      }
  });

  it('Kracht en beweging: de vaardigheden om beurten, ook tussen andere onderwerpen', () => {
    for (let s = 1; s <= 20; s++) {
      expect(new Set(planSeries(['kracht-beweging'], 6, [], mulberry32(s)).slice(0, 3).map(skillOf)).size).toBe(3);
      const q = planSeries(['kracht-beweging', 'golven'], 6, [], mulberry32(s));
      const kb = q.filter((x) => catOf(x) === 'kracht-beweging').map(skillOf);
      expect(kb).toHaveLength(3);
      expect(new Set(kb).size).toBe(3);
    }
  });

  it('over veel reeksen met alle onderwerpen: elke vaardigheid komt aan bod, en een onderwerp zit niet vast op één niveau', () => {
    const skills = new Set<string>();
    const levels = new Map<string, Set<number>>();
    const golven = new Set<string>();
    const in4 = new Set<string>();
    for (let s = 1; s <= 60; s++) {
      for (const x of planSeries(ALL_CATS, 6, [], mulberry32(s))) {
        skills.add(skillOf(x));
        if (!levels.has(catOf(x))) levels.set(catOf(x), new Set());
        levels.get(catOf(x))!.add(template(x.id).level);
        if (catOf(x) === 'golven') golven.add(x.id);
      }
      for (const x of planSeries(ALL_CATS, 4, [], mulberry32(s))) in4.add(catOf(x));
    }
    expect([...skills].sort()).toEqual(SKILLS.map((x) => x.id).sort());
    for (const c of ALL_CATS) expect(levels.get(c)!.size, c).toBeGreaterThan(1);
    expect(golven.size).toBeGreaterThan(1);
    expect([...in4].sort()).toEqual([...ALL_CATS].sort());
  });

  it('nog niet gebruikte sjablonen gaan voor', () => {
    expect(new Set(planSeries(['golven'], 5, [], mulberry32(3)).map((x) => x.id)).size).toBe(5);
    expect(new Set(planSeries(['coulomb'], 8, [], mulberry32(3)).map((x) => x.id)).size).toBe(8);
  });

  it('bewaarde sjablonen komen op een plaats ≥ 1 met dezelfde vaardigheid, als again', () => {
    const stored = ['slinger', 'kist-versnelling', 'satelliet-f', 'bestaat-niet'];
    const cats: CategoryId[] = ['kracht-beweging', 'coulomb'];
    const seen = new Set<string>();
    for (let s = 1; s <= 10; s++) {
      const q = planSeries(cats, 6, stored, mulberry32(s));
      // Hoogstens floor(6/3) = 2, enkel uit de gekozen onderwerpen, nooit als eerste
      // (staat de enige plaats met die vaardigheid vooraan, dan komt het de volgende keer terug).
      const again = q.map((x, i) => ({ ...x, i })).filter((x) => x.again);
      // Is er een plaats ≥ 1 met de vaardigheid van een bewaard sjabloon, dan komt het terug.
      for (const id of ['kist-versnelling', 'slinger']) {
        const sk = template(id).theme;
        if (q.some((x, i) => i >= 1 && skillOf(x) === sk)) expect(again.map((x) => x.id), `${s}: ${id}`).toContain(id);
      }
      for (const x of again) {
        expect(['kist-versnelling', 'slinger']).toContain(x.id);
        expect(x.i).toBeGreaterThanOrEqual(1);
        seen.add(x.id);
      }
      // De onderwerpen wisselen nog altijd af.
      expect(q.every((x, i) => i === 0 || catOf(x) !== catOf(q[i - 1]))).toBe(true);
      expect(noRepeats(q)).toBe(true);
    }
    expect([...seen].sort()).toEqual(['kist-versnelling', 'slinger']);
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

  it('requeue duwt geen gekozen onderwerp uit de reeks: het vervangt enkel een vraagstuk van een onderwerp dat nog eens voorkomt', () => {
    const q: QueueItem[] = ['fietser', 'twee-ladingen', 'kar', 'stemvork', 'kernsplijting', 'slee'].map((id) => ({ id, again: false }));
    // Plaats 4 (het enige energie-vraagstuk) en 3 (golven) blijven; plaats 2 (Kracht en beweging, nog 2 keer) wijkt.
    const r = requeue(q, 0, 'fietser');
    expect(r[2]).toEqual({ id: 'fietser', again: true });
    expect(r.map((x) => x.id)).toEqual(['fietser', 'twee-ladingen', 'fietser', 'stemvork', 'kernsplijting', 'slee']);
    // Elk onderwerp één keer: geen plaats vrij, het komt de volgende keer terug.
    const one: QueueItem[] = ['fietser', 'aarde-maan', 'arbeid', 'twee-ladingen', 'stroomdraad', 'stemvork'].map((id) => ({ id, again: false }));
    expect(requeue(one, 0, 'fietser')).toEqual(one);
  });

  it('requeue zet een sjabloon nooit naast zichzelf, ook niet als alles terugkomt', () => {
    for (let seed = 1; seed <= 200; seed++) {
      for (const count of [4, 6, 12]) {
        let q = planSeries(['kracht-beweging', 'energie'], count, [], mulberry32(seed));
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
