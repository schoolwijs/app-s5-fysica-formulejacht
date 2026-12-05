import { describe, expect, it } from 'vitest';
import { fmt, fmtGiven, sup } from './units';

describe('units', () => {
  it('fmt: drie beduidende cijfers, Belgische notatie', () => {
    expect(fmt(0.1)).toBe('0,100');
    expect(fmt(15.344)).toBe('15,3');
    expect(fmt(5546)).toBe('5,55 × 10³');
    expect(fmt(6.67e-11)).toBe('6,67 × 10⁻¹¹');
    expect(fmt(NaN)).toBe('?');
  });

  it('fmtGiven toont gegevens exact', () => {
    for (const [x, s] of [
      [1000, '1000'], [0.25, '0,25'], [9.81, '9,81'], [0, '0'], [0.05, '0,05'], [86164, '86164'],
      [6.77e6, '6,77 × 10⁶'], [5.97e24, '5,97 × 10²⁴'], [6.67e-11, '6,67 × 10⁻¹¹'], [3.7e8 + 14e6, '3,84 × 10⁸'],
      [0.1 + 0.2, '0,3'],
    ] as const)
      expect(fmtGiven(x)).toBe(s);
  });

  it('sup', () => {
    expect(sup(-11)).toBe('⁻¹¹');
    expect(sup('24')).toBe('²⁴');
  });
});
