// De bewerkingen die de leerling (en de Tip) op één regel doet. Allemaal puur: ze geven een nieuwe
// vergelijking terug, of null als de bewerking hier niet mag. Wat verschuift, houdt zijn id (FLIP).

import { dimOf } from '../content/symbols';
import { headAtom } from './evaluate';
import { type Atom, type Eq, type Factor, type Group, locate, type MkId, normalize, other, q, type Side, type Term } from './expr';

const flip = (s: 1 | -1): 1 | -1 => (s === 1 ? -1 : 1);
const sameDim = (a: string, b: string) => dimOf(a).every((x, i) => x === dimOf(b)[i]);

/** De kanten die één letter alleen zijn: de vorm "X = …". */
export function heads(eq: Eq): Side[] {
  return (['l', 'r'] as Side[]).filter((s) => headAtom(eq, s) !== null);
}

/**
 * Wat er in een gat komt als je deze vergelijking erop laat vallen: eerst de kant die precies die letter is,
 * anders een kop met dezelfde eenheid. De andere kant gaat in het gat.
 */
export function plugFor(src: Eq, hole: string): { head: Side; insert: Term[] } | null {
  const hs = heads(src);
  const s = hs.find((x) => headAtom(src, x) === hole) ?? hs.find((x) => sameDim(headAtom(src, x)!, hole));
  if (!s) return null;
  return { head: s, insert: src[other(s)] };
}

function freshTerms(terms: Term[], mkId: MkId): Term[] {
  return terms.map((t) => ({ id: mkId(), sign: t.sign, facs: t.facs.map((f) => freshFactor(f, mkId)) }));
}
function freshFactor(f: Factor, mkId: MkId): Factor {
  return f.k === 'atom' ? { ...f, id: mkId() } : { ...f, id: mkId(), terms: freshTerms(f.terms, mkId) };
}

/** Vervangt elk atoom `hole` (ook in groepen) door `insert`, tot de macht van dat atoom. */
export function substitute(target: Eq, hole: string, insert: Term[], mkId: MkId): { eq: Eq; added: string[] } {
  let first = true;
  const added: string[] = [];
  const sub = (terms: Term[]): Term[] =>
    terms.map((t) => {
      let sign = t.sign;
      const facs: Factor[] = [];
      for (const f of t.facs) {
        if (f.k === 'group') {
          facs.push({ ...f, terms: sub(f.terms) });
          continue;
        }
        if (f.atom !== hole) {
          facs.push(f);
          continue;
        }
        const ins = first ? insert : freshTerms(insert, mkId);
        first = false;
        const e = f.exp;
        if (ins.length === 1 && (ins[0].sign === 1 || e === 1)) {
          if (ins[0].sign === -1) sign = flip(sign);
          for (const g of ins[0].facs) {
            facs.push({ ...g, exp: q(g.exp * e) });
            added.push(g.id);
          }
        } else {
          const grp: Group = { k: 'group', id: mkId(), terms: ins, exp: e };
          facs.push(grp);
          added.push(grp.id, ...ins.flatMap((x) => x.facs.map((g) => g.id)));
        }
      }
      return { ...t, sign, facs };
    });
  return { eq: normalize({ ...target, l: sub(target.l), r: sub(target.r) }), added };
}

/** Een bovenste factor naar de overkant: vermenigvuldigen wordt delen, en omgekeerd. */
export function moveFactor(eq: Eq, fid: string, mkId: MkId): Eq | null {
  const loc = locate(eq, fid);
  if (!loc || !loc.factor || loc.nested || eq[loc.side].length !== 1) return null;
  const s = loc.side;
  const o = other(s);
  const f = loc.factor;
  const moved: Factor = { ...f, exp: q(-f.exp) };
  const rest: Term = { ...loc.term, facs: loc.term.facs.filter((x) => x.id !== fid) };
  let os: Term[];
  if (eq[o].length === 0) os = [];
  else if (eq[o].length === 1) os = [{ ...eq[o][0], facs: [...eq[o][0].facs, moved] }];
  else os = [{ id: mkId(), sign: 1, facs: [{ k: 'group', id: mkId(), terms: eq[o], exp: 1 }, moved] }];
  return normalize({ ...eq, [s]: [rest], [o]: os } as Eq);
}

/** Een bovenste term naar de overkant, achteraan, met het teken omgekeerd. */
export function moveTerm(eq: Eq, tid: string): Eq | null {
  const loc = locate(eq, tid);
  if (!loc || loc.factor) return null;
  const s = loc.side;
  const o = other(s);
  return normalize({
    ...eq,
    [s]: eq[s].filter((t) => t.id !== tid),
    [o]: [...eq[o], { ...loc.term, sign: flip(loc.term.sign) }],
  } as Eq);
}

export interface Combined { eq: Eq; kind: 'cancel' | 'merge'; gone: string[]; changed: string[] }

