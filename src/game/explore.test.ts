import { describe, expect, it } from 'vitest';
import { mulberry32 } from '../content/draw';
import { SKILLS } from '../content/formulas';
import { TEMPLATES } from '../content/problems';
import { exploreLevels, exploreOffer, exploreSkills, levelFor, readChoice, templateFor, templatesFor, TOON } from './explore';

// Alles komt uit de inhoud: deze tests lezen SKILLS en TEMPLATES, zodat ze ook met nieuwe vaardigheden kloppen.
const series = TEMPLATES.filter((t) => t.theme !== 'drijven');
const levelsOf = (skill: string) => [...new Set(series.filter((t) => t.theme === skill).map((t) => t.level as number))];

describe('Verkennen', () => {
  it('het aanbod volgt de regels van de speler (llms.txt 3.7)', () => {
    for (const now of [{}, { skill: exploreSkills()[0].id, level: 2, toon: 'tip' as const }]) {
      const o = exploreOffer(now);
      expect(o.dimensions.length).toBeGreaterThanOrEqual(1);
      expect(o.dimensions.length).toBeLessThanOrEqual(6);
      expect(o.again!.length).toBeLessThanOrEqual(40);
      for (const d of o.dimensions) {
        expect(d.id).toMatch(/^[A-Za-z0-9_-]{1,32}$/);
        expect(d.label.length).toBeLessThanOrEqual(40);
        expect(d.options.length).toBeGreaterThanOrEqual(1);
        expect(d.options.length).toBeLessThanOrEqual(50);
        for (const x of d.options) {
          expect(x.label.length, x.label).toBeLessThanOrEqual(40);
          if (typeof x.value === 'string') expect(x.value.length).toBeLessThanOrEqual(60);
          else expect(Number.isFinite(x.value)).toBe(true);
        }
        if (d.value !== undefined) expect(d.options.map((x) => x.value)).toContain(d.value);
      }
    }
  });

  it('elke vaardigheid met een vraagstuk, elk niveau dat bestaat, en wat de app kan tonen', () => {
    const [skill, niveau, toon] = exploreOffer({}).dimensions;
    expect(skill.id).toBe('skill');
    expect(skill.options).toEqual(SKILLS.filter((s) => series.some((t) => t.theme === s.id)).map((s) => ({ value: s.id, label: s.label })));
    expect(niveau.id).toBe('niveau');
    expect(niveau.options.map((x) => x.value)).toEqual([...new Set(series.map((t) => t.level as number))].sort());
    expect(toon.id).toBe('toon');
    expect(toon.options.map((x) => x.value)).toEqual(['voorbeeld', 'vraagstuk', 'tip', 'opgelost']);
    expect(exploreLevels()).toEqual(niveau.options.map((x) => x.value));
    expect(TOON).toEqual(toon.options.map((x) => x.value));
  });

  it('value: wat de app nu toont; op het keuzescherm niets', () => {
    expect(exploreOffer({}).dimensions.map((d) => d.value)).toEqual([undefined, undefined, undefined]);
    expect(exploreOffer({}).dimensions.every((d) => !('value' in d))).toBe(true);
    const o = exploreOffer({ skill: 'golven', level: 2, toon: 'opgelost' });
    expect(o.dimensions.map((d) => d.value)).toEqual(['golven', 2, 'opgelost']);
    expect(o.again).toBe('Ander vraagstuk');
  });

  it('een niveau dat de vaardigheid niet heeft: het dichtste dat bestaat (bij gelijke afstand het laagste)', () => {
    for (const s of exploreSkills()) {
      const have = levelsOf(s.id);
      for (const want of [0, 1, 2, 3, 4, 5]) {
        const got = levelFor(s.id, want);
        expect(have).toContain(got);
        const best = Math.min(...have.map((l) => Math.abs(l - want)));
        expect(Math.abs(got - want)).toBe(best);
        expect(got).toBe(Math.min(...have.filter((l) => Math.abs(l - want) === best)));
        if (have.includes(want)) expect(got).toBe(want);
        const ts = templatesFor(s.id, want);
        expect(ts.length).toBeGreaterThan(0);
        for (const t of ts) expect([t.theme, t.level]).toEqual([s.id, got]);
      }
    }
  });

  it('Ander vraagstuk: een ander sjabloon als er meer zijn, anders hetzelfde', () => {
    const rnd = mulberry32(7);
    for (const s of exploreSkills())
      for (const l of levelsOf(s.id)) {
        const ts = templatesFor(s.id, l);
        for (const t of ts) {
          const next = templateFor(s.id, l, rnd, t.id);
          if (ts.length > 1) expect(next.id).not.toBe(t.id);
          else expect(next.id).toBe(t.id);
          expect(ts).toContain(next);
        }
      }
  });

  it('een keuze lezen: een ontbrekende of onbekende waarde houdt wat er staat', () => {
    const now = { skill: 'golven' as const, level: 2, toon: 'tip' as const };
    expect(readChoice({ values: { skill: 'coulomb', niveau: 3, toon: 'opgelost' }, again: false }, now)).toEqual({
      skill: 'coulomb', level: 3, toon: 'opgelost',
    });
    expect(readChoice({ values: { skill: 'onzin', toon: 'onzin' }, again: false }, now)).toEqual(now);
    expect(readChoice({ values: { niveau: '4' }, again: false }, now)).toEqual({ ...now, level: 4 });
    expect(readChoice({ values: {}, again: false }, {})).toEqual({ skill: exploreSkills()[0].id, level: exploreLevels()[0], toon: 'vraagstuk' });
  });
});
