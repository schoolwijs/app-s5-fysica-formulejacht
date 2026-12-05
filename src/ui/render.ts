// Formules tekenen in HTML: kaartjes in de lijst, en regels op het blad met grijpbare factoren en termen.
//
// Een kant is een som van termen. Per term komen de factoren op hun plaats volgens de noemer van hun exponent:
//   1, 4, 6, 12 → in de breuk (teller of noemer), met de macht erbij (r², r^(3/4));
//   2           → onder √;
//   3           → onder ∛.

import { SYMBOLS } from '../content/symbols';
import type { Values } from '../engine/evaluate';
import type { Eq, Factor, Side, Term } from '../engine/expr';
import { canNegate, canRoot } from '../engine/ops';
import { fmtGiven } from '../engine/units';
import { type Line, UI } from '../texts';

export function h(tag: string, cls?: string, ...kids: (Node | string)[]): HTMLElement {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  el.append(...kids);
  return el;
}

export function symbolNode(atom: string): HTMLElement {
  if (atom === 'pi') return h('span', 'sym pi', 'π');
  if (atom.startsWith('#')) return h('span', 'num', atom.slice(1).replace('.', ','));
  const info = SYMBOLS[atom];
  const el = h('span', 'sym', info?.base ?? atom);
  if (info?.sub) el.append(h('sub', '', info.sub));
  return el;
}

/** Een tekst uit texts.ts als nodes, met de symbolen getekend. */
export const lineNodes = (line: Line): (string | Node)[] => line.map((s) => (typeof s === 'string' ? s : symbolNode(s.sym)));

const op = (t: string) => h('span', 'op', t);

function radicalSign(): SVGSVGElement {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 10 20');
  svg.setAttribute('preserveAspectRatio', 'none');
  svg.setAttribute('class', 'sqrt-sign');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('d', 'M0.5 12 L3 10.5 L6 19.2 L9.6 0.6 L10 0.6');
  svg.append(path);
  return svg;
}

const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);

/** De noemer van een exponent (een veelvoud van 1/12). */
function expDen(e: number): number {
  const p = Math.round(Math.abs(e) * 12);
  return p === 0 ? 1 : 12 / gcd(12, p);
}

/** Een macht als tekst: "2", of "3/4". */
function expText(e: number): string {
  const p = Math.round(Math.abs(e) * 12);
  const g = gcd(12, p);
  return 12 / g === 1 ? String(p / g) : `${p / g}/${12 / g}`;
}

export interface SheetCtx {
  givens: Values;
  asked: string;
}

/** Wat elke tekenfunctie moet weten. ctx null: een kaartje (geen tegels, geen ids). */
interface Opts {
  eq: Eq;
  side: Side;
  ctx: SheetCtx | null;
  nested: boolean;
  tid: string;
  /** De factor-id waarvan de macht een greep is (de kant is één factor met een macht). */
  handleFid: string | null;
}

function renderAtom(atom: string, ctx: SheetCtx | null): HTMLElement {
  if (atom.startsWith('#')) return h('span', ctx ? 'f plain num' : 'num', atom.slice(1).replace('.', ','));
  if (atom === 'pi') return h('span', ctx ? 'f plain pi' : 'sym pi', 'π');
  if (!ctx) return symbolNode(atom);
  const info = SYMBOLS[atom];
  if (atom in ctx.givens) {
    const val = fmtGiven(ctx.givens[atom]);
    const unit = info?.unit ?? '';
    const tile = h('span', 'f tile given', h('span', 'tile-sym', symbolNode(atom)), h('span', 'tile-val', val, h('span', 'unit', unit)));
    tile.title = `${info?.label ?? atom}: ${val}${unit ? ' ' + unit : ''}`;
    return tile;
  }
  const hole = h('span', 'f tile hole' + (atom === ctx.asked ? ' asked' : ''), symbolNode(atom));
  hole.dataset.sym = atom;
  hole.title = info?.label ?? atom;
  return hole;
}

function handleAttrs(el: HTMLElement, o: Opts) {
  el.classList.add('exp-handle');
  el.dataset.eq = o.eq.id;
  el.dataset.side = o.side;
  el.title = UI.expTitle;
}

/** Eén factor met de macht die hier getoond wordt ("1" = geen macht). */
function renderFactor(f: Factor, shown: string, o: Opts, parens = true): HTMLElement {
  let base: HTMLElement;
  if (f.k === 'group') {
    const inner = renderTerms(f.terms, { ...o, nested: true, handleFid: null }, false);
    base = parens ? h('span', 'paren', h('span', 'pl', '('), inner, h('span', 'pr', ')')) : inner;
  } else base = renderAtom(f.atom, o.ctx);

  const sup = shown !== '1' ? h('sup', 'exp', shown) : null;
  if (sup && o.ctx && f.id === o.handleFid) handleAttrs(sup, o);
  if (!o.ctx) return sup ? h('span', 'pow', base, sup) : base;

  const fw = h('span', 'fw' + (sup ? ' pow' : '') + (f.k === 'group' ? ' grp' : ''), base);
  if (sup) fw.append(sup);
  fw.dataset.fid = f.id;
  fw.dataset.exp = String(f.exp);
  fw.dataset.fk = f.id;
  if (f.k === 'atom') fw.dataset.atom = f.atom;
  if (o.nested) fw.dataset.nested = '';
  return fw;
}

function product(list: Factor[], scale: number, o: Opts, parens = true): HTMLElement {
  if (!list.length) return h('span', 'num one', '1');
  const m = h('span', 'mul');
  list.forEach((f, i) => {
    if (i) m.append(op('·'));
    m.append(renderFactor(f, expText(f.exp * scale), o, parens));
  });
  return m;
}

