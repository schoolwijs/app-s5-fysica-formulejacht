// De Tip. Met de waarheidsfunctie van het sjabloon (elke grootheid van de situatie) weet de Tip of een regel
// klopt, en zoekt hij zelf de kortste weg naar het gevraagde: breedte-eerst over stappen "formule F in gat Y".
// Daarna wijst hij één stap aan, met dezelfde acties als de UI.

import type { Drawn } from '../content/draw';
import { FORMULAS, type Formula } from '../content/formulas';
import type { Trap } from '../content/problems';
import { dimOf } from '../content/symbols';
import { close, headAtom, holds, isKnown, readySide, unknownsIn, type Values } from './evaluate';
import { type Atom, atomsOf, type Eq, type Factor, isConst, locate, parseEq, type Term } from './expr';
import { combine, heads, substitute, swap } from './ops';
import { type Action, apply, isRefusal, type Row, type Sheet } from './sheet';

let seq = 0;
const tmpId = () => `~${seq++}`;

/** `formulas`: de formules die de leerling ziet. De Tip wijst enkel die aan. */
export interface TipInput { asked: string; values: Values; truth: Values; traps: Trap[]; formulas: readonly string[] }

export const tipInput = (d: Drawn, formulas: readonly string[]): TipInput => ({
  asked: d.t.asked,
  values: d.values,
  truth: d.truth,
  traps: d.t.traps ?? [],
  formulas,
});

// ---------- Omvormen ----------

function topAtoms(eq: Eq, atom?: string): Atom[] {
  const out: Atom[] = [];
  for (const t of [...eq.l, ...eq.r])
    for (const f of t.facs) if (f.k === 'atom' && (atom === undefined || f.atom === atom)) out.push(f);
  return out;
}

const contains = (f: Factor, id: string): boolean =>
  f.id === id || (f.k === 'group' && f.terms.some((t) => t.facs.some((g) => contains(g, id))));

/**
 * De volgende algebrastap om `target` alleen te zetten (de eerste regel die past):
 * 1. een letter wegdelen die minstens twee keer bovenaan staat (eerst onbekende, dan gekende letters);
 * 2. target samennemen als het meer dan één keer staat;
 * 3. 'done' als target alleen staat;
 * 4. termen overbrengen, factoren overbrengen, het minteken, de macht.
 */
export function nextAlgebra(eq: Eq, target: string, values: Values): Action | 'done' | null {
  const row = eq.id;
  const tryPairs = (atom: string): Action | null => {
    const occ = topAtoms(eq, atom);
    for (let j = 1; j < occ.length; j++) {
      const c = combine(eq, occ[0].id, occ[j].id);
      if (c && c !== 'not-every-term') return { k: 'combine', row, a: occ[0].id, b: occ[j].id };
    }
    return null;
  };

  const letters = [...new Set(topAtoms(eq).map((a) => a.atom))].filter((a) => a !== target && !isConst(a));
  const repeated = letters.filter((a) => topAtoms(eq, a).length >= 2);
  for (const u of [...repeated.filter((a) => !isKnown(a, values)), ...repeated.filter((a) => isKnown(a, values))]) {
    const a = tryPairs(u);
    if (a) return a;
  }
  if (topAtoms(eq, target).length >= 2) {
    const a = tryPairs(target);
    if (a) return a;
  }
  if (headAtom(eq, 'l') === target || headAtom(eq, 'r') === target) return 'done';

  const all = atomsOf([...eq.l, ...eq.r]).filter((a) => a.atom === target);
  if (all.length !== 1) return null;
  const loc = locate(eq, all[0].id)!;
  const S = loc.side;
  const T = loc.term;
  const F = T.facs.find((f) => contains(f, all[0].id))!;
  if (eq[S].length > 1) return { k: 'moveTerm', row, tid: eq[S].find((t) => t.id !== T.id)!.id };
  if (T.facs.length > 1) return { k: 'moveFactor', row, fid: T.facs.find((f) => f.id !== F.id)!.id };
  if (T.sign === -1) return { k: 'negate', row };
  if (F.exp > 0 && F.exp !== 1) return { k: 'root', row, side: S };
  if (F.exp < 0) return { k: 'moveFactor', row, fid: F.id };
  return null;
}

function applyOne(eq: Eq, a: Action): Eq | null {
  const r = apply({ rows: [{ eq, base: '', plugs: [] }] }, a, tmpId);
  return isRefusal(r) ? null : r.sheet.rows[0].eq;
}

