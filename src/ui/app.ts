// De schermindeling rond het blad: het vraagstukpaneel, de formulelijst en de knoppen in de voet.

import type { Drawn } from '../content/draw';
import { FORMULAS, SKILLS } from '../content/formulas';
import { SYMBOLS } from '../content/symbols';
import { parseEq } from '../engine/expr';
import { fmtGiven } from '../engine/units';
import { UI } from '../texts';
import { h, renderEq, symbolNode } from './render';
import { type SheetHooks, SheetView } from './sheet';

let current: SheetView | null = null;
let wired = false;

const $ = (id: string) => document.getElementById(id)!;

/** De vaste formulelijst, gegroepeerd per thema (plus Drijven voor de boot). */
function renderList(list: HTMLElement) {
  if (list.querySelector('.card')) return;
  let n = 0;
  const mkId = () => `k${n++}`;
  const label = (g: string) => SKILLS.find((t) => t.id === g)?.label ?? 'Drijven';
  let group = '';
  let cards: HTMLElement | null = null;
  for (const f of FORMULAS) {
    if (f.group !== group || !cards) {
      group = f.group;
      cards = h('div', 'cards');
      list.append(h('h2', 'theme', label(group)), cards);
    }
    const card = h('button', 'card', h('span', 'card-name', f.name), renderEq(parseEq(f.src, mkId), 'card')) as HTMLButtonElement;
    card.type = 'button';
    card.dataset.formula = f.id;
    card.setAttribute('aria-label', UI.cardLabel(f.name));
    cards.append(card);
  }
}

/** Wat bovenaan het vraagstuk staat: "Vraagstuk n van N", of de pill "Voorbeeld". */
export interface Head { count?: string; pill?: string }

function renderProblem(el: HTMLElement, d: Drawn, top: Head) {
  const t = d.t;
  const count = h('span', 'count', top.count ?? '');
  count.id = 'count';
  count.hidden = !top.count;
  const head = h('div', 'problem-head', h('h1', '', t.title), count);
  if (top.pill) head.insertBefore(h('span', 'badge pill', top.pill), count);
  const text = h('p', 'problem-text', d.text);
  text.onclick = () => text.classList.toggle('open');
  const givens = h('div', 'givens');
  for (const g of t.givens) {
    const unit = SYMBOLS[g.sym]?.unit ?? '';
    const chip = h('span', 'chip', symbolNode(g.sym), `= ${fmtGiven(d.values[g.sym])}`, h('span', 'unit', unit));
    chip.title = g.label;
    givens.append(chip);
  }
  givens.append(h('span', 'chip asked-chip', UI.asked, symbolNode(t.asked), h('span', 'chip-label', `(${t.askedLabel})`)));
  el.replaceChildren(head, text, givens);
}

function wire() {
  if (wired) return;
  wired = true;
  $('undo').addEventListener('click', () => current?.undo());
  $('clear').addEventListener('click', () => current?.clear());
  $('compute').addEventListener('click', () => current?.compute());
  $('tip').addEventListener('click', () => current?.hint());
}

/** Toont één vraagstuk: vult #problem, #list en #sheet, met een nieuw blad. */
export function showProblem(d: Drawn, hooks: SheetHooks, formulas: readonly string[], top: Head = {}): SheetView {
  current?.destroy();
  wire();
  renderList($('list'));
  renderProblem($('problem'), d, top);
  current = new SheetView($('sheet'), $('list'), d, hooks, formulas);
  return current;
}

/** De tekst op de knop Volgende: bij het laatste vraagstuk "Bekijk je resultaat". */
export function setNextLabel(last: boolean) {
  const next = $('next');
  if (last) next.textContent = UI.nextLast;
  else next.replaceChildren('Volgende', h('span', 'long', ' vraagstuk'), ' →');
}

/** Het eindscherm: het blad verdwijnt, enkel "Klaar! x van de N zonder hulp." blijft (geen herstartknop). */
export function showEnd(x: number, total: number) {
  current?.destroy();
  current = null;
  (document.querySelector('main.app') as HTMLElement).hidden = true;
  const end = $('end');
  const title = h('h1', '', UI.end(x, total));
  title.tabIndex = -1;
  end.replaceChildren(h('div', 'end-card', h('div', 'end-icon', '🏁'), title));
  end.hidden = false;
  title.focus();
}
