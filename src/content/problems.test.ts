import { describe, expect, it } from 'vitest';
import { drawProblem, mulberry32 } from './draw';
import { SKILLS, formulasFor } from './formulas';
import { GUIDE, TEMPLATES, formulasOf, template } from './problems';
import { SYMBOLS } from './symbols';

const ALL = [...TEMPLATES, GUIDE];

describe('sjablonen', () => {
  it('111 sjablonen met unieke ids; elke vaardigheid ≥ 5; niveaus 1–4 komen voor; GUIDE heeft id boot', () => {
    expect(TEMPLATES.length).toBe(111);
    expect(new Set(ALL.map((t) => t.id)).size).toBe(112);
    for (const sk of SKILLS) expect(TEMPLATES.filter((t) => t.theme === sk.id).length, sk.id).toBeGreaterThanOrEqual(5);
    // Elk nieuw onderwerp heeft vraagstukken van meer dan één niveau.
    for (const sk of ['coulomb', 'elektromagnetisme', 'golven'])
      expect(new Set(TEMPLATES.filter((t) => t.theme === sk).map((t) => t.level)).size, sk).toBeGreaterThan(1);
    expect(TEMPLATES.filter((t) => t.theme === 'energie' && t.givens.some((g) => g.sym === 'c')).length).toBe(4);
    expect(new Set(TEMPLATES.map((t) => t.level))).toEqual(new Set([1, 2, 3, 4]));
    expect(GUIDE.id).toBe('boot');
    expect(GUIDE.theme).toBe('drijven');
    expect(template('boot')).toBe(GUIDE);
    expect(template('fietser').asked).toBe('v');
    expect(() => template('bestaat-niet')).toThrow();
  });

  it('formulasOf: de formules van het onderwerp van het sjabloon; de boot krijgt er de Archimedeskracht bij', () => {
    expect(formulasOf(template('kar'))).toEqual(formulasFor(['kracht-beweging']));
    expect(formulasOf(template('aarde-maan'))).toEqual(formulasFor(['gravitatie']));
    expect(formulasOf(template('arbeid'))).toEqual(formulasFor(['energie']));
    expect(formulasOf(GUIDE)).toEqual(formulasFor(['kracht-beweging'])); // de Archimedeskracht hoort bij statica
  });

  it('gegevens en gevraagde zijn symbolen; het gevraagde is geen gegeven; elke {plaats} in de tekst is een gegeven', () => {
    for (const t of ALL) {
      for (const g of t.givens) expect(g.sym in SYMBOLS, `${t.id}: ${g.sym}`).toBe(true);
      expect(t.asked in SYMBOLS, t.id).toBe(true);
      expect(t.givens.some((g) => g.sym === t.asked), t.id).toBe(false);
      const syms = new Set(t.givens.map((g) => g.sym));
      for (const [, s] of t.text.matchAll(/\{(\w+)\}/g)) expect(syms.has(s), `${t.id}: {${s}}`).toBe(true);
      expect(t.askedLabel).toMatch(/^[a-zà-ÿ]/);
      for (const g of t.givens) expect(g.max).toBeGreaterThanOrEqual(g.min);
    }
  });

  it('50 trekkingen per sjabloon: binnen het bereik en op de stap; truth bevat elk gegeven ongewijzigd en het gevraagde; alle waarden zijn eindig; het gevraagde is > 0; elke sleutel van truth staat in SYMBOLS', () => {
    const rnd = mulberry32(7);
    for (const t of ALL)
      for (let i = 0; i < 50; i++) {
        const d = drawProblem(t, rnd);
        for (const g of t.givens) {
          const x = d.values[g.sym];
          expect(x, `${t.id}.${g.sym}`).toBeGreaterThanOrEqual(g.min);
          expect(x, `${t.id}.${g.sym}`).toBeLessThanOrEqual(g.max);
          if (g.max > g.min) {
            const k = (x - g.min) / g.step;
            expect(Math.abs(k - Math.round(k)), `${t.id}.${g.sym} op de stap`).toBeLessThan(1e-6);
          }
          expect(d.truth[g.sym]).toBe(x);
        }
        expect(Object.keys(d.values).sort()).toEqual(t.givens.map((g) => g.sym).sort());
        for (const [k, x] of Object.entries(d.truth)) {
          expect(k in SYMBOLS, `${t.id}: ${k}`).toBe(true);
          expect(Number.isFinite(x), `${t.id}: ${k} = ${x}`).toBe(true);
        }
        expect(d.truth[t.asked], `${t.id}: gevraagde`).toBeGreaterThan(0);
      }
  });

  it('drawProblem vult de tekst in', () => {
    const d = drawProblem(GUIDE, mulberry32(1));
    expect(d.text).toContain('100 kg');
    expect(d.text).toContain('1000 kg/m³');
    expect(d.text).not.toMatch(/\{/);
    const a = mulberry32(1);
    const b = mulberry32(1);
    const xs = [a(), a(), a()];
    expect([b(), b(), b()]).toEqual(xs);
    for (const x of xs) expect(x >= 0 && x < 1).toBe(true);
    // Een lege eenheid krijgt geen spatie.
    const kist = drawProblem(template('kist-resultante'), mulberry32(3));
    expect(kist.text).toMatch(/is 0,\d+\./);
    expect(kist.t).toBe(template('kist-resultante'));
  });
});
