// Uitrekenen: waarden, dimensies, onbekenden, de klaar-check van Reken uit en "klopt deze regel".

import { type Dim, dimOf } from '../content/symbols';
import { atomsOf, type Eq, type Factor, isConst, NAMED_CONSTS, other, type Side, type Term } from './expr';

export type Values = Record<string, number>;

export function atomValue(atom: string, v: Values): number {
  if (atom.startsWith('#')) return Number(atom.slice(1));
  if (atom in NAMED_CONSTS) return NAMED_CONSTS[atom];
  return atom in v ? v[atom] : NaN;
}

function facValue(f: Factor, v: Values): number {
  return (f.k === 'atom' ? atomValue(f.atom, v) : evalTerms(f.terms, v)) ** f.exp;
}

/** De waarde van een kant; een lege kant is 0, een lege term 1. */
export function evalTerms(terms: Term[], v: Values): number {
  let sum = 0;
  for (const t of terms) {
    let p: number = t.sign;
    for (const f of t.facs) p *= facValue(f, v);
    sum += p;
  }
  return sum;
}

export const isKnown = (atom: string, v: Values): boolean => isConst(atom) || atom in v;

/** Onbekende letters, uniek, in leesvolgorde, ook in groepen. */
export function unknownsIn(eq: Eq, v: Values): string[] {
  return [...new Set(atomsOf([...eq.l, ...eq.r]).filter((a) => !isKnown(a.atom, v)).map((a) => a.atom))];
}

/** De letter die alleen aan deze kant staat: één term, teken +, één niet-constant atoom met exp 1. */
export function headAtom(eq: Eq, side: Side): string | null {
  const s = eq[side];
  if (s.length !== 1 || s[0].sign !== 1 || s[0].facs.length !== 1) return null;
  const f = s[0].facs[0];
  return f.k === 'atom' && f.exp === 1 && !isConst(f.atom) ? f.atom : null;
}

/** Klaar om uit te rekenen: de kop is onbekend en de overkant bevat enkel bekenden. Links eerst. */
export function readySide(eq: Eq, v: Values): Side | null {
  for (const s of ['l', 'r'] as Side[]) {
    const h = headAtom(eq, s);
    if (h === null || isKnown(h, v)) continue;
    if (atomsOf(eq[other(s)]).every((a) => isKnown(a.atom, v))) return s;
  }
  return null;
}

/** De uitkomst van een regel "X = enkel bekenden", met X links. */
export function rowResult(eq: Eq, v: Values): { atom: string; value: number } | null {
  if (readySide(eq, v) !== 'l') return null;
  return { atom: headAtom(eq, 'l')!, value: evalTerms(eq.r, v) };
}

/** Klopt de regel met deze waarden? null als een letter geen waarde heeft. */
export function holds(eq: Eq, truth: Values, tol = 1e-6): boolean | null {
  if (atomsOf([...eq.l, ...eq.r]).some((a) => !isKnown(a.atom, truth))) return null;
  const L = evalTerms(eq.l, truth);
  const R = evalTerms(eq.r, truth);
  if (Number.isNaN(L) || Number.isNaN(R)) return false;
  if (L === 0 && R === 0) return true;
  // De schaal is de grootte van de termen, ook binnen haakjes: "0 = F_m − F_w − F_res" of
  // "(a·Δt²/2 − Δx)/Δt = −v₀" met v₀ = 0 vallen dan niet om door afrondingsfouten.
  const scale = Math.max(Math.abs(L), Math.abs(R), magnitude(eq.l, truth), magnitude(eq.r, truth));
  return Math.abs(L - R) <= tol * scale;
}

/** De som van de groottes van de termen, haakjes meegerekend: de schaal van de afrondingsfouten. */
function magnitude(terms: Term[], v: Values): number {
  let sum = 0;
  for (const t of terms) {
    let p = 1;
    for (const f of t.facs) {
      const inner = f.k === 'group' && f.exp > 0 ? magnitude(f.terms, v) : Math.abs(f.k === 'atom' ? atomValue(f.atom, v) : evalTerms(f.terms, v));
      p *= inner ** f.exp;
    }
    sum += Math.abs(p);
  }
  return sum;
}

/** Gelijk binnen een relatieve marge (standaard 1%). NaN of oneindig is nooit gelijk. */
export function close(a: number, b: number, rel = 0.01): boolean {
  if (!Number.isFinite(a) || !Number.isFinite(b)) return false;
  return Math.abs(a - b) <= rel * Math.max(Math.abs(a), Math.abs(b));
}

const r9 = (x: number) => Math.round(x * 1e9) / 1e9;
const sameDim = (a: Dim, b: Dim) => a.every((x, i) => x === b[i]);

function termDim(t: Term): Dim | null {
  const d: Dim = [0, 0, 0, 0, 0, 0];
  for (const f of t.facs) {
    const fd = f.k === 'atom' ? dimOf(f.atom) : sideDim(f.terms);
    if (!fd) return null;
    for (let i = 0; i < d.length; i++) d[i] = r9(d[i] + fd[i] * f.exp);
  }
  return d;
}

/** De dimensie van een kant; null bij een lege kant of termen met een verschillende dimensie. */
export function sideDim(terms: Term[]): Dim | null {
  if (!terms.length) return null;
  const first = termDim(terms[0]);
  if (!first) return null;
  for (const t of terms.slice(1)) {
    const d = termDim(t);
    if (!d || !sameDim(d, first)) return null;
  }
  return first;
}
