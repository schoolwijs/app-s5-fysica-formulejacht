import { describe, expect, it } from 'vitest';
import { atomsOf, isConst, parseEq } from '../engine/expr';
import { sideDim } from '../engine/evaluate';
import { FORMULAS, THEMES, formula } from './formulas';
import { SYMBOLS, dimOf, plainSymbol } from './symbols';

let n = 0;
const mk = () => `t${n++}`;

describe('formules en symbolen', () => {
  it('elke formule leest in, gebruikt enkel gekende symbolen en is dimensioneel consistent', () => {
    for (const f of FORMULAS) {
      const eq = parseEq(f.src, mk);
      for (const a of atomsOf([...eq.l, ...eq.r])) expect(isConst(a.atom) || a.atom in SYMBOLS, `${f.id}: ${a.atom}`).toBe(true);
      expect(sideDim(eq.l), f.id).not.toBeNull();
      expect(sideDim(eq.l), f.id).toEqual(sideDim(eq.r));
    }
  });

  it('26 formules, unieke ids, elke groep bestaat', () => {
    expect(FORMULAS.length).toBe(26);
    expect(new Set(FORMULAS.map((f) => f.id)).size).toBe(26);
    const groups = new Set([...THEMES.map((t) => t.id), 'drijven']);
    for (const f of FORMULAS) expect(groups.has(f.group), f.id).toBe(true);
    expect(formula('ep').src).toBe('E_p = m*g*h');
    expect(() => formula('bestaat-niet')).toThrow();
    expect(THEMES.map((t) => t.code)).toEqual(['11.01.07', '11.01.06', '11.01.08', '11.01.13', '11.01.03']);
  });

  it('symbolen: weergave en dimensie', () => {
    expect(plainSymbol('Dt')).toBe('Δt');
    expect(plainSymbol('v0')).toBe('v₀');
    expect(plainSymbol('F_res')).toBe('F_res');
    expect(plainSymbol('rho')).toBe('ρ');
    expect(plainSymbol('pi')).toBe('π');
    expect(plainSymbol('#2')).toBe('2');
    expect(dimOf('#2')).toEqual([0, 0, 0]);
    expect(dimOf('pi')).toEqual([0, 0, 0]);
    expect(dimOf('F_A')).toEqual([1, 1, -2]);
    expect(SYMBOLS.omega.unit).toBe('rad/s');
    expect(SYMBOLS.mu.unit).toBe('');
  });
});
