// Het blad als lijst vergelijkingen. Elke kant is een rij factoren (atoom^exponent), in de
// volgorde waarin de leerling ze ziet. Niets wordt vanzelf vereenvoudigd of omgevormd:
// overbrengen, wegdelen, samennemen en worteltrekken doet de leerling zelf, door te slepen.

import { evaluateMono, parseEquation, toMono } from './algebra';
import { type Dim, SYMBOLS } from './model';

export interface Fac {
  id: string;
  /** Een symbool ('m', 'F_A'), 'pi', of een getal ('#2'). */
  atom: string;
  exp: number;
}

export interface Eq {
  id: string;
  l: Fac[];
  r: Fac[];
}

export type Side = 'l' | 'r';
export const other = (s: Side): Side => (s === 'l' ? 'r' : 'l');

/** Exponenten blijven veelvouden van 1/12, zodat afrondingsfouten niet opstapelen. */
const q = (x: number) => Math.round(x * 12) / 12;

export const isConst = (atom: string) => atom.startsWith('#') || atom === 'pi';

export function dimOf(atom: string): Dim {
  return isConst(atom) ? [0, 0, 0] : SYMBOLS[atom].dim;
}

const sameDim = (a: Dim, b: Dim) => a.every((x, i) => x === b[i]);

export function eqFromSrc(src: string, mkId: () => string): Eq {
  const e = parseEquation(src);
  const conv = (x: typeof e.l): Fac[] => toMono(x).map(([atom, exp]) => ({ id: mkId(), atom, exp }));
  return { id: mkId(), l: conv(e.l), r: conv(e.r) };
}

export function sideOf(eq: Eq, fid: string): Side | null {
  if (eq.l.some((f) => f.id === fid)) return 'l';
  if (eq.r.some((f) => f.id === fid)) return 'r';
  return null;
}

export function facOf(eq: Eq, fid: string): Fac | undefined {
  return eq.l.find((f) => f.id === fid) ?? eq.r.find((f) => f.id === fid);
}

/** Kanten die uit één letter bestaan (exponent 1): de vorm "X = …". */
export function heads(eq: Eq): Side[] {
  return (['l', 'r'] as Side[]).filter((s) => eq[s].length === 1 && eq[s][0].exp === 1 && !isConst(eq[s][0].atom));
}

/**
 * Wat er in een gat met atoom `hole` komt als je deze vergelijking erop laat vallen.
 * Dat mag als één kant één letter is met dezelfde eenheid als het gat; dan komt de andere kant in het gat.
 */
export function plugFor(eq: Eq, hole: string): { head: Side; insert: Fac[] } | null {
  const hs = heads(eq);
  const s = hs.find((x) => eq[x][0].atom === hole) ?? hs.find((x) => sameDim(dimOf(eq[x][0].atom), dimOf(hole)));
  if (!s) return null;
  return { head: s, insert: eq[other(s)] };
}

/** Vervangt elke factor met atoom `hole` door `insert` (tot de macht van die factor). */
export function substitute(target: Eq, hole: string, insert: Fac[], mkId: () => string): { eq: Eq; added: string[] } {
  let first = true;
  const added: string[] = [];
  const sub = (side: Fac[]) =>
    side.flatMap((f) => {
      if (f.atom !== hole) return [f];
      const ins = insert.map((g) => ({ id: first ? g.id : mkId(), atom: g.atom, exp: q(g.exp * f.exp) }));
      first = false;
      added.push(...ins.map((x) => x.id));
      return ins;
    });
  return { eq: { ...target, l: sub(target.l), r: sub(target.r) }, added };
}

/** Een factor naar de andere kant: wat vermenigvuldigt, deelt daar, en omgekeerd. */
export function moveAcross(eq: Eq, fid: string): Eq {
  const s = sideOf(eq, fid);
  const f = facOf(eq, fid);
  if (!s || !f) return eq;
  const o = other(s);
  return { ...eq, [s]: eq[s].filter((x) => x.id !== fid), [o]: [...eq[o], { ...f, exp: -f.exp }] } as Eq;
}

export interface Combined {
  eq: Eq;
  /** 'cancel': wegdelen (er verdwijnt iets aan beide kanten of in teller en noemer); 'merge': samennemen tot één macht. */
  kind: 'cancel' | 'merge';
  /** Factoren die verdwijnen. */
  gone: string[];
  /** Factoren die blijven maar een andere exponent krijgen. */
  changed: string[];
}

