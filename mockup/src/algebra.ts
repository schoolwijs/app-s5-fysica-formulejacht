// Kleine rekenmotor voor de mockup. Alle formules in de mockup zijn producten van machten
// (monomen), dus omvormen, substitueren en wegdelen gaan via exponenten optellen.
// De echte motor (Fase B) kan ook sommen aan.

import { type Dim, SYMBOLS } from './model';

export type Expr =
  | { k: 'num'; n: number }
  | { k: 'sym'; s: string; key?: string }
  | { k: 'mul'; f: Expr[] }
  | { k: 'frac'; n: Expr; d: Expr }
  | { k: 'pow'; b: Expr; e: number }
  | { k: 'sqrt'; a: Expr }
  | { k: 'group'; step: number; key: string; e: Expr };

export interface Equation {
  l: Expr;
  r: Expr;
}

// ---------- Parser ----------

export function parseEquation(src: string): Equation {
  const [l, r] = src.split('=');
  return { l: parseExpr(l), r: parseExpr(r) };
}

export function parseExpr(src: string): Expr {
  const toks = src.match(/[A-Za-z_][A-Za-z0-9_]*|\d+(?:\.\d+)?|[*/^()]/g) ?? [];
  let i = 0;
  const peek = () => toks[i];
  const next = () => toks[i++];

  function product(): Expr {
    const num: Expr[] = [power()];
    const den: Expr[] = [];
    while (peek() === '*' || peek() === '/') {
      const op = next();
      (op === '*' ? num : den).push(power());
    }
    return frac(num, den);
  }
  function power(): Expr {
    const b = atom();
    if (peek() === '^') {
      next();
      return { k: 'pow', b, e: Number(next()) };
    }
    return b;
  }
  function atom(): Expr {
    const t = next();
    if (t === '(') {
      const e = product();
      next();
      return e;
    }
    if (t === 'sqrt') {
      next();
      const e = product();
      next();
      return { k: 'sqrt', a: e };
    }
    if (/^\d/.test(t)) return { k: 'num', n: Number(t) };
    return { k: 'sym', s: t };
  }
  return product();
}

function frac(n: Expr[], d: Expr[]): Expr {
  const ne: Expr = n.length === 0 ? { k: 'num', n: 1 } : n.length === 1 ? n[0] : { k: 'mul', f: n };
  if (!d.length) return ne;
  return { k: 'frac', n: ne, d: d.length === 1 ? d[0] : { k: 'mul', f: d } };
}

// ---------- Monomen ----------

/** [atoom, exponent]. Een atoom is een symbool, 'pi', of een getal als '#2'. */
export type Factor = [string, number];
export type Mono = Factor[];

const round = (x: number) => Math.round(x * 1e9) / 1e9;
const scale = (m: Mono, s: number): Mono => m.map(([a, x]) => [a, x * s]);

export function toMono(e: Expr): Mono {
  switch (e.k) {
    case 'num':
      return e.n === 1 ? [] : [['#' + e.n, 1]];
    case 'sym':
      return [[e.s, 1]];
    case 'mul':
      return e.f.flatMap(toMono);
    case 'frac':
      return [...toMono(e.n), ...scale(toMono(e.d), -1)];
    case 'pow':
      return scale(toMono(e.b), e.e);
    case 'sqrt':
      return scale(toMono(e.a), 0.5);
    case 'group':
      return toMono(e.e);
  }
}

/** Telt exponenten per atoom op. Wat op nul uitkomt, valt weg. */
export function collect(m: Mono): { mono: Mono; cancelled: string[] } {
  const order: string[] = [];
  const sum = new Map<string, number>();
  for (const [a, x] of m) {
    if (!sum.has(a)) {
      order.push(a);
      sum.set(a, 0);
    }
    sum.set(a, sum.get(a)! + x);
  }
  const mono: Mono = [];
  const cancelled: string[] = [];
  for (const a of order) {
    const x = round(sum.get(a)!);
    if (x === 0) cancelled.push(a);
    else mono.push([a, x]);
  }
  return { mono, cancelled };
}

/** De vergelijking l = r als monoom l/r = 1. */
export function equationMono(eq: Equation) {
  return collect([...toMono(eq.l), ...scale(toMono(eq.r), -1)]);
}