/** Teller en noemer; met scale 2 of 3 de macht zoals ze onder de wortel staat. */
function fraction(list: Factor[], scale: number, o: Opts, key: string): HTMLElement {
  const num = list.filter((f) => f.exp > 0);
  const den = list.filter((f) => f.exp < 0);
  // Eén groep alleen onder een wortel: geen haakjes nodig, √(v₀² + 2·a·Δx).
  const bare = scale > 1 && !den.length && num.length === 1 && num[0].k === 'group' && Math.abs(num[0].exp * scale) === 1;
  if (!den.length) return product(num, scale, o, !bare);
  const fr = h('span', 'frac', h('span', 'frac-n', product(num, scale, o)), h('span', 'frac-d', product(den, scale, o)));
  if (o.ctx) fr.dataset.fk = key;
  return fr;
}

function radical(list: Factor[], n: 2 | 3, o: Opts): HTMLElement {
  const el = h('span', n === 2 ? 'sqrt' : 'sqrt cbrt');
  if (o.ctx) el.dataset.fk = `${o.tid}-r${n}`;
  const sign = h('span', 'root-sign', radicalSign());
  if (n === 3) sign.prepend(h('span', 'root-index', '3'));
  if (o.ctx && list.some((f) => f.id === o.handleFid)) {
    // De kant is één wortel: het wortelteken zelf is de greep.
    sign.classList.add('sqrt-handle');
    handleAttrs(sign, o);
  }
  el.append(sign, h('span', 'sqrt-body', fraction(list, n, { ...o, handleFid: null }, `${o.tid}-r${n}f`)));
  return el;
}

function renderTerm(t: Term, i: number, o: Opts, negHandle: boolean): HTMLElement {
  const el = h('span', 'term');
  const to: Opts = { ...o, tid: t.id };
  if (o.ctx) {
    el.dataset.tid = t.id;
    el.dataset.sign = t.sign === 1 ? '+' : '-';
    el.dataset.fk = t.id;
    if (o.nested) el.dataset.nested = '';
  }
  if (i > 0 || t.sign === -1) {
    const s = h('span', 'sign op' + (i === 0 ? ' lead' : ''), t.sign === -1 ? '−' : '+');
    if (negHandle) {
      s.classList.add('neg-handle');
      s.dataset.eq = o.eq.id;
      s.dataset.side = o.side;
      s.title = UI.negTitle;
    }
    el.append(s);
  }
  if (!t.facs.length) {
    el.append(h('span', 'num one', '1'));
    return el;
  }
  const whole = t.facs.filter((f) => ![2, 3].includes(expDen(f.exp)));
  const sq = t.facs.filter((f) => expDen(f.exp) === 2);
  const cb = t.facs.filter((f) => expDen(f.exp) === 3);
  const parts: HTMLElement[] = [];
  if (whole.length) parts.push(fraction(whole, 1, to, `${t.id}-frac`));
  if (sq.length) parts.push(radical(sq, 2, to));
  if (cb.length) parts.push(radical(cb, 3, to));
  parts.forEach((p, k) => {
    if (k) el.append(op('·'));
    el.append(p);
  });
  return el;
}

function renderTerms(terms: Term[], o: Opts, top: boolean): HTMLElement {
  const el = h('span', o.nested ? 'grp-body' : o.ctx ? 'side' : 'part');
  if (!terms.length) {
    const z = h('span', 'num zero', '0');
    if (o.ctx && top) z.dataset.fk = `${o.eq.id}${o.side}-zero`;
    el.append(z);
    return el;
  }
  const neg = top && !!o.ctx && canNegate(o.eq, o.side);
  terms.forEach((t, i) => el.append(renderTerm(t, i, o, neg && i === 0)));
  return el;
}

function renderSide(eq: Eq, side: Side, ctx: SheetCtx | null): HTMLElement {
  const handleFid = ctx && canRoot(eq, side) ? eq[side][0].facs[0].id : null;
  const el = renderTerms(eq[side], { eq, side, ctx, nested: false, tid: '', handleFid }, true);
  if (ctx) {
    el.dataset.eq = eq.id;
    el.dataset.side = side;
    el.dataset.terms = String(eq[side].length);
  }
  return el;
}

function renderRow(eq: Eq, ctx: SheetCtx): HTMLElement {
  const grip = h('span', 'grip', '⠿');
  grip.dataset.eq = eq.id;
  grip.title = UI.gripTitle;
  const sign = h('button', 'eqsign', '=') as HTMLButtonElement;
  sign.type = 'button';
  sign.dataset.eq = eq.id;
  sign.dataset.fk = `${eq.id}-sign`;
  sign.title = UI.signTitle;
  const e = h('span', 'eq', renderSide(eq, 'l', ctx), sign, renderSide(eq, 'r', ctx));
  const row = h('div', 'eq-row', grip, e);
  row.dataset.eq = eq.id;
  row.dataset.fk = `row-${eq.id}`;
  return row;
}

/** Een kaartje (enkel de formule) of een regel op het blad (greep, kanten, =-knop). */
export function renderEq(eq: Eq, mode: 'card' | 'sheet', ctx?: SheetCtx): HTMLElement {
  if (mode === 'sheet') return renderRow(eq, ctx ?? { givens: {}, asked: '' });
  return h('span', 'eq', renderSide(eq, 'l', null), op('='), renderSide(eq, 'r', null));
}
