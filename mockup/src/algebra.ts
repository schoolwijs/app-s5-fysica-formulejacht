// Kleine rekenmotor voor de mockup: formules inlezen, als producten van machten (monomen)
// uitrekenen met eenheden, en getallen tonen. De echte motor (Fase B) kan ook sommen aan.

import { type Dim, SYMBOLS } from './model';

export type Expr =
  | { k: 'num'; n: number }
  | { k: 'sym'; s: string; key?: string }
  | { k: 'mul'; f: Expr[] }
  | { k: 'frac'; n: Expr; d: Expr }
  | { k: 'pow'; b: Expr; e: number }
  | { k: 'sqrt'; a: Expr };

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
  }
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
