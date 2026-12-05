// Het blad: een lijst regels, elk met de formule waarmee ze begon en wat erin geplugd werd.
// `apply` voert één actie van de leerling (of de Tip) uit; `compute` is de knop "Reken uit".

import { formula } from '../content/formulas';
import { headAtom, readySide, rowResult, unknownsIn, type Values } from './evaluate';
import { atomsOf, type Eq, type MkId, parseEq, type Side } from './expr';
import { canNegate, combine, heads, moveFactor, moveTerm, negateBoth, plugFor, rootBoth, substitute, swap } from './ops';

export interface Plug { formula: string; hole: string }
export interface Row { eq: Eq; base: string; plugs: Plug[] } // regel-id = eq.id
export interface Sheet { rows: Row[] }

export type Action =
  | { k: 'place'; formula: string }
  | { k: 'plugCard'; formula: string; row: string; hole: string }
  | { k: 'plugRow'; from: string; row: string; hole: string }
  | { k: 'moveFactor'; row: string; fid: string }
  | { k: 'moveTerm'; row: string; tid: string }
  | { k: 'combine'; row: string; a: string; b: string }
  | { k: 'root'; row: string; side: Side }
  | { k: 'negate'; row: string }
  | { k: 'swap'; row: string }
  | { k: 'remove'; row: string };

export type Refusal =
  | { refused: 'mismatch'; src: string; hole: string } // src = eerste kop-letter van de bron
  | { refused: 'no-head' }
  | { refused: 'not-every-term'; atom: string }
  | { refused: 'invalid' };

export interface Anim {
  added?: string[];
  gone?: string[];
  changed?: string[];
  kind?: 'cancel' | 'merge';
  newRow?: string;
  removedRow?: string;
}

export const isRefusal = (x: unknown): x is Refusal => typeof x === 'object' && x !== null && 'refused' in x;

const INVALID: Refusal = { refused: 'invalid' };

type Result = { sheet: Sheet; anim: Anim } | Refusal;

function withRow(sheet: Sheet, id: string, eq: Eq, extra: Partial<Row> = {}): Sheet {
  return { rows: sheet.rows.map((r) => (r.eq.id === id ? { ...r, ...extra, eq } : r)) };
}

function plugRefusal(src: Eq, hole: string): Refusal {
  const hs = heads(src);
  if (!hs.length) return { refused: 'no-head' };
  return { refused: 'mismatch', src: headAtom(src, hs[0])!, hole };
}

const hasAtom = (eq: Eq, atom: string) => atomsOf([...eq.l, ...eq.r]).some((a) => a.atom === atom);

