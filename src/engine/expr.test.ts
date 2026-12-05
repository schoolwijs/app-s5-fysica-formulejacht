import { describe, expect, it } from 'vitest';
import { type Atom, atomsOf, type Eq, type Factor, type Group, locate, normalize, parseEq, shape, type Term } from './expr';

let n = 0;
const mk = () => `t${n++}`;

const A = (atom: string, exp = 1, id = mk()): Atom => ({ k: 'atom', id, atom, exp });
const G = (terms: Term[], exp = 1, id = mk()): Group => ({ k: 'group', id, terms, exp });
const T = (sign: 1 | -1, ...facs: Factor[]): Term => ({ id: mk(), sign, facs });
const E = (l: Term[], r: Term[]): Eq => ({ id: mk(), l, r });

describe('expr', () => {
  it('leest formules in als termen en factoren', () => {
    expect(shape(parseEq('v = Dx/Dt', mk))).toBe('v = Dx Dt^-1');
    expect(shape(parseEq('Dx = v0*Dt + a*Dt^2/2', mk))).toBe('Dx = v0 Dt + a Dt^2 2^-1');
    expect(shape(parseEq('F_res = F_m - F_w', mk))).toBe('F_res = F_m - F_w');
    expect(shape(parseEq('v^2 = v0^2 + 2*a*Dx', mk))).toBe('v^2 = v0^2 + 2 a Dx');
    expect(shape(parseEq('f = 1/T', mk))).toBe('f = T^-1');
    expect(shape(parseEq('x = (a + b)^2*c', mk))).toBe('x = (a + b)^2 c');
    expect(shape(parseEq('x = (a*b)^2', mk))).toBe('x = a^2 b^2');
    expect(shape(parseEq('-a*Dt = v0 - v', mk))).toBe('-a Dt = v0 - v');
  });

  it('geeft elke vergelijking, term en factor een eigen id', () => {
    const eq = parseEq('Dx = v0*Dt + a*Dt^2/2', mk);
    const ids: string[] = [eq.id];
    const walk = (terms: Term[]) => {
      for (const t of terms) {
        ids.push(t.id);
        for (const f of t.facs) {
          ids.push(f.id);
          if (f.k === 'group') walk(f.terms);
        }
      }
    };
    walk(eq.l);
    walk(eq.r);
    expect(ids.length).toBe(1 + 2 + 3 + 4); // eq; Dx; v0·Dt; a·Dt²·2⁻¹
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('normaliseert groepen, nullen en enen, en behoudt ids', () => {
    const a = A('a');
    const c = () => [T(1, A('c'))];
    expect(shape(normalize(E([T(1, G([T(1, a, A('b'))], 2))], c())))).toBe('a^2 b^2 = c');
    const out = normalize(E([T(1, G([T(1, a, A('b'))], 2))], c()));
    expect((out.l[0].facs[0] as Atom).id).toBe(a.id);
    expect(shape(normalize(E([T(1, G([T(-1, A('a'))], 3))], c())))).toBe('-a^3 = c');
    expect(shape(normalize(E([T(1, G([T(-1, A('a'))], 0.5))], c())))).toBe('(-a)^0.5 = c');
    expect(shape(normalize(E([T(1, A('c')), T(1, G([T(1, A('a')), T(-1, A('b'))]))], c())))).toBe('c + a - b = c');
    expect(shape(normalize(E([T(1, A('c')), T(-1, G([T(1, A('a')), T(-1, A('b'))]))], c())))).toBe('c - a + b = c');
    expect(shape(normalize(E([T(1, A('a', 0), A('b'))], c())))).toBe('b = c');
    expect(shape(normalize(E([T(1, A('#1'), A('b'))], c())))).toBe('b = c');
    expect(shape(normalize(E([T(1, G([T(1, A('a')), T(1, A('b'))], 0), A('b'))], c())))).toBe('b = c');
    // Een groep met haar haakjes blijft als ze meer termen heeft en er nog iets naast staat.
    expect(shape(normalize(E([T(1, G([T(1, A('a')), T(1, A('b'))]), A('m'))], c())))).toBe('(a + b) m = c');
    // Lege kant en lege term.
    expect(shape(normalize(E([], [T(1)])))).toBe('0 = 1');
    // normalize verandert de invoer niet.
    const before = E([T(1, G([T(1, A('a')), T(-1, A('b'))]))], c());
    const copy = structuredClone(before);
    normalize(before);
    expect(before).toEqual(copy);
  });

  it('vindt termen en factoren terug, ook genest', () => {
    const eq = parseEq('E_k = m*(v0 + a*Dt)^2/2', mk);
    const m = eq.r[0].facs[0];
    expect(locate(eq, m.id)).toMatchObject({ side: 'r', factor: m, nested: false, term: eq.r[0] });
    expect(locate(eq, eq.r[0].id)).toMatchObject({ side: 'r', factor: null, nested: false });
    const grp = eq.r[0].facs[1] as Group;
    const a = grp.terms[1].facs[0];
    expect(locate(eq, a.id)).toMatchObject({ side: 'r', factor: a, nested: true, term: eq.r[0] });
    expect(locate(eq, 'bestaat-niet')).toBeNull();
    expect(atomsOf(eq.r).map((x) => x.atom)).toEqual(['m', 'v0', 'a', 'Dt', '#2']);
  });
});