const isoCache = new Map<string, Eq | null>();

/** Vormt een regel om tot "target = …" (target links) met de stappen van nextAlgebra, of null als dat niet lukt. */
function isolateEq(eq: Eq, target: string, values: Values): Eq | null {
  for (let i = 0; i < 30; i++) {
    const a = nextAlgebra(eq, target, values);
    if (a === 'done') return headAtom(eq, 'l') === target ? eq : swap(eq);
    const next = a && applyOne(eq, a);
    if (!next) return null;
    eq = next;
  }
  return null;
}

/** Vormt een formule om tot "target = …" (target links), of null als dat niet lukt. */
export function isolate(src: string, target: string, values: Values): Eq | null {
  const key = `${src}|${target}`;
  if (isoCache.has(key)) return isoCache.get(key)!;
  const eq = parseEq(src, tmpId);
  const once = !isConst(target) && atomsOf([...eq.l, ...eq.r]).filter((a) => a.atom === target).length === 1;
  const result = once ? isolateEq(eq, target, values) : null;
  isoCache.set(key, result);
  return result;
}

/** Komt de Tip vanaf deze regel echt tot Reken uit: het gevraagde alleen, aan de andere kant enkel gegevens? */
function solvable(eq: Eq, asked: string, values: Values): boolean {
  const iso = isolateEq(eq, asked, values);
  return !!iso && readySide(iso, values) !== null;
}

// ---------- Kloppen en afhangen ----------

/** Hangt de regel echt af van deze letter? Een letter die wegvalt (×2 en ×3,7 blijft kloppen) niet. */
export function dependsOn(eq: Eq, atom: string, truth: Values): boolean {
  const x = truth[atom];
  if (x === undefined) return true;
  const base = x === 0 ? 1 : x;
  return [2, 3.7].some((k) => holds(eq, { ...truth, [atom]: base * k }) !== true);
}

/** De onbekenden waarvan de regel echt afhangt, zonder het gevraagde. */
export function openUnknowns(eq: Eq, input: TipInput): string[] {
  return unknownsIn(eq, input.values).filter((u) => u !== input.asked && dependsOn(eq, u, input.truth));
}

// ---------- Kortste weg ----------

export interface Step { formula: string; hole: string; head: string; helper: boolean }
export interface Route { from: { row: string } | { formula: string }; steps: Step[] }

const cards = new Map<string, Eq>();
function card(F: Formula): Eq {
  let e = cards.get(F.id);
  if (!e) cards.set(F.id, (e = parseEq(F.src, tmpId)));
  return e;
}

const sameDim = (a: string, b: string) => dimOf(a).every((x, i) => x === dimOf(b)[i]);
const hasAtom = (eq: Eq, atom: string) => atomsOf([...eq.l, ...eq.r]).some((a) => a.atom === atom);

interface State {
  eq: Eq;
  depth: number;
  helpers: number;
  steps: Step[];
  from: Route['from'];
  isRow: boolean;
  plugs: number;
  hasAsked: boolean; // het vertrekpunt bevat het gevraagde
  order: number;
}

interface Edge { F: Formula; X: string; helper: boolean; rhs: Term[] }

const MAX_DEPTH = 5;

/**
 * Breedte-eerst over het aantal formules. Vertrekpunten: elke regel die klopt (diepte 0) en elke formule die
 * klopt (diepte 1). Een stap plugt een formule F, omgevormd naar X, in een open onbekende u met dezelfde waarde.
 */
