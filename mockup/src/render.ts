// Formules tekenen in HTML: kaartjes in de lijst, en regels op het blad met grijpbare factoren.

import { type Expr, fmt } from './algebra';
import { type Given, SYMBOLS } from './model';
import { canRoot, type Eq, type Fac, type Side } from './sheet';

export function h(tag: string, cls?: string, ...kids: (Node | string)[]): HTMLElement {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  el.append(...kids);
  return el;
}

export function symbolNode(s: string): HTMLElement {
  const info = SYMBOLS[s];
  const el = h('span', 'sym', info?.base ?? s);
  if (info?.sub) el.append(h('sub', '', info.sub));
  return el;
}

export function givenText(g: Given): string {
  return g.text ?? fmt(g.value);
}

const op = (t: string) => h('span', 'op', t);

function sqrtSign(): SVGSVGElement {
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

// ---------- Kaartjes in de lijst ----------

function renderExpr(e: Expr): HTMLElement {
  switch (e.k) {
    case 'num':
      return h('span', 'num', String(e.n).replace('.', ','));
    case 'sym':
      return e.s === 'pi' ? h('span', 'sym pi', 'π') : symbolNode(e.s);
    case 'mul': {
      const el = h('span', 'mul');
      e.f.forEach((f, i) => {
        if (i) el.append(op('·'));
        el.append(renderExpr(f));
      });
      return el;
    }
    case 'frac':
      return h('span', 'frac', h('span', 'frac-n', renderExpr(e.n)), h('span', 'frac-d', renderExpr(e.d)));
    case 'pow':
      return h('span', 'pow', renderExpr(e.b), h('sup', '', String(e.e)));
    case 'sqrt':
      return h('span', 'sqrt', sqrtSign(), h('span', 'sqrt-body', renderExpr(e.a)));
  }
}

export function renderCardEquation(l: Expr, r: Expr): HTMLElement {
  return h('span', 'eq', renderExpr(l), op('='), renderExpr(r));
}

// ---------- Regels op het blad ----------

export interface SheetCtx {
  givens: Map<string, Given>;
  asked: string;
}

/** Eén factor: een tegel (gegeven of gat), of een getal/π. Met een exponent erbij als die niet 1 is. */
function renderFac(f: Fac, shownExp: number, ctx: SheetCtx, handle: { eq: string; side: Side } | null): HTMLElement {
  let base: HTMLElement;
  const g = ctx.givens.get(f.atom);
  if (f.atom.startsWith('#')) {
    base = h('span', 'f plain num', f.atom.slice(1).replace('.', ','));
  } else if (f.atom === 'pi') {
    base = h('span', 'f plain pi', 'π');
  } else if (g) {
    base = h(
      'span',
      'f tile given',
      h('span', 'tile-sym', symbolNode(f.atom)),
      h('span', 'tile-val', givenText(g), h('span', 'unit', g.unit)),
    );
    base.title = `${g.label}: ${givenText(g)} ${g.unit}`;
  } else {
    base = h('span', 'f tile hole' + (f.atom === ctx.asked ? ' asked' : ''), symbolNode(f.atom));
    base.dataset.sym = f.atom;
    base.title = SYMBOLS[f.atom]?.label ?? f.atom;
  }
  base.dataset.fid = f.id;
  base.dataset.atom = f.atom;

  let outer = base;
  if (shownExp !== 1) {
    const sup = h('sup', 'exp', String(shownExp));
    if (handle) {
      sup.classList.add('exp-handle');
      sup.dataset.eq = handle.eq;
      sup.dataset.side = handle.side;
      sup.title = 'Sleep naar de andere kant: wortel trekken aan beide kanten';
    }
    outer = h('span', 'pow', base, sup);
  }
  outer.classList.add('fw');
  outer.dataset.fid = f.id;
  outer.dataset.atom = f.atom;
  outer.dataset.exp = String(f.exp);
  outer.dataset.fk = f.id;
  return outer;
}

/** Eén kant: teller en noemer met de gehele machten, daarachter een wortel met de halve. */
function renderSide(eq: Eq, side: Side, ctx: SheetCtx): HTMLElement {
  const facs = eq[side];
  const el = h('span', 'side');
  el.dataset.eq = eq.id;
  el.dataset.side = side;
  const key = `${eq.id}${side}`;
  if (!facs.length) {
    const one = h('span', 'num one', '1');
    one.dataset.fk = `${key}-one`;
    el.append(one);
    return el;
  }
  const rootable = canRoot(eq, side);
  const handle = rootable ? { eq: eq.id, side } : null;

  const product = (list: Fac[], scale: number) => {
    if (!list.length) return h('span', 'num', '1');
    const m = h('span', 'mul');
    list.forEach((f, i) => {
      if (i) m.append(op('·'));
      m.append(renderFac(f, Math.abs(f.exp * scale), ctx, scale === 1 ? handle : null));
    });
    return m;
  };
  const fraction = (list: Fac[], scale: number, k: string) => {
    const num = list.filter((f) => f.exp > 0);
    const den = list.filter((f) => f.exp < 0);
    if (!den.length) return product(num, scale);
    const fr = h('span', 'frac', h('span', 'frac-n', product(num, scale)), h('span', 'frac-d', product(den, scale)));
    fr.dataset.fk = k;
    return fr;
  };

  const whole = facs.filter((f) => Number.isInteger(f.exp));
  const half = facs.filter((f) => !Number.isInteger(f.exp));
  if (whole.length) el.append(fraction(whole, 1, `${key}-frac`));
  if (half.length) {
    if (whole.length) el.append(op('·'));
    const sign = sqrtSign();
    const sq = h('span', 'sqrt');
    sq.dataset.fk = `${key}-sqrt`;
    if (rootable) {
      // √v alleen aan één kant: het wortelteken naar de overkant slepen kwadrateert beide kanten.
      const hd = h('span', 'sqrt-handle exp-handle');
      hd.dataset.eq = eq.id;
      hd.dataset.side = side;
      hd.title = 'Sleep naar de andere kant: beide kanten kwadrateren';
      hd.append(sign);
      sq.append(hd);
    } else {
      sq.append(sign);
    }
    sq.append(h('span', 'sqrt-body', fraction(half, 2, `${key}-sqfrac`)));
    el.append(sq);
  }
  return el;
}

export function renderRow(eq: Eq, ctx: SheetCtx): HTMLElement {
  const grip = h('span', 'grip', '⠿');
  grip.dataset.eq = eq.id;
  grip.title = 'Sleep deze formule in een gat van een andere formule, of van het blad om ze te wissen';
  const sign = h('button', 'eqsign', '=') as HTMLButtonElement;
  sign.type = 'button';
  sign.dataset.eq = eq.id;
  sign.dataset.fk = `${eq.id}-sign`;
  sign.title = 'Tik om links en rechts om te wisselen';
  const e = h('span', 'eq', renderSide(eq, 'l', ctx), sign, renderSide(eq, 'r', ctx));
  const row = h('div', 'eq-row', grip, e);
  row.dataset.eq = eq.id;
  row.dataset.fk = `row-${eq.id}`;
  return row;
}