/** Uit "monoom = 1" het symbool s vrijmaken: s = resultaat. */
export function isolate(m: Mono, s: string): Mono | null {
  const f = m.find(([a]) => a === s);
  if (!f) return null;
  const k = f[1];
  return m.filter(([a]) => a !== s).map(([a, x]) => [a, round(-x / k)] as Factor);
}

/** Formule omvormen naar s, als uitdrukking om te tonen. */
export function solveFormulaFor(src: string, s: string): Expr | null {
  const iso = isolate(equationMono(parseEquation(src)).mono, s);
  return iso ? monoToExpr(iso) : null;
}

const rank = ([a]: Factor) => (a.startsWith('#') ? 0 : a === 'pi' ? 1 : 2);

/** Monoom netjes tonen: teller, noemer en (bij halve exponenten) een wortel. */
export function monoToExpr(m: Mono): Expr {
  const outN: Expr[] = [];
  const outD: Expr[] = [];
  const inN: Expr[] = [];
  const inD: Expr[] = [];
  const sorted = [...m].sort((p, q) => rank(p) - rank(q));
  for (const [a, x] of sorted) {
    const whole = Number.isInteger(x);
    const e = whole ? Math.abs(x) : Math.abs(x * 2);
    const base: Expr = a.startsWith('#') ? { k: 'num', n: Number(a.slice(1)) } : { k: 'sym', s: a };
    const node: Expr = e === 1 ? base : { k: 'pow', b: base, e };
    if (whole) (x > 0 ? outN : outD).push(node);
    else (x > 0 ? inN : inD).push(node);
  }
  if (inN.length || inD.length) outN.push({ k: 'sqrt', a: frac(inN, inD) });
  return frac(outN, outD);
}

// ---------- Het blad ----------

export interface Step {
  id: number;
  formula: string;
  target: string;
}

export interface SheetState {
  base: string | null;
  steps: Step[];
}

function withKeys(e: Expr, prefix: string, counter = { i: 0 }): Expr {
  switch (e.k) {
    case 'sym':
      return { ...e, key: `${prefix}x${counter.i++}` };
    case 'num':
      return e;
    case 'mul':
      return { k: 'mul', f: e.f.map((f) => withKeys(f, prefix, counter)) };
    case 'frac':
      return { k: 'frac', n: withKeys(e.n, prefix, counter), d: withKeys(e.d, prefix, counter) };
    case 'pow':
      return { k: 'pow', b: withKeys(e.b, prefix, counter), e: e.e };
    case 'sqrt':
      return { k: 'sqrt', a: withKeys(e.a, prefix, counter) };
    case 'group':
      return { ...e, e: withKeys(e.e, prefix, counter) };
  }
}

function replaceSym(e: Expr, target: string, make: (occ: number) => Expr, occ = { i: 0 }): Expr {
  switch (e.k) {
    case 'sym':
      return e.s === target ? make(occ.i++) : e;
    case 'num':
      return e;
    case 'mul':
      return { k: 'mul', f: e.f.map((f) => replaceSym(f, target, make, occ)) };
    case 'frac':
      return { k: 'frac', n: replaceSym(e.n, target, make, occ), d: replaceSym(e.d, target, make, occ) };
    case 'pow':
      return { k: 'pow', b: replaceSym(e.b, target, make, occ), e: e.e };
    case 'sqrt':
      return { k: 'sqrt', a: replaceSym(e.a, target, make, occ) };
    case 'group':
      return { ...e, e: replaceSym(e.e, target, make, occ) };
  }
}

export function symbolsIn(e: Expr, out = new Set<string>()): Set<string> {
  switch (e.k) {
    case 'sym':
      out.add(e.s);
      break;
    case 'mul':
      e.f.forEach((f) => symbolsIn(f, out));
      break;
    case 'frac':
      symbolsIn(e.n, out);
      symbolsIn(e.d, out);
      break;
    case 'pow':
      symbolsIn(e.b, out);
      break;
    case 'sqrt':
      symbolsIn(e.a, out);
      break;
    case 'group':
      symbolsIn(e.e, out);
      break;
  }
  return out;
}

export const formulaSymbols = (src: string) => {
  const eq = parseEquation(src);
  const s = symbolsIn(eq.l);
  symbolsIn(eq.r, s);
  s.delete('pi');
  return s;
};

/**
 * Bouwt het blad opnieuw op uit de basisformule en de substituties, in volgorde.
 * Een stap waarvan het doelsymbool niet (meer) voorkomt, valt weg. Zo verdwijnt
 * alles wat in een blokje genest zat als je dat blokje eruit haalt.
 */
