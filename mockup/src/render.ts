// Formules tekenen in HTML: tegels, breuken, machten, wortels en substitutieblokjes.

import { type Expr, fmt } from './algebra';
import { type Given, SYMBOLS } from './model';

export type Mode = 'card' | 'sheet' | 'plain' | 'values';

export interface RenderCtx {
  mode: Mode;
  givens?: Map<string, Given>;
  asked?: string;
  cancelled?: Set<string>;
  depth?: number;
}

function h(tag: string, cls?: string, ...kids: (Node | string)[]): HTMLElement {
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

/** Is de uitdrukking één "blok" (tegel, groep), zodat een macht geen haakjes nodig heeft? */
function isAtomic(e: Expr, ctx: RenderCtx): boolean {
  if (e.k === 'sym' || e.k === 'num') {
    if (ctx.mode === 'values' && e.k === 'sym') {
      const g = ctx.givens?.get(e.s);
      return !g || !givenText(g).includes('×');
    }
    return true;
  }
  return false;
}

export function renderExpr(e: Expr, ctx: RenderCtx): HTMLElement {
  switch (e.k) {
    case 'num':
      return h('span', 'num', String(e.n).replace('.', ','));
    case 'sym':
      return renderSym(e, ctx);
    case 'mul': {
      const el = h('span', 'mul');
      e.f.forEach((f, i) => {
        if (i) el.append(op('·'));
        el.append(renderExpr(f, ctx));
      });
      return el;
    }
    case 'frac':
      return h('span', 'frac', h('span', 'frac-n', renderExpr(e.n, ctx)), h('span', 'frac-d', renderExpr(e.d, ctx)));
    case 'pow': {
      const base = renderExpr(e.b, ctx);
      const wrapped = isAtomic(e.b, ctx) ? base : h('span', 'paren', h('span', 'pl', '('), base, h('span', 'pr', ')'));
      return h('span', 'pow', wrapped, h('sup', '', String(e.e)));
    }
    case 'sqrt': {
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.setAttribute('viewBox', '0 0 10 20');
      svg.setAttribute('preserveAspectRatio', 'none');
      svg.setAttribute('class', 'sqrt-sign');
      svg.setAttribute('aria-hidden', 'true');
      const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      path.setAttribute('d', 'M0.5 12 L3 10.5 L6 19.2 L9.6 0.6 L10 0.6');
      svg.append(path);
      const el = h('span', 'sqrt');
      el.append(svg, h('span', 'sqrt-body', renderExpr(e.a, ctx)));
      return el;
    }
    case 'group': {
      const depth = ctx.depth ?? 0;
      const el = h('span', `grp d${depth % 3}`, renderExpr(e.e, { ...ctx, depth: depth + 1 }));
      el.dataset.step = String(e.step);
      el.dataset.key = e.key;
      if (ctx.mode === 'sheet') {
        el.tabIndex = 0;
        el.setAttribute('role', 'button');
        el.setAttribute('aria-label', 'Ingevoegde formule. Sleep weg of druk Delete om ze eruit te halen.');
      }
      return el;
    }
  }
}

function renderSym(e: Extract<Expr, { k: 'sym' }>, ctx: RenderCtx): HTMLElement {
  if (e.s === 'pi') return h('span', 'sym pi', 'π');
  const g = ctx.givens?.get(e.s);
  if (ctx.mode === 'card' || ctx.mode === 'plain') return symbolNode(e.s);
  if (ctx.mode === 'values') {
    if (!g) return symbolNode(e.s);
    return h('span', 'val', givenText(g));
  }
  // Het blad: elk symbool is een tegel.
  const cancelled = ctx.cancelled?.has(e.s) ? ' cancelled' : '';
  let el: HTMLElement;
  if (g) {
    el = h(
      'span',
      'tile given' + cancelled,
      h('span', 'tile-sym', symbolNode(e.s)),
      h('span', 'tile-val', givenText(g), h('span', 'unit', g.unit)),
    );
    el.title = `${g.label}: ${givenText(g)} ${g.unit}`;
  } else {
    const asked = ctx.asked === e.s ? ' asked' : '';
    el = h('span', 'tile hole' + asked + cancelled, symbolNode(e.s));
    el.setAttribute('role', 'button');
    el.setAttribute('aria-label', `Gat: ${SYMBOLS[e.s]?.label ?? e.s}`);
    el.tabIndex = -1;
  }
  el.dataset.sym = e.s;
  if (e.key) el.dataset.key = e.key;
  return el;
}

export function renderEquation(l: Expr, r: Expr, ctx: RenderCtx): HTMLElement {
  return h('span', 'eq', renderExpr(l, ctx), op('='), renderExpr(r, ctx));
}
