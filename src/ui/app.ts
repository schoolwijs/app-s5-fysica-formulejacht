// De schermindeling rond het blad: het vraagstukpaneel, de formulelijst en de knoppen in de voet.

import type { Drawn } from '../content/draw';
import { CATEGORIES, type CategoryId, formulasFor, type ListGroup, listFor } from '../content/formulas';
import { SYMBOLS } from '../content/symbols';
import { parseEq } from '../engine/expr';
import { fmtGiven } from '../engine/units';
import { UI } from '../texts';
import { h, renderEq, symbolNode } from './render';
import { type SheetHooks, SheetView } from './sheet';

let current: SheetView | null = null;
let wired = false;
/** De versie van de app, klein in een hoek van het keuzescherm en het eindscherm; null: geen versie. */
let version: string | null = null;

const $ = (id: string) => document.getElementById(id)!;

export function setVersion(v: string | null) {
  version = v;
}

const versionLine = (): HTMLElement[] => (version ? [h('p', 'version', UI.version(version))] : []);

/** Welke formules in de lijst staan: die van de onderwerpen, plus `extra` (de boot: de Archimedeskracht). */
export interface Shelf { cats: readonly CategoryId[]; extra?: readonly string[] }

let listKey = '';

/** De formulelijst: een kop per onderwerp. Enkel opnieuw opgebouwd als de onderwerpen veranderen. */
function renderList(list: HTMLElement, shelf: Shelf) {
  const key = [...shelf.cats, '|', ...(shelf.extra ?? [])].join(',');
  if (key === listKey && list.querySelector('.card')) return;
  listKey = key;
  let n = 0;
  const mkId = () => `k${n++}`;
  const groups: ListGroup[] = listFor(shelf.cats, shelf.extra);
  list.replaceChildren();
  for (const g of groups) {
    const cards = h('div', 'cards');
    list.append(h('h2', 'theme', g.label), cards);
    for (const f of g.formulas) {
      const card = h('button', 'card', h('span', 'card-name', f.name), renderEq(parseEq(f.src, mkId), 'card')) as HTMLButtonElement;
      card.type = 'button';
      card.dataset.formula = f.id;
      card.setAttribute('aria-label', UI.cardLabel(f.name));
      cards.append(card);
    }
  }
  list.scrollTop = 0;
  list.scrollLeft = 0;
}

/** Wat bovenaan het vraagstuk staat: "Vraagstuk n van N", of de pill "Voorbeeld". `skip`: de knop Tutorial overslaan. */
export interface Head { count?: string; pill?: string; skip?: () => void }

/** Het vraagstuk is weg of vervangen: de focus gaat naar de titel van het nieuwe, zodat een schermlezer verder kan. */
const focusProblem = () => (document.querySelector('#problem h1') as HTMLElement | null)?.focus();

/** Wat Tutorial overslaan (rechtsboven op het blad, enkel bij het voorbeeld) doet; null: de knop is verborgen. */
let onSkip: (() => void) | null = null;

function setSkip(go: (() => void) | null) {
  onSkip = go;
  $('skip').hidden = !go;
}

/** Verbergt Tutorial overslaan (het voorbeeld is opgelost: Volgende doet hetzelfde). */
export function hideSkip() {
  setSkip(null);
}

function renderProblem(el: HTMLElement, d: Drawn, top: Head) {
  const t = d.t;
  const count = h('span', 'count', top.count ?? '');
  count.id = 'count';
  count.hidden = !top.count;
  const title = h('h1', '', t.title);
  title.tabIndex = -1; // focus na het keuzescherm
  const head = h('div', 'problem-head', title, count);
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
  $('skip').addEventListener('click', () => {
    const go = onSkip;
    if (!go) return;
    go();
    focusProblem(); // de knop is weg
  });
}

/** Toont één vraagstuk: vult #problem, #list (de formules van `shelf`) en #sheet, met een nieuw blad. */
export function showProblem(d: Drawn, hooks: SheetHooks, shelf: Shelf, top: Head = {}): SheetView {
  current?.destroy();
  wire();
  renderList($('list'), shelf);
  renderProblem($('problem'), d, top);
  setSkip(top.skip ?? null);
  current = new SheetView($('sheet'), $('list'), d, hooks, formulasFor(shelf.cats, shelf.extra));
  return current;
}

/**
 * Het keuzescherm bij vrij oefenen: de onderwerpen als aan/uit-knoppen. Niets staat aan: de leerling kiest zelf.
 * Start werkt pas met minstens één onderwerp; zonder keuze blijft Start bereikbaar en zegt het waarom.
 */
export function showChoose(onStart: (cats: CategoryId[]) => void) {
  const app = document.querySelector('main.app') as HTMLElement;
  const el = $('choose');
  const picked = new Set<CategoryId>();
  const title = h('h1', '', UI.chooseTitle);
  title.id = 'choose-title';
  title.tabIndex = -1;
  const question = h('p', 'choose-q', UI.chooseQuestion);
  question.id = 'choose-q';
  const note = h('p', 'choose-note', '');
  note.id = 'choose-note';
  note.setAttribute('role', 'status');
  const start = h('button', 'btn primary start', UI.start) as HTMLButtonElement;
  start.type = 'button';
  start.setAttribute('aria-describedby', 'choose-note');
  const update = () => {
    start.setAttribute('aria-disabled', String(picked.size === 0));
    note.textContent = picked.size ? '' : UI.chooseNone;
  };
  const tiles = CATEGORIES.map((c) => {
    const b = h('button', 'cat', h('span', 'cat-label', c.label), h('span', 'cat-about', c.about)) as HTMLButtonElement;
    b.type = 'button';
    b.dataset.category = c.id;
    b.setAttribute('aria-pressed', String(picked.has(c.id)));
    b.addEventListener('click', () => {
      if (picked.has(c.id)) picked.delete(c.id);
      else picked.add(c.id);
      b.setAttribute('aria-pressed', String(picked.has(c.id)));
      update();
    });
    return b;
  });
  const grid = h('div', 'cat-grid', ...tiles);
  grid.setAttribute('role', 'group');
  grid.setAttribute('aria-labelledby', 'choose-q');
  start.addEventListener('click', () => {
    if (!picked.size) return;
    el.hidden = true;
    app.hidden = false;
    onStart(CATEGORIES.filter((c) => picked.has(c.id)).map((c) => c.id));
    focusProblem(); // de knop is weg
  });
  el.replaceChildren(h('div', 'choose-card', title, question, grid, h('div', 'choose-foot', note, start), ...versionLine()));
  update();
  app.hidden = true;
  el.hidden = false;
  title.focus();
}

/** Verkennen springt naar het blad: het keuzescherm of het eindscherm gaat weg. De focus blijft in de balk van Schoolwijs. */
export function showApp() {
  $('choose').hidden = true;
  $('end').hidden = true;
  (document.querySelector('main.app') as HTMLElement).hidden = false;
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
  end.replaceChildren(h('div', 'end-card', h('div', 'end-icon', '🏁'), title, ...versionLine()));
  end.hidden = false;
  title.focus();
}