export function buildSheet(
  state: SheetState,
  srcOf: (id: string) => string,
  isLocked: (s: string) => boolean,
): { eq: Equation | null; steps: Step[] } {
  if (!state.base) return { eq: null, steps: [] };
  const counter = { i: 0 };
  const base = parseEquation(srcOf(state.base));
  let eq: Equation = { l: withKeys(base.l, 'b', counter), r: withKeys(base.r, 'b', counter) };
  const kept: Step[] = [];
  for (const step of state.steps) {
    if (isLocked(step.target)) continue;
    const present = symbolsIn(eq.l).has(step.target) || symbolsIn(eq.r).has(step.target);
    const inner = solveFormulaFor(srcOf(step.formula), step.target);
    if (!present || !inner) continue;
    const occ = { i: 0 };
    const make = (o: number): Expr => ({
      k: 'group',
      step: step.id,
      key: `g${step.id}o${o}`,
      e: withKeys(inner, `s${step.id}o${o}`),
    });
    eq = { l: replaceSym(eq.l, step.target, make, occ), r: replaceSym(eq.r, step.target, make, occ) };
    kept.push(step);
  }
  return { eq, steps: kept };
}

// ---------- Uitrekenen ----------

export interface Analysis {
  mono: Mono;
  unknowns: string[];
  cancelled: string[];
}

export function analyze(eq: Equation, isLocked: (s: string) => boolean): Analysis {
  const { mono, cancelled } = equationMono(eq);
  const real = (a: string) => !a.startsWith('#') && a !== 'pi';
  return {
    mono,
    unknowns: mono.filter(([a]) => real(a) && !isLocked(a)).map(([a]) => a),
    cancelled: cancelled.filter(real),
  };
}

export function atomValue(a: string, values: Record<string, number>): number {
  if (a.startsWith('#')) return Number(a.slice(1));
  if (a === 'pi') return Math.PI;
  return values[a];
}

export function evaluateMono(m: Mono, values: Record<string, number>): { value: number; dim: Dim } {
  let value = 1;
  const dim: Dim = [0, 0, 0];
  for (const [a, x] of m) {
    value *= atomValue(a, values) ** x;
    if (!a.startsWith('#') && a !== 'pi') {
      const d = SYMBOLS[a].dim;
      for (let i = 0; i < 3; i++) dim[i] = round(dim[i] + d[i] * x);
    }
  }
  return { value, dim };
}

// ---------- Getallen en eenheden ----------

const UNITS: [string, Dim][] = [
  ['N', [1, 1, -2]],
  ['J', [1, 2, -2]],
  ['W', [1, 2, -3]],
  ['m/s', [0, 1, -1]],
  ['m/s²', [0, 1, -2]],
  ['m³', [0, 3, 0]],
  ['m²', [0, 2, 0]],
  ['kg/m³', [1, -3, 0]],
  ['kg', [1, 0, 0]],
  ['m', [0, 1, 0]],
  ['s', [0, 0, 1]],
  ['Hz', [0, 0, -1]],
  ['', [0, 0, 0]],
];

const SUP: Record<string, string> = { '-': '⁻', '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹' };
export const sup = (n: number) => String(n).replace(/./g, (c) => SUP[c] ?? c);

export function unitOf(dim: Dim): string {
  const hit = UNITS.find(([, d]) => d.every((x, i) => x === dim[i]));
  if (hit) return hit[0];
  return ['kg', 'm', 's']
    .map((u, i) => (dim[i] === 0 ? '' : dim[i] === 1 ? u : u + sup(dim[i])))
    .filter(Boolean)
    .join('·');
}

/** Belgische notatie, drie beduidende cijfers. */
export function fmt(x: number, sig = 3): string {
  if (!Number.isFinite(x)) return '?';
  if (x === 0) return '0';
  const ax = Math.abs(x);
  if (ax >= 1000 || ax < 0.01) {
    let exp = Math.floor(Math.log10(ax));
    let mant = (x / 10 ** exp).toFixed(sig - 1);
    if (Math.abs(Number(mant)) >= 10) {
      exp += 1;
      mant = (x / 10 ** exp).toFixed(sig - 1);
    }
    return `${mant.replace('.', ',')} × 10${sup(exp)}`;
  }
  const digits = sig - 1 - Math.floor(Math.log10(ax));
  return x.toFixed(Math.max(0, digits)).replace('.', ',');
}