/**
 * Factor a op een factor b met hetzelfde atoom laten vallen.
 * - Zelfde kant: exponenten optellen (r²/r → r, m·m → m², m/m → weg).
 * - Andere kant, allebei in de teller (of allebei in de noemer): beide kanten delen door de gemeenschappelijke macht.
 * - Andere kant, de ene in de teller en de andere in de noemer: a overbrengen en samennemen met b.
 */
export function combine(eq: Eq, aId: string, bId: string): Combined | null {
  const sa = sideOf(eq, aId);
  const sb = sideOf(eq, bId);
  const a = facOf(eq, aId);
  const b = facOf(eq, bId);
  if (!sa || !sb || !a || !b || aId === bId || a.atom !== b.atom) return null;
  let ea = a.exp;
  let eb = b.exp;
  let kind: Combined['kind'];
  if (sa === sb) {
    eb = q(ea + eb);
    ea = 0;
    kind = eb === 0 ? 'cancel' : 'merge';
  } else if (ea * eb > 0) {
    const c = Math.sign(ea) * Math.min(Math.abs(ea), Math.abs(eb));
    ea = q(ea - c);
    eb = q(eb - c);
    kind = 'cancel';
  } else {
    eb = q(eb - ea);
    ea = 0;
    kind = 'merge';
  }
  const upd = (side: Fac[]) =>
    side.flatMap((f) => {
      if (f.id === aId) return ea === 0 ? [] : [{ ...f, exp: ea }];
      if (f.id === bId) return eb === 0 ? [] : [{ ...f, exp: eb }];
      return [f];
    });
  const gone = [ea === 0 ? aId : '', eb === 0 ? bId : ''].filter(Boolean);
  const changed = [ea !== 0 && ea !== a.exp ? aId : '', eb !== 0 && eb !== b.exp ? bId : ''].filter(Boolean);
  return { eq: { ...eq, l: upd(eq.l), r: upd(eq.r) }, kind, gone, changed };
}

/** Staat er aan deze kant één factor met een macht (v², T², √v)? Dan mag die macht naar de overkant. */
export function canRoot(eq: Eq, side: Side): boolean {
  const s = eq[side];
  return s.length === 1 && s[0].exp > 0 && s[0].exp !== 1;
}

/** Beide kanten tot de macht 1/k: v² = 2gh wordt v = √(2gh). */
export function rootBoth(eq: Eq, side: Side): Eq {
  if (!canRoot(eq, side)) return eq;
  const k = eq[side][0].exp;
  const f = (x: Fac): Fac => ({ ...x, exp: q(x.exp / k) });
  return { ...eq, l: eq.l.map(f), r: eq.r.map(f) };
}

export const swap = (eq: Eq): Eq => ({ ...eq, l: eq.r, r: eq.l });

const known = (f: Fac, values: Record<string, number>) => isConst(f.atom) || f.atom in values;

/**
 * Klaar om uit te rekenen: aan één kant staat één onbekende letter alleen, aan de overkant enkel bekenden.
 * Geeft die kant terug (links eerst), of null.
 */
export function readySide(eq: Eq, values: Record<string, number>): Side | null {
  for (const s of heads(eq)) {
    if (eq[s][0].atom in values) continue;
    if (eq[other(s)].every((f) => known(f, values))) return s;
  }
  return null;
}

/** De uitkomst van een regel in de vorm "X = enkel bekenden" (X links). */
export function rowResult(eq: Eq, values: Record<string, number>): { atom: string; value: number; dim: Dim } | null {
  if (readySide(eq, values) !== 'l') return null;
  return { atom: eq.l[0].atom, ...evaluateMono(eq.r.map((f) => [f.atom, f.exp]), values) };
}

/** Staat het gevraagde alleen links ("V = …") en rechts enkel bekenden? Dan de uitkomst. */
export function solvedValue(eq: Eq, asked: string, values: Record<string, number>): { value: number; dim: Dim } | null {
  const r = rowResult(eq, values);
  return r && r.atom === asked ? { value: r.value, dim: r.dim } : null;
}

/** Onbekende letters in een regel (geen gegevens, geen getallen). */
export function unknownsIn(eq: Eq, values: Record<string, number>): string[] {
  return [...new Set([...eq.l, ...eq.r].filter((f) => !known(f, values)).map((f) => f.atom))];
}