export function shortestRoute(sheet: Sheet, input: TipInput): Route | null {
  const { truth, values, asked } = input;
  const visible = new Set(input.formulas);
  const good = FORMULAS.filter((F) => visible.has(F.id) && holds(card(F), truth) === true);

  const edgeCache = new Map<string, Edge[]>();
  const edgesFor = (u: string): Edge[] => {
    let es = edgeCache.get(u);
    if (es) return es;
    es = [];
    for (const F of good) {
      const c = card(F);
      const atoms = atomsOf([...c.l, ...c.r]).filter((a) => !isConst(a.atom));
      for (const X of new Set(atoms.map((a) => a.atom))) {
        if (atoms.filter((a) => a.atom === X).length !== 1) continue;
        if (!sameDim(X, u)) continue;
        if (X !== u && X in values) continue;
        if (!close(truth[X], truth[u], 1e-6)) continue;
        const iso = isolate(F.src, X, values);
        if (!iso) continue;
        const helper = !heads(c).some((s) => headAtom(c, s) === X);
        es.push({ F, X, helper, rhs: iso.r });
      }
    }
    // Kaartjes die meteen passen gaan voor hulpregels.
    es.sort((a, b) => Number(a.helper) - Number(b.helper));
    edgeCache.set(u, es);
    return es;
  };

  // Een doel: geen open onbekenden meer, het gevraagde erin, en het gevraagde is er ook alleen uit te zetten
  // (anders wijst de Tip een plug aan die op een vierkantsvergelijking uitkomt, en daarna "doodlopend").
  const info = (eq: Eq) => {
    const open = openUnknowns(eq, input);
    const withAsked = hasAtom(eq, asked) && dependsOn(eq, asked, truth);
    const goal = open.length === 0 && withAsked && solvable(eq, asked, values);
    return { open, key: [...open].sort().join(',') + '|' + withAsked, goal };
  };

  const rowStarts: State[] = [];
  sheet.rows.forEach((r: Row, i) => {
    if (holds(r.eq, truth) !== true) return;
    rowStarts.push({ eq: r.eq, depth: 0, helpers: 0, steps: [], from: { row: r.eq.id }, isRow: true, plugs: r.plugs.length, hasAsked: hasAtom(r.eq, asked), order: i });
  });
  const formulaStarts: State[] = good.map((F, i) => ({
    eq: card(F), depth: 1, helpers: 0, steps: [], from: { formula: F.id }, isRow: false, plugs: 0, hasAsked: hasAtom(card(F), asked), order: 1000 + i,
  }));

  const seen = new Map<string, State>();
  let frontier: State[] = [];
  for (let d = 0; d <= MAX_DEPTH; d++) {
    const cands: State[] = d === 0 ? rowStarts : [...expand(frontier), ...(d === 1 ? formulaStarts : [])];
    const infos = cands.map((s) => info(s.eq));
    const goals = cands.filter((_, i) => infos[i].goal);
    if (goals.length) {
      goals.sort(
        (a, b) =>
          a.helpers - b.helpers ||
          Number(b.isRow) - Number(a.isRow) ||
          b.plugs - a.plugs ||
          Number(b.hasAsked) - Number(a.hasAsked) ||
          a.order - b.order,
      );
      return { from: goals[0].from, steps: goals[0].steps };
    }
    const next: State[] = [];
    cands.forEach((s, i) => {
      const k = infos[i].key;
      const old = seen.get(k);
      if (old && (old.depth < s.depth || old.helpers <= s.helpers)) return;
      if (old) next.splice(next.indexOf(old), 1);
      seen.set(k, s);
      next.push(s);
    });
    frontier = next;
  }
  return null;

  function expand(states: State[]): State[] {
    const out: State[] = [];
    for (const s of states) {
      for (const u of openUnknowns(s.eq, input))
        for (const e of edgesFor(u)) {
          const eq = substitute(s.eq, u, e.rhs, tmpId).eq;
          out.push({
            ...s,
            eq,
            depth: s.depth + 1,
            helpers: s.helpers + Number(e.helper),
            steps: [...s.steps, { formula: e.F.id, hole: u, head: e.X, helper: e.helper }],
          });
        }
    }
    return out;
  }
}

/** Het aantal formules in de kortste weg op een leeg blad. */
export function level(input: TipInput): number | null {
  const r = shortestRoute({ rows: [] }, input);
  return r ? 1 + r.steps.length : null;
}

// ---------- De tip ----------

export type Tip =
  | { k: 'wrong'; row: string; why: string | null; undo: boolean } // undo: Stap terug helpt, anders wissen
  | { k: 'unneeded'; row: string }
  | { k: 'place'; formula: string }
  | { k: 'helper'; formula: string; atom: string }
  | { k: 'plug-card'; formula: string; row: string; hole: string }
  | { k: 'plug-row'; from: string; row: string; hole: string }
  | { k: 'algebra'; row: string; action: Action }
  | { k: 'compute' }
  | { k: 'stuck'; row: string; undo: boolean };

