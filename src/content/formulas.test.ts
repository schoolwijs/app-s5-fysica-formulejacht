import { describe, expect, it } from 'vitest';
import { atomsOf, isConst, parseEq } from '../engine/expr';
import { atomValue, sideDim } from '../engine/evaluate';
import { CATEGORIES, FORMULAS, SKILLS, categoryOf, formula, formulasFor, listFor } from './formulas';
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

  it('72 formules, unieke ids, elke groep is een vaardigheid', () => {
    expect(FORMULAS.length).toBe(72);
    expect(new Set(FORMULAS.map((f) => f.id)).size).toBe(72);
    const groups = new Set(SKILLS.map((t) => t.id));
    for (const f of FORMULAS) expect(groups.has(f.group), f.id).toBe(true);
    expect(formula('ep').src).toBe('E_p = m*g*h');
    expect(formula('einstein').src).toBe('E = m*c^2');
    expect(() => formula('bestaat-niet')).toThrow();
  });

  it('namen volgen AGENTS.md: uniek, de grootheid eerst, een eigennaam tussen haakjes met een kleine letter', () => {
    const names = FORMULAS.map((f) => f.name);
    expect(new Set(names).size).toBe(names.length);
    for (const name of names) {
      expect(name, name).toMatch(/^[A-ZÀ-Ý]/);
      expect(name, name).not.toMatch(/^(Wet|Tweede wet|Formule) /);
      for (const [, inner] of name.matchAll(/\(([^)]*)\)/g)) expect(inner, name).toMatch(/^[a-zà-ÿ]/);
    }
    expect(formula('hooke').name).toBe('Veerkracht (wet van Hooke)');
  });

  it('9 onderwerpen en 14 vaardigheden; elke vaardigheid heeft een specifieke eindterm en 06.36 (formularium)', () => {
    expect(CATEGORIES.map((c) => c.id)).toEqual(['kracht-beweging', 'gravitatie', 'energie', 'warmte', 'coulomb', 'kringen', 'elektromagnetisme', 'golven', 'kernfysica']);
    expect(CATEGORIES.map((c) => c.label)).toEqual(['Kracht en beweging', 'Gravitatie', 'Energie', 'Warmte en gassen', 'Coulomb', 'Elektrische kringen', 'Elektromagnetisme', 'Trillingen en golven', 'Kernfysica']);
    expect(SKILLS.map((s) => [s.id, s.category, s.goals])).toEqual([
      ['beweging', 'kracht-beweging', ['so3:11-01-07', 'so3:doorstroom-06-36']],
      ['krachten', 'kracht-beweging', ['so3:11-01-06', 'so3:doorstroom-06-36']],
      ['cirkelbeweging', 'kracht-beweging', ['so3:11-01-08', 'so3:doorstroom-06-36']],
      ['statica', 'kracht-beweging', ['so3:11-01-05', 'so3:doorstroom-06-36']],
      ['gravitatie', 'gravitatie', ['so3:11-01-13', 'so3:doorstroom-06-36']],
      ['energie', 'energie', ['so3:11-01-03', 'so3:doorstroom-06-36']],
      ['gassen', 'warmte', ['so3:11-01-01', 'so3:doorstroom-06-36']],
      ['warmte', 'warmte', ['so3:11-01-02', 'so3:doorstroom-06-36']],
      ['coulomb', 'coulomb', ['so3:11-01-09', 'so3:doorstroom-06-36']],
      ['kringen', 'kringen', ['so3:11-01-10', 'so3:doorstroom-06-36']],
      ['elektromagnetisme', 'elektromagnetisme', ['so3:11-01-11', 'so3:11-01-12', 'so3:doorstroom-06-36']],
      ['trillingen', 'golven', ['so3:11-01-16', 'so3:doorstroom-06-36']],
      ['golven', 'golven', ['so3:11-01-17', 'so3:doorstroom-06-36']],
      ['radioactiviteit', 'kernfysica', ['so3:11-01-20', 'so3:doorstroom-06-36']],
    ]);
    for (const c of CATEGORIES) expect(c.about.length, c.id).toBeGreaterThan(0);
    expect(categoryOf('cirkelbeweging')).toBe('kracht-beweging');
    expect(categoryOf('golven')).toBe('golven');
  });

  it('formulasFor: eigen formules van elk gekozen onderwerp, dan de geleende, elk één keer', () => {
    expect(formulasFor(['golven'])).toEqual([
      ...['periode-veer', 'periode-slinger', 'vmax', 'amax', 'golf', 'golfgetal', 'intensiteit', 'intensiteit-bol'],
      ...['frequentie', 'erb', 'hoeksnelheid', 'hooke', 'fz'],
    ]);
    expect(formulasFor(['energie'])).toEqual(['ek', 'ep', 'eel', 'arbeid', 'vermogen', 'vermogen-v', 'einstein', 'rendement', 'fz', 'wrijving', 'hooke']);
    const kb = formulasFor(['kracht-beweging']);
    expect(kb).toHaveLength(20);
    expect(kb).toContain('archimedes'); // statica
    const two = formulasFor(['golven', 'kracht-beweging']);
    expect(new Set(two).size).toBe(two.length);
    expect(two.slice(0, 20)).toEqual(kb); // in de volgorde van de onderwerpen, niet van de keuze
    for (const c of CATEGORIES) for (const id of formulasFor([c.id])) expect(() => formula(id), `${c.id}: ${id}`).not.toThrow();
    // Elke formule hoort bij minstens één onderwerp.
    const all = new Set(formulasFor(CATEGORIES.map((c) => c.id)));
    for (const f of FORMULAS) expect(all.has(f.id), f.id).toBe(true);
  });

  it('extra formules (de boot): achteraan, onder hun eigen kop', () => {
    expect(formulasFor(['golven'], ['archimedes'])).toEqual([...formulasFor(['golven']), 'archimedes']);
    expect(formulasFor(['kracht-beweging'], ['erb'])).toEqual(formulasFor(['kracht-beweging']));
    expect(listFor(['kracht-beweging'], ['archimedes']).map((g) => g.label)).toEqual(['Kracht en beweging']);
    const l = listFor(['golven'], ['archimedes']);
    expect(l.map((g) => g.label)).toEqual(['Trillingen en golven', 'Statica']);
    expect(l[1].formulas.map((f) => f.id)).toEqual(['archimedes']);
    expect(listFor(['kracht-beweging'], ['erb']).map((g) => g.label)).toEqual(['Kracht en beweging']);
  });

  it('listFor: een kop per onderwerp, elke formule één keer', () => {
    const l = listFor(['coulomb', 'kracht-beweging']);
    expect(l.map((g) => g.id)).toEqual(['kracht-beweging', 'coulomb']);
    expect(l.map((g) => g.label)).toEqual(['Kracht en beweging', 'Coulomb']);
    // F_res = m·a staat bij Kracht en beweging, niet nog eens bij Coulomb.
    expect(l[0].formulas.map((f) => f.id)).toContain('newton2');
    expect(l[1].formulas.map((f) => f.id)).not.toContain('newton2');
    expect(l[1].formulas.map((f) => f.id)).toContain('coulomb');
  });

  it('symbolen: weergave en dimensie', () => {
    expect(plainSymbol('Dt')).toBe('Δt');
    expect(plainSymbol('v0')).toBe('v₀');
    expect(plainSymbol('F_res')).toBe('F_res');
    expect(plainSymbol('rho')).toBe('ρ');
    expect(plainSymbol('pi')).toBe('π');
    expect(plainSymbol('#2')).toBe('2');
    expect(plainSymbol('ln2')).toBe('ln 2');
    expect(isConst('ln2')).toBe(true);
    expect(atomValue('ln2', {})).toBeCloseTo(0.6931, 4);
    expect(dimOf('ln2')).toEqual([0, 0, 0, 0, 0, 0]);
    expect(dimOf('#2')).toEqual([0, 0, 0, 0, 0, 0]);
    expect(dimOf('pi')).toEqual([0, 0, 0, 0, 0, 0]);
    expect(dimOf('F_A')).toEqual([1, 1, -2, 0, 0, 0]);
    expect(dimOf('q')).toEqual([0, 0, 1, 1, 0, 0]); // C = A·s
    expect(dimOf('U')).toEqual([1, 2, -3, -1, 0, 0]); // V
    expect(dimOf('B')).toEqual([1, 0, -2, -1, 0, 0]); // T
    expect(dimOf('kC')).not.toEqual(dimOf('k'));
    expect(dimOf('Eveld')).not.toEqual(dimOf('E'));
    expect(plainSymbol('kC')).toBe('k');
    expect(plainSymbol('Eveld')).toBe('E');
    expect(plainSymbol('mu0')).toBe('μ₀');
    expect(plainSymbol('q1')).toBe('q₁');
    expect(plainSymbol('lambda')).toBe('λ');
    expect(plainSymbol('DPhi')).toBe('ΔΦ');
    expect(plainSymbol('l')).toBe('ℓ');
    expect(plainSymbol('eps')).toBe('ε');
    expect(SYMBOLS.Eveld.unit).toBe('N/C');
    expect(SYMBOLS.kC.unit).toBe('N·m²/C²');
    expect(SYMBOLS.omega.unit).toBe('rad/s');
    expect(SYMBOLS.mu.unit).toBe('');
  });
});