function setExps(eq: Eq, exps: Map<string, number>): Eq {
  const upd = (terms: Term[]): Term[] =>
    terms.map((t) => ({
      ...t,
      facs: t.facs.flatMap((f) => {
        if (!exps.has(f.id)) return [f];
        const e = exps.get(f.id)!;
        return e === 0 ? [] : [{ ...f, exp: e }];
      }),
    }));
  return normalize({ ...eq, l: upd(eq.l), r: upd(eq.r) });
}

/**
 * Atoom a op een gelijk atoom b laten vallen.
 * - Zelfde term: exponenten samennemen (r²/r → r; m/m valt weg).
 * - Over het =, zelfde teken van de exponent: beide kanten delen door de gemeenschappelijke macht;
 *   staan er meer termen, dan moet de letter in elke term staan.
 * - Over het =, tegengesteld teken: a overbrengen en samennemen met b (enkel bij producten).
 */
export function combine(eq: Eq, aId: string, bId: string): Combined | 'not-every-term' | null {
  if (aId === bId) return null;
  const la = locate(eq, aId);
  const lb = locate(eq, bId);
  if (!la || !lb || la.nested || lb.nested) return null;
  const a = la.factor;
  const b = lb.factor;
  if (!a || !b || a.k !== 'atom' || b.k !== 'atom' || a.atom !== b.atom) return null;
  const ea = a.exp;
  const eb = b.exp;
  const exps = new Map<string, number>();

  if (la.term.id === lb.term.id) {
    const nb = q(ea + eb);
    exps.set(aId, 0).set(bId, nb);
    return {
      eq: setExps(eq, exps),
      kind: nb === 0 ? 'cancel' : 'merge',
      gone: nb === 0 ? [aId, bId] : [aId],
      changed: nb === 0 ? [] : [bId],
    };
  }
  if (la.side === lb.side) return null;

  if (Math.sign(ea) === Math.sign(eb)) {
    const sg = Math.sign(ea);
    const reps: Atom[] = [];
    for (const t of [...eq.l, ...eq.r]) {
      if (t.id === la.term.id) reps.push(a);
      else if (t.id === lb.term.id) reps.push(b);
      else {
        const hit = t.facs.find((f): f is Atom => f.k === 'atom' && f.atom === a.atom && Math.sign(f.exp) === sg);
        if (!hit) return 'not-every-term';
        reps.push(hit);
      }
    }
    const c = sg * Math.min(...reps.map((x) => Math.abs(x.exp)));
    const gone: string[] = [];
    const changed: string[] = [];
    for (const x of reps) {
      const ne = q(x.exp - c);
      exps.set(x.id, ne);
      (ne === 0 ? gone : changed).push(x.id);
    }
    return { eq: setExps(eq, exps), kind: 'cancel', gone, changed };
  }

  if (eq.l.length !== 1 || eq.r.length !== 1) return null;
  const nb = q(eb - ea);
  exps.set(aId, 0).set(bId, nb);
  return {
    eq: setExps(eq, exps),
    kind: nb === 0 ? 'cancel' : 'merge',
    gone: nb === 0 ? [aId, bId] : [aId],
    changed: nb === 0 ? [] : [bId],
  };
}

/** Is deze kant één factor met een macht (v², T², √v)? Dan mag de macht naar de overkant. */
export function canRoot(eq: Eq, side: Side): boolean {
  const s = eq[side];
  if (s.length !== 1 || s[0].sign !== 1 || s[0].facs.length !== 1) return false;
  const e = s[0].facs[0].exp;
  return e > 0 && e !== 1;
}

/** Beide kanten tot de macht 1/k: v² = 2gh wordt v = √(2gh). */
export function rootBoth(eq: Eq, side: Side, mkId: MkId): Eq | null {
  if (!canRoot(eq, side)) return null;
  const t = eq[side][0];
  const k = t.facs[0].exp;
  const o = other(side);
  const ot = eq[o];
  let os: Term[];
  if (ot.length === 0) os = [];
  else if (ot.length === 1 && ot[0].sign === 1) os = [{ ...ot[0], facs: ot[0].facs.map((f) => ({ ...f, exp: q(f.exp / k) })) }];
  else os = [{ id: mkId(), sign: 1, facs: [{ k: 'group', id: mkId(), terms: ot, exp: q(1 / k) }] }];
  return normalize({ ...eq, [side]: [{ ...t, facs: [{ ...t.facs[0], exp: 1 }] }], [o]: os } as Eq);
}

/** Staat er aan deze kant één negatieve term? Dan mag het minteken naar de overkant. */
export function canNegate(eq: Eq, side: Side): boolean {
  return eq[side].length === 1 && eq[side][0].sign === -1;
}

/** Beide kanten maal −1. */
export function negateBoth(eq: Eq): Eq {
  const neg = (ts: Term[]) => ts.map((t) => ({ ...t, sign: flip(t.sign) }));
  return normalize({ ...eq, l: neg(eq.l), r: neg(eq.r) });
}

/** Links en rechts wisselen. */
export const swap = (eq: Eq): Eq => ({ ...eq, l: eq.r, r: eq.l });
