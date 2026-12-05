import { describe, expect, it } from 'vitest';
import { analyze, buildSheet, evaluateMono, fmt, isolate, type SheetState, unitOf } from './algebra';
import { FORMULAS, PROBLEMS } from './model';

const srcOf = (id: string) => FORMULAS.find((f) => f.id === id)!.src;

function play(problemId: string, base: string, steps: [string, string][]) {
  const p = PROBLEMS.find((x) => x.id === problemId)!;
  const values = Object.fromEntries(p.givens.map((g) => [g.sym, g.value]));
  const isLocked = (s: string) => s in values || s === 'pi';
  const state: SheetState = { base, steps: steps.map(([formula, target], i) => ({ id: i + 1, formula, target })) };
  const { eq, steps: kept } = buildSheet(state, srcOf, isLocked);
  const a = analyze(eq!, isLocked);
  return { p, values, a, kept };
}

describe('mockup-rekenmotor', () => {
  it('de boot: g valt weg, V = m/ρ', () => {
    const { p, values, a } = play('boot', 'archimedes', [
      ['drijven', 'F_A'],
      ['fz', 'F_z'],
    ]);
    expect(a.unknowns).toEqual(['V']);
    expect(a.cancelled).toContain('g');
    const r = evaluateMono(isolate(a.mono, 'V')!, values);
    expect(r.value).toBeCloseTo(p.answer(values), 6);
    expect(unitOf(r.dim)).toBe('m³');
  });

  it('de vallende bal: m valt weg, v = √(2gh)', () => {
    const { p, values, a } = play('bal', 'ek', [
      ['behoud', 'E_k'],
      ['ep', 'E_p'],
    ]);
    expect(a.unknowns).toEqual(['v']);
    expect(a.cancelled).toContain('m');
    const r = evaluateMono(isolate(a.mono, 'v')!, values);
    expect(r.value).toBeCloseTo(p.answer(values), 6);
    expect(unitOf(r.dim)).toBe('m/s');
  });

  it('de satelliet: juiste weg geeft T, de val via "aan het aardoppervlak" geeft een fout antwoord', () => {
    const good = play('satelliet', 'baansnelheid', [
      ['fc', 'v'],
      ['cirkelgrav', 'F_c'],
      ['gravitatiewet', 'F_g'],
    ]);
    expect(good.a.unknowns).toEqual(['T']);
    const t = evaluateMono(isolate(good.a.mono, 'T')!, good.values);
    expect(t.value).toBeCloseTo(good.p.answer(good.values), 3);
    expect(unitOf(t.dim)).toBe('s');

    const trap = play('satelliet', 'baansnelheid', [
      ['fc', 'v'],
      ['cirkelgrav', 'F_c'],
      ['oppervlak', 'F_g'],
      ['fz', 'F_z'],
    ]);
    expect(trap.a.unknowns).toEqual(['T']);
    const wrong = evaluateMono(isolate(trap.a.mono, 'T')!, trap.values).value;
    expect(Math.abs(wrong / trap.p.answer(trap.values) - 1)).toBeGreaterThan(0.01);
  });

  it('een blokje eruit halen laat de geneste stappen mee verdwijnen', () => {
    const { kept } = play('boot', 'archimedes', [
      ['drijven', 'F_A'],
      ['fz', 'F_z'],
    ]);
    expect(kept.length).toBe(2);
    const p = PROBLEMS[0];
    const values = Object.fromEntries(p.givens.map((g) => [g.sym, g.value]));
    const isLocked = (s: string) => s in values || s === 'pi';
    const res = buildSheet({ base: 'archimedes', steps: [{ id: 2, formula: 'fz', target: 'F_z' }] }, srcOf, isLocked);
    expect(res.steps).toEqual([]);
  });

  it('getallen in Belgische notatie', () => {
    expect(fmt(0.1)).toBe('0,100');
    expect(fmt(15.344)).toBe('15,3');
    expect(fmt(5546)).toBe('5,55 × 10³');
    expect(fmt(6.67e-11)).toBe('6,67 × 10⁻¹¹');
  });
});
