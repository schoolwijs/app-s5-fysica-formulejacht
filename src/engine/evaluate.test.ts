import { describe, expect, it } from 'vitest';
import { close, evalTerms, headAtom, holds, isKnown, readySide, rowResult, sideDim, unknownsIn } from './evaluate';
import { parseEq } from './expr';

let n = 0;
const mk = () => `t${n++}`;

describe('evaluate', () => {
  it('holds: een juiste regel met haakjes die op 0 uitkomen, blijft juist (afrondingsfouten)', () => {
    let n = 0;
    const eq = parseEq('(a*Dt^2/2 - Dx)/Dt = 0 - v0', () => `h${n++}`);
    let x = 0.37;
    for (let i = 0; i < 200; i++) {
      x = (x * 9301 + 49297) % 233280 / 233280;
      const a = 0.5 + x * 9;
      const Dt = 1 + ((x * 7919) % 1) * 40;
      const truth = { a, Dt, Dx: (a * Dt * Dt) / 2, v0: 0 };
      expect(holds(eq, truth), JSON.stringify(truth)).toBe(true);
    }
  });

  it('rekent sommen, producten en groepen uit', () => {
    expect(evalTerms(parseEq('Dx = v0*Dt + a*Dt^2/2', mk).r, { v0: 2, Dt: 3, a: 4 })).toBe(24);
    expect(evalTerms(parseEq('x = (a+b)^2*c', mk).r, { a: 1, b: 2, c: 3 })).toBe(27);
    expect(evalTerms(parseEq('x = v - v0', mk).r, { v: 5, v0: 7 })).toBe(-2);
    expect(evalTerms(parseEq('x = 2*pi', mk).r, {})).toBeCloseTo(2 * Math.PI, 12);
    expect(evalTerms([], {})).toBe(0);
    expect(evalTerms(parseEq('x = y', mk).r, {})).toBeNaN();
  });

  it('somt onbekenden op in leesvolgorde', () => {
    expect(unknownsIn(parseEq('F_c = m*v^2/r', mk), { r: 1 })).toEqual(['F_c', 'm', 'v']);
    expect(unknownsIn(parseEq('E_k = m*(v0 + a*Dt)^2/2', mk), { v0: 1 })).toEqual(['E_k', 'm', 'a', 'Dt']);
    expect(isKnown('pi', {})).toBe(true);
    expect(isKnown('#2', {})).toBe(true);
    expect(isKnown('m', { m: 1 })).toBe(true);
    expect(isKnown('m', {})).toBe(false);
  });

  it('herkent een kop', () => {
    expect(headAtom(parseEq('v = Dx/Dt', mk), 'l')).toBe('v');
    expect(headAtom(parseEq('v = Dx/Dt', mk), 'r')).toBeNull();
    for (const src of ['2*v = x', 'v^2 = x', '-v = x', 'pi = x', 'v + a = x']) expect(headAtom(parseEq(src, mk), 'l')).toBeNull();
  });

  it('readySide en rowResult', () => {
    const values = { m: 100, rho: 1000 };
    const eq = parseEq('m/rho = V', mk);
    expect(readySide(eq, values)).toBe('r');
    expect(rowResult(eq, values)).toBeNull();
    const swapped = { ...eq, l: eq.r, r: eq.l };
    expect(readySide(swapped, values)).toBe('l');
    expect(rowResult(swapped, values)).toEqual({ atom: 'V', value: 0.1 });
    expect(readySide(parseEq('V = m/rho', mk), { m: 100 })).toBeNull();
    // Een gekende kop is geen uitkomst.
    expect(readySide(parseEq('m = rho*V', mk), { m: 1, rho: 1, V: 1 })).toBeNull();
  });

  it('holds', () => {
    const eq = parseEq('F_z = m*g', mk);
    expect(holds(eq, { F_z: 981, m: 100, g: 9.81 })).toBe(true);
    expect(holds(eq, { F_z: 900, m: 100, g: 9.81 })).toBe(false);
    expect(holds(eq, { m: 100, g: 9.81 })).toBeNull();
    expect(holds(parseEq('0 = 0', mk), {})).toBe(true);
    expect(holds(parseEq('x = (y)^0.5', mk), { x: 1, y: -1 })).toBe(false);
    // Een kant die tot 0 wegvalt: afrondingsfouten tellen niet als fout.
    expect(holds(parseEq('0 = F_m - F_w - F_res', mk), { F_m: 0.3, F_w: 0.1, F_res: 0.2 })).toBe(true);
    expect(holds(parseEq('0 = F_m - F_w - F_res', mk), { F_m: 0.3, F_w: 0.1, F_res: 0.1 })).toBe(false);
  });

  it('close', () => {
    expect(close(100.5, 100)).toBe(true);
    expect(close(102, 100)).toBe(false);
    expect(close(NaN, 1)).toBe(false);
    expect(close(0, 0)).toBe(true);
    expect(close(1.0000001, 1, 1e-6)).toBe(true);
  });

  it('sideDim', () => {
    expect(sideDim(parseEq('x = v0*Dt + a*Dt^2/2', mk).r)).toEqual([0, 1, 0, 0, 0, 0]);
    expect(sideDim(parseEq('x = v + Dt', mk).r)).toBeNull();
    expect(sideDim([])).toBeNull();
    expect(sideDim(parseEq('x = (v0 + a*Dt)^2', mk).r)).toEqual([0, 2, -2, 0, 0, 0]);
  });
});