/** De uitleg van een gekende valkuil die in deze regel gebruikt werd. */
export function trapWhy(r: Row, traps: Trap[]): string | null {
  const used = (f: string) => r.base === f || r.plugs.some((p) => p.formula === f);
  const t = traps.find((x) => used(x.formula) && (!x.hole || r.plugs.some((p) => p.formula === x.formula && p.hole === x.hole)));
  return t?.why ?? null;
}

/**
 * De eerste regel die past: fout, overbodig, een nieuwe formule, een volgende stap, algebra, Reken uit, doodlopend.
 * `prev` is het blad van vóór de laatste stap (wat Stap terug teruggeeft). "Stap terug" raadt de Tip enkel aan als
 * die laatste stap deze regel veranderde; anders zou Stap terug iets anders terugdraaien (en de Tip rondlopen),
 * en zegt hij de regel te wissen.
 */
export function tip(sheet: Sheet, input: TipInput, prev?: Sheet): Tip {
  const touched = (r: Row) => !!prev && prev.rows.find((x) => x.eq.id === r.eq.id) !== r;
  for (const r of sheet.rows) {
    const h = holds(r.eq, input.truth);
    if (h === false) return { k: 'wrong', row: r.eq.id, why: trapWhy(r, input.traps), undo: r.plugs.length > 0 && touched(r) };
    if (h === null) return { k: 'unneeded', row: r.eq.id };
  }
  const stuck = (r: Row | undefined): Tip => ({ k: 'stuck', row: r ? r.eq.id : '', undo: !!r && touched(r) });

  const route = shortestRoute(sheet, input);
  if (!route) {
    const withAsked = sheet.rows.filter((r) => hasAtom(r.eq, input.asked));
    return stuck(withAsked[withAsked.length - 1] ?? sheet.rows[sheet.rows.length - 1]);
  }
  if ('formula' in route.from) return { k: 'place', formula: route.from.formula };

  const mainId = route.from.row;
  const main = sheet.rows.find((r) => r.eq.id === mainId)!;
  if (route.steps.length) {
    const s = route.steps[0];
    // Een hulpregel op het blad gebruik je enkel als ze nog tot "head = …" om te vormen is.
    const helperRow = sheet.rows.find(
      (r) => r !== main && r.base === s.formula && hasAtom(r.eq, s.head) && isolateEq(r.eq, s.head, input.values) !== null,
    );
    if (helperRow) {
      if (heads(helperRow.eq).some((side) => headAtom(helperRow.eq, side) === s.head))
        return { k: 'plug-row', from: helperRow.eq.id, row: main.eq.id, hole: s.hole };
      const a = nextAlgebra(helperRow.eq, s.head, input.values);
      return a && a !== 'done' ? { k: 'algebra', row: helperRow.eq.id, action: a } : stuck(helperRow);
    }
    if (!s.helper) return { k: 'plug-card', formula: s.formula, row: main.eq.id, hole: s.hole };
    return { k: 'helper', formula: s.formula, atom: s.head };
  }

  const a = nextAlgebra(main.eq, input.asked, input.values);
  if (a === 'done') return readySide(main.eq, input.values) ? { k: 'compute' } : stuck(main);
  if (a) return { k: 'algebra', row: main.eq.id, action: a };
  return stuck(main);
}

/** De actie die de tip aanwijst, of null als de tip geen actie is. */
export function tipAction(t: Tip): Action | null {
  switch (t.k) {
    case 'place':
    case 'helper':
      return { k: 'place', formula: t.formula };
    case 'plug-card':
      return { k: 'plugCard', formula: t.formula, row: t.row, hole: t.hole };
    case 'plug-row':
      return { k: 'plugRow', from: t.from, row: t.row, hole: t.hole };
    case 'algebra':
      return t.action;
    default:
      return null;
  }
}

/**
 * Het blad na elke stap die de Tip aanwijst, tot hij "Reken uit" zegt; null als hij daar niet geraakt
 * (een foute of overbodige regel op het blad, of meer dan `max` stappen). Voor Verkennen: een vraagstuk dat al opgelost is.
 */
export function solution(sheet: Sheet, input: TipInput, mkId: () => string, max = 40): Sheet | null {
  let s = sheet;
  for (let i = 0; i < max; i++) {
    const t = tip(s, input);
    if (t.k === 'compute') return s;
    const a = tipAction(t);
    if (!a) return null;
    const r = apply(s, a, mkId);
    if (isRefusal(r)) return null;
    s = r.sheet;
  }
  return null;
}