/** Voert een actie uit op een kopie van het blad. Het blad zelf verandert nooit. */
export function apply(sheet: Sheet, a: Action, mkId: MkId): Result {
  if (a.k === 'place') {
    let f;
    try {
      f = formula(a.formula);
    } catch {
      return INVALID;
    }
    const eq = parseEq(f.src, mkId);
    return { sheet: { rows: [...sheet.rows, { eq, base: f.id, plugs: [] }] }, anim: { newRow: eq.id } };
  }

  const row = sheet.rows.find((r) => r.eq.id === a.row);
  if (!row) return INVALID;
  const eq = row.eq;

  switch (a.k) {
    case 'plugCard': {
      let src: Eq;
      try {
        src = parseEq(formula(a.formula).src, mkId);
      } catch {
        return INVALID;
      }
      if (!hasAtom(eq, a.hole)) return INVALID;
      const p = plugFor(src, a.hole);
      if (!p) return plugRefusal(src, a.hole);
      const res = substitute(eq, a.hole, p.insert, mkId);
      const plugs = [...row.plugs, { formula: a.formula, hole: a.hole }];
      return { sheet: withRow(sheet, a.row, res.eq, { plugs }), anim: { added: res.added } };
    }
    case 'plugRow': {
      const from = sheet.rows.find((r) => r.eq.id === a.from);
      if (!from || from === row || !hasAtom(eq, a.hole)) return INVALID;
      const p = plugFor(from.eq, a.hole);
      if (!p) return plugRefusal(from.eq, a.hole);
      const res = substitute(eq, a.hole, p.insert, mkId);
      const plugs = [...row.plugs, { formula: from.base, hole: a.hole }, ...from.plugs];
      const next = withRow(sheet, a.row, res.eq, { plugs });
      return { sheet: { rows: next.rows.filter((r) => r.eq.id !== a.from) }, anim: { added: res.added, removedRow: a.from } };
    }
    case 'moveFactor': {
      const out = moveFactor(eq, a.fid, mkId);
      return out ? { sheet: withRow(sheet, a.row, out), anim: { changed: [a.fid] } } : INVALID;
    }
    case 'moveTerm': {
      const out = moveTerm(eq, a.tid);
      return out ? { sheet: withRow(sheet, a.row, out), anim: { changed: [a.tid] } } : INVALID;
    }
    case 'combine': {
      const c = combine(eq, a.a, a.b);
      if (c === 'not-every-term') {
        const loc = atomsOf([...eq.l, ...eq.r]).find((x) => x.id === a.a);
        return { refused: 'not-every-term', atom: loc?.atom ?? '' };
      }
      if (!c) return INVALID;
      return { sheet: withRow(sheet, a.row, c.eq), anim: { gone: c.gone, changed: c.changed, kind: c.kind } };
    }
    case 'root': {
      const out = rootBoth(eq, a.side, mkId);
      return out ? { sheet: withRow(sheet, a.row, out), anim: {} } : INVALID;
    }
    case 'negate':
      if (!canNegate(eq, 'l') && !canNegate(eq, 'r')) return INVALID;
      return { sheet: withRow(sheet, a.row, negateBoth(eq)), anim: {} };
    case 'swap':
      return { sheet: withRow(sheet, a.row, swap(eq)), anim: {} };
    case 'remove':
      return { sheet: { rows: sheet.rows.filter((r) => r !== row) }, anim: { removedRow: a.row } };
  }
}

// ---------- Reken uit ----------

export type Why =
  | { k: 'absent'; atom: string }
  | { k: 'unknowns'; atoms: string[] }
  | { k: 'power'; atom: string }
  | { k: 'minus'; atom: string }
  | { k: 'alone'; atom: string };

export interface ComputeResult {
  sheet: Sheet; // regels die rechts klaar waren, zijn omgedraaid
  results: { row: string; atom: string; value: number }[];
  asked: { row: string; value: number } | null; // de laatste regel met het gevraagde als kop
  why: Why | null; // enkel als asked null is
}

/** "Reken uit": draait klare regels om tot "X = …", rekent ze uit, en zegt anders waarom het niet lukt. */
export function compute(sheet: Sheet, values: Values, asked: string): ComputeResult {
  const rows = sheet.rows.map((r) => (readySide(r.eq, values) === 'r' ? { ...r, eq: swap(r.eq) } : r));
  const results: ComputeResult['results'] = [];
  for (const r of rows) {
    const res = rowResult(r.eq, values);
    if (res) results.push({ row: r.eq.id, ...res });
  }
  const hit = results.filter((x) => x.atom === asked).pop();
  return {
    sheet: { rows },
    results,
    asked: hit ? { row: hit.row, value: hit.value } : null,
    why: hit ? null : whyNot(rows, values, asked),
  };
}

function whyNot(rows: Row[], values: Values, asked: string): Why {
  let best: { eq: Eq; others: string[] } | null = null;
  for (const r of rows) {
    if (!hasAtom(r.eq, asked)) continue;
    const others = unknownsIn(r.eq, values).filter((x) => x !== asked);
    if (!best || others.length <= best.others.length) best = { eq: r.eq, others };
  }
  if (!best) return { k: 'absent', atom: asked };
  if (best.others.length) return { k: 'unknowns', atoms: best.others };
  const eq = best.eq;
  const side = (['l', 'r'] as Side[]).find((s) => atomsOf(eq[s]).some((a) => a.atom === asked))!;
  const terms = eq[side];
  if (terms.length === 1 && terms[0].facs.length === 1) {
    if (terms[0].sign === -1) return { k: 'minus', atom: asked };
    if (terms[0].facs[0].exp !== 1) return { k: 'power', atom: asked };
  }
  return { k: 'alone', atom: asked };
}
