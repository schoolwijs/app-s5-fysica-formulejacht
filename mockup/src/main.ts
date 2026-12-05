import './style.css';
import {
  analyze,
  type Analysis,
  buildSheet,
  type Equation,
  evaluateMono,
  fmt,
  formulaSymbols,
  isolate,
  monoToExpr,
  parseEquation,
  type SheetState,
  solveFormulaFor,
  unitOf,
} from './algebra';
import { type DragSpec, enableDrag, Ghost, motionOK, type Target } from './drag';
import { FORMULAS, PROBLEMS, SYMBOLS } from './model';
import { givenText, renderEquation, renderExpr, symbolNode } from './render';

// ---------- Toestand ----------

let pIndex = 0;
let state: SheetState = { base: null, steps: [] };
let history: SheetState[] = [];
let nextId = 1;
let picked: string | null = null;
let selected: number | null = null;
let current: { eq: Equation | null; analysis: Analysis | null } = { eq: null, analysis: null };

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const problemEl = $('problem');
const sheetEl = $('sheet');
const scrollEl = $('sheet-scroll');
const feedbackEl = $('feedback');
const listEl = $('list');
const undoBtn = $<HTMLButtonElement>('undo');
const clearBtn = $<HTMLButtonElement>('clear');
const nextBtn = $<HTMLButtonElement>('next');
const live = $('live');

const problem = () => PROBLEMS[pIndex];
const givens = () => new Map(problem().givens.map((g) => [g.sym, g]));
const values = () => Object.fromEntries(problem().givens.map((g) => [g.sym, g.value]));
const isLocked = (s: string) => s === 'pi' || givens().has(s);
const formula = (id: string) => FORMULAS.find((f) => f.id === id)!;
const srcOf = (id: string) => formula(id).src;

function h(tag: string, cls?: string, ...kids: (Node | string)[]): HTMLElement {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  el.append(...kids);
  return el;
}

function say(msg: string) {
  live.textContent = '';
  requestAnimationFrame(() => (live.textContent = msg));
}

let toastTimer = 0;
function toast(msg: string) {
  const old = feedbackEl.querySelector('.toast');
  old?.remove();
  const t = h('div', 'toast', msg);
  feedbackEl.prepend(t);
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => t.remove(), 2600);
  say(msg);
}

// ---------- Vraagstuk en formulelijst ----------

function renderProblem() {
  const p = problem();
  const tabs = h('nav', 'tabs');
  PROBLEMS.forEach((q, i) => {
    const b = h('button', 'tab' + (i === pIndex ? ' on' : ''), String(i + 1)) as HTMLButtonElement;
    b.type = 'button';
    b.title = q.title;
    b.onclick = () => loadProblem(i);
    tabs.append(b);
  });
  const asked = h('span', 'chip asked-chip', 'Gevraagd:', symbolNode(p.asked), h('span', 'chip-label', `(${p.askedLabel})`));
  const head = h('div', 'problem-head', h('span', 'badge', 'Mockup'), h('h1', '', p.title), tabs);
  const text = h('p', 'problem-text', p.text);
  text.onclick = () => text.classList.toggle('open');
  const gv = h('div', 'givens');
  for (const g of p.givens) {
    const chip = h('span', 'chip', symbolNode(g.sym), `= ${givenText(g)}`, h('span', 'unit', g.unit));
    chip.title = g.label;
    gv.append(chip);
  }
  gv.append(asked);
  problemEl.replaceChildren(head, text, gv);
}

function renderList() {
  listEl.replaceChildren();
  let theme = '';
  let group: HTMLElement | null = null;
  for (const f of FORMULAS) {
    if (f.theme !== theme) {
      theme = f.theme;
      listEl.append(h('h2', 'theme', theme));
      group = h('div', 'cards');
      listEl.append(group);
    }
    const eq = parseEquation(f.src);
    const card = h('button', 'card', h('span', 'card-name', f.name), renderEquation(eq.l, eq.r, { mode: 'card' }));
    (card as HTMLButtonElement).type = 'button';
    card.dataset.formula = f.id;
    card.setAttribute('aria-label', `${f.name}. Kies om in te voegen.`);
    card.onclick = () => togglePick(f.id);
    group!.append(card);
  }
}

// ---------- Het blad ----------

function renderSheet() {
  const built = buildSheet(state, srcOf, isLocked);
  state = { ...state, steps: built.steps };
  current = { eq: built.eq, analysis: built.eq ? analyze(built.eq, isLocked) : null };

  if (!built.eq) {
    const drop = h('div', 'empty-drop', h('span', 'empty-icon', '＋'), h('span', '', 'Sleep een formule naar het blad'));
    drop.setAttribute('role', 'button');
    drop.tabIndex = picked ? 0 : -1;
    drop.onclick = () => picked && tapPlace(null, drop);
    drop.onkeydown = (e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), drop.click());
    scrollEl.replaceChildren(drop);
    sheetEl.classList.add('empty');
  } else {
    sheetEl.classList.remove('empty');
    const a = current.analysis!;
    const eqEl = renderEquation(built.eq.l, built.eq.r, {
      mode: 'sheet',
      givens: givens(),
      asked: problem().asked,
      cancelled: new Set(a.cancelled),
    });
    const grip = h('span', 'grip', '⠿');
    grip.title = 'Sleep weg om het blad leeg te maken';
    grip.dataset.grip = '1';
    const wrap = h('div', 'eq-wrap', grip, eqEl);
    scrollEl.replaceChildren(wrap);
    assignFlipKeys(eqEl, 'eq');
    fitEquation(wrap, eqEl);
  }
  markTargets();
  updateFades();
  renderFeedback();
  undoBtn.disabled = history.length === 0;
  clearBtn.disabled = !state.base;
}

/** Elke tekst/operator krijgt een sleutel volgens zijn plaats, zodat de animatie hem kan volgen. */
function assignFlipKeys(el: HTMLElement, key: string) {
  el.dataset.fk = el.dataset.key ?? key;
  Array.from(el.children).forEach((c, i) => {
    if (c instanceof HTMLElement) assignFlipKeys(c, `${el.dataset.fk}>${i}`);
  });
}

function fitEquation(wrap: HTMLElement, eqEl: HTMLElement) {
  eqEl.style.fontSize = '';
  const avail = scrollEl.clientWidth - 48;
  const w = wrap.scrollWidth;
  if (w > avail) eqEl.style.fontSize = `${Math.max(0.8, avail / w)}em`;
}

function updateFades() {
  const s = scrollEl;
  sheetEl.classList.toggle('fade-l', s.scrollLeft > 2);
  sheetEl.classList.toggle('fade-r', s.scrollLeft + s.clientWidth < s.scrollWidth - 2);
}
scrollEl.addEventListener('scroll', () => {
  updateFades();
  positionRemoveButton();
});
window.addEventListener('resize', () => renderSheet());

function holes(): HTMLElement[] {
  return Array.from(scrollEl.querySelectorAll<HTMLElement>('.tile.hole'));
}

function canPlace(formulaId: string, sym: string): boolean {
  return formulaSymbols(srcOf(formulaId)).has(sym) && solveFormulaFor(srcOf(formulaId), sym) !== null;
}

/** Bij een gekozen formule (tikken of slepen): de geldige gaten oplichten. */
function markTargets(formulaId: string | null = picked) {
  for (const el of holes()) {
    const ok = !!formulaId && canPlace(formulaId, el.dataset.sym!);
    el.classList.toggle('valid', ok);
    el.classList.toggle('invalid', !!formulaId && !ok);
    el.tabIndex = ok && picked ? 0 : -1;
  }
  sheetEl.classList.toggle('accepting', !!formulaId && !state.base);
  document.querySelectorAll<HTMLElement>('.card').forEach((c) => c.classList.toggle('picked', c.dataset.formula === picked));
  document.body.classList.toggle('has-pick', !!picked);
  scrollEl.querySelectorAll<HTMLElement>('.grp').forEach((g) => g.classList.toggle('selected', Number(g.dataset.step) === selected));
  positionRemoveButton();
}

// ---------- Terugkoppeling ----------

function renderFeedback() {
  feedbackEl.querySelectorAll(':scope > :not(.toast)').forEach((n) => n.remove());
  nextBtn.hidden = true;
  sheetEl.classList.remove('solved', 'wrong');
  const a = current.analysis;
  if (!a) {
    feedbackEl.append(h('div', 'hint', 'Kies een formule die past bij wat je weet of zoekt, en sleep ze naar het blad.'));
    return;
  }
  const row = h('div', 'fb-row');
  for (const s of a.cancelled) row.append(h('span', 'chip gone', symbolNode(s), 'valt weg'));

  if (a.unknowns.length === 1) {
    const u = a.unknowns[0];
    const iso = isolate(a.mono, u)!;
    const res = evaluateMono(iso, values());
    const unit = unitOf(res.dim);
    const p = problem();
    if (u === p.asked) {
      const expected = p.answer(values());
      const ok = Math.abs(res.value / expected - 1) < 0.01;
      if (ok) {
        const expr = monoToExpr(iso);
        const deriv = h(
          'div',
          'deriv',
          h('span', 'check', '✓'),
          symbolNode(u),
          h('span', 'op', '='),
          renderExpr(expr, { mode: 'plain' }),
          h('span', 'op', '='),
          renderExpr(expr, { mode: 'values', givens: givens() }),
          h('span', 'op', '='),
          h('strong', 'result', `${fmt(res.value)} ${unit}`),
        );
        feedbackEl.append(deriv);
        sheetEl.classList.add('solved');
        nextBtn.hidden = false;
        say(`Juist! ${SYMBOLS[u].label} is ${fmt(res.value)} ${unit}.`);
      } else {
        feedbackEl.append(
          h(
            'div',
            'wrong-box',
            h('span', 'result struck', symbolNode(u), ` = ${fmt(res.value)} ${unit}`),
            h('span', '', 'Dat klopt niet. Past elke formule bij deze situatie?'),
          ),
        );
        sheetEl.classList.add('wrong');
      }
    } else {
      row.append(h('span', 'chip info', '→', symbolNode(u), `= ${fmt(res.value)} ${unit}`));
    }
  }
  if (row.childElementCount) feedbackEl.prepend(row);
}

// ---------- Handelingen ----------

function snapshotRects(): Map<string, DOMRect> {
  const m = new Map<string, DOMRect>();
  scrollEl.querySelectorAll<HTMLElement>('[data-fk]').forEach((el) => m.set(el.dataset.fk!, el.getBoundingClientRect()));
  return m;
}

/** FLIP: alles schuift vloeiend naar zijn nieuwe plaats; het nieuwe blokje ploept open. */
function playFlip(before: Map<string, DOMRect>, pop?: { step: number; from: DOMRect }) {
  if (!motionOK()) return;
  const deltas = new Map<HTMLElement, [number, number]>();
  scrollEl.querySelectorAll<HTMLElement>('[data-fk]').forEach((el) => {
    const old = before.get(el.dataset.fk!);
    const now = el.getBoundingClientRect();
    if (pop && el.classList.contains('grp') && Number(el.dataset.step) === pop.step && !before.has(el.dataset.fk!)) {
      const dx = pop.from.left + pop.from.width / 2 - (now.left + now.width / 2);
      const dy = pop.from.top + pop.from.height / 2 - (now.top + now.height / 2);
      const s = Math.max(0.3, Math.min(1, pop.from.width / now.width));
      deltas.set(el, [dx, dy]);
      el.animate(
        [
          { transform: `translate(${dx}px, ${dy}px) scale(${s})`, opacity: 0.5 },
          { transform: 'none', opacity: 1 },
        ],
        { duration: 420, easing: 'cubic-bezier(.34,1.56,.64,1)' },
      );
      el.classList.add('just-added');
      setTimeout(() => el.classList.remove('just-added'), 900);
      return;
    }
    if (!old) {
      // Nieuw: een gat dat terugkomt, of een operator.
      if (!el.closest('.grp.just-added')) {
        el.animate([{ opacity: 0, transform: 'scale(.6)' }, { opacity: 1, transform: 'none' }], {
          duration: 260,
          easing: 'cubic-bezier(.34,1.56,.64,1)',
        });
      }
      return;
    }
    let dx = old.left - now.left;
    let dy = old.top - now.top;
    // Relatief t.o.v. de dichtste ouder die zelf al beweegt.
    let p = el.parentElement;
    while (p && p !== scrollEl) {
      const d = deltas.get(p);
      if (d) {
        dx -= d[0];
        dy -= d[1];
        break;
      }
      p = p.parentElement;
    }
    deltas.set(el, [old.left - now.left, old.top - now.top]);
    if (Math.abs(dx) + Math.abs(dy) < 0.5) return;
    el.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }], {
      duration: 300,
      easing: 'cubic-bezier(.2,.8,.2,1)',
    });
  });
}

function commit(next: SheetState, pop?: { step: number; from: DOMRect }) {
  history.push(state);
  const before = snapshotRects();
  state = next;
  selected = null;
  renderSheet();
  playFlip(before, pop);
  if (pop && 'vibrate' in navigator) navigator.vibrate?.(8);
}

function place(formulaId: string, target: string | null, from: DOMRect) {
  picked = null;
  if (!state.base || target === null) {
    commit({ base: formulaId, steps: [] });
    say(`${formula(formulaId).name} staat op het blad.`);
    return;
  }
  const id = nextId++;
  commit({ base: state.base, steps: [...state.steps, { id, formula: formulaId, target }] }, { step: id, from });
  say(`${formula(formulaId).name} ingevoegd voor ${SYMBOLS[target].label}.`);
}

function removeStep(stepId: number) {
  if (stepId === 0) commit({ base: null, steps: [] });
  else commit({ base: state.base, steps: state.steps.filter((s) => s.id !== stepId) });
  say('Formule eruit gehaald.');
}

function undo() {
  const prev = history.pop();
  if (!prev) return;
  const before = snapshotRects();
  state = prev;
  picked = null;
  selected = null;
  renderSheet();
  playFlip(before);
  say('Stap teruggezet.');
}

function togglePick(id: string) {
  picked = picked === id ? null : id;
  selected = null;
  markTargets();
  if (picked) {
    const first = holes().find((el) => el.classList.contains('valid'));
    if (!state.base) say('Tik op het blad om de formule te plaatsen.');
    else if (first) say('Kies een gat om de formule in te voegen.');
    else toast(`${formula(id).name} past op geen enkel gat in je formule.`);
  }
}

/** Tikken: de formule vliegt van haar kaartje naar het gat. */
async function tapPlace(sym: string | null, targetEl: HTMLElement) {
  const id = picked!;
  const card = listEl.querySelector<HTMLElement>(`[data-formula="${id}"]`)!;
  const ghost = new Ghost(card);
  const r = targetEl.getBoundingClientRect();
  await ghost.flyTo(sym ? r : centerRect(r), { ms: 220, fade: 0.3 });
  ghost.remove();
  place(id, sym, r);
}

function centerRect(r: DOMRect) {
  return new DOMRect(r.left + r.width / 2 - 60, r.top + r.height / 2 - 24, 120, 48);
}

// "Haal eruit" bij een gekozen blokje.
const removeBtn = h('button', 'remove-btn', '✕ Haal eruit') as HTMLButtonElement;
removeBtn.type = 'button';
removeBtn.onclick = (e) => {
  e.stopPropagation();
  if (selected !== null) removeStep(selected);
};

function positionRemoveButton() {
  const g = selected !== null ? scrollEl.querySelector<HTMLElement>(`.grp[data-step="${selected}"]`) : null;
  if (!g) {
    removeBtn.remove();
    return;
  }
  const wrap = scrollEl.querySelector('.eq-wrap');
  if (!wrap) return;
  if (removeBtn.parentElement !== sheetEl) sheetEl.append(removeBtn);
  const gr = g.getBoundingClientRect();
  const sr = sheetEl.getBoundingClientRect();
  removeBtn.style.left = `${Math.max(4, gr.left - sr.left + gr.width / 2)}px`;
  removeBtn.style.top = `${Math.max(4, gr.top - sr.top - 6)}px`;
}

// Klikken en tikken op het blad.
scrollEl.addEventListener('click', (e) => {
  const t = e.target as HTMLElement;
  const hole = t.closest<HTMLElement>('.tile.hole');
  if (picked && hole) {
    if (hole.classList.contains('valid')) void tapPlace(hole.dataset.sym!, hole);
    else toast(`Deze formule bevat geen ${SYMBOLS[hole.dataset.sym!].base}${SYMBOLS[hole.dataset.sym!].sub ? '_' + SYMBOLS[hole.dataset.sym!].sub : ''}.`);
    return;
  }
  const grp = t.closest<HTMLElement>('.grp');
  if (grp) {
    // Eerste tik: het binnenste blokje. Nog eens tikken: het blokje erboven.
    const sel = selected !== null ? grp.closest<HTMLElement>(`.grp[data-step="${selected}"]`) : null;
    const nextUp = sel ? sel.parentElement?.closest<HTMLElement>('.grp') : grp;
    selected = nextUp ? Number(nextUp.dataset.step) : null;
    picked = null;
    markTargets();
    if (nextUp?.parentElement?.closest('.grp')) say('Tik nog eens om het grotere blokje te kiezen.');
    return;
  }
  if (picked || selected !== null) {
    picked = null;
    selected = null;
    markTargets();
  }
});

scrollEl.addEventListener('keydown', (e) => {
  const t = e.target as HTMLElement;
  if ((e.key === 'Enter' || e.key === ' ') && (t.matches('.tile.hole') || t.matches('.grp'))) {
    e.preventDefault();
    t.click();
  }
  if ((e.key === 'Delete' || e.key === 'Backspace') && t.matches('.grp')) {
    e.preventDefault();
    removeStep(Number(t.dataset.step));
  }
});

document.addEventListener('keydown', (e) => {
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
    e.preventDefault();
    undo();
  } else if (e.key === 'Escape') {
    picked = null;
    selected = null;
    markTargets();
  }
});

document.addEventListener('click', (e) => {
  const t = e.target as HTMLElement;
  if (!t.closest('.card, .sheet, .remove-btn') && (picked || selected !== null)) {
    picked = null;
    selected = null;
    markTargets();
  }
});

undoBtn.onclick = undo;
clearBtn.onclick = () => state.base && commit({ base: null, steps: [] });
nextBtn.onclick = () => loadProblem((pIndex + 1) % PROBLEMS.length);

// ---------- Slepen ----------

let dragInvalidNear: HTMLElement | null = null;

enableDrag(document.body, {
  resolve(ev) {
    const t = ev.target as HTMLElement;
    const card = t.closest<HTMLElement>('.card');
    if (card) return { kind: 'formula', id: card.dataset.formula!, el: card };
    const grip = t.closest<HTMLElement>('.grip');
    if (grip) return { kind: 'step', id: '0', el: grip, look: scrollEl.querySelector<HTMLElement>('.eq')! };
    const grp = t.closest<HTMLElement>('.grp');
    if (grp) {
      // Is er een groter blokje gekozen, dan sleep je dat.
      const sel = selected !== null ? grp.closest<HTMLElement>(`.grp[data-step="${selected}"]`) : null;
      const el = sel ?? grp;
      return { kind: 'step', id: el.dataset.step!, el };
    }
    return null;
  },
  begin(spec) {
    picked = null;
    selected = null;
    if (spec.kind === 'formula') {
      markTargets(spec.id);
    } else {
      markTargets(null);
      const lifted = spec.id === '0' ? scrollEl.querySelector<HTMLElement>('.eq') : spec.el;
      lifted?.classList.add('lifted');
    }
  },
  locate(x, y, spec, touch): Target | null {
    const sr = sheetEl.getBoundingClientRect();
    const inSheet = x >= sr.left && x <= sr.right && y >= sr.top && y <= sr.bottom;
    if (spec.kind === 'step') {
      return inSheet ? null : { kind: 'out', el: listEl };
    }
    if (!state.base) return inSheet ? { kind: 'sheet', el: sheetEl } : null;
    const radius = touch ? 60 : 38;
    const view = scrollEl.getBoundingClientRect();
    let best: HTMLElement | null = null;
    let bestD = Infinity;
    let near: HTMLElement | null = null;
    let nearD = Infinity;
    for (const el of holes()) {
      const r = el.getBoundingClientRect();
      if (r.right < view.left || r.left > view.right) continue;
      const dx = Math.max(r.left - x, 0, x - r.right);
      const dy = Math.max(r.top - y, 0, y - r.bottom);
      const d = Math.hypot(dx, dy);
      if (el.classList.contains('valid')) {
        if (d < bestD) [best, bestD] = [el, d];
      } else if (d < nearD) [near, nearD] = [el, d];
    }
    dragInvalidNear = nearD < radius * 0.6 && nearD < bestD ? near : null;
    return best && bestD < radius ? { kind: 'hole', el: best, sym: best.dataset.sym } : null;
  },
  drop(spec, target, ghost, origin) {
    if (spec.kind === 'formula') {
      if (target?.kind === 'hole' || target?.kind === 'sheet') {
        const r = target.el.getBoundingClientRect();
        void ghost.flyTo(target.kind === 'hole' ? r : centerRect(r), { ms: 130, fade: 0.25 }).then(() => {
          ghost.remove();
          place(spec.id, target.kind === 'hole' ? target.sym! : null, r);
        });
        return;
      }
      if (dragInvalidNear) {
        const s = SYMBOLS[dragInvalidNear.dataset.sym!];
        toast(`Deze formule bevat geen ${s.base}${s.sub ? '_' + s.sub : ''}.`);
      }
      void ghost.flyBack(origin);
      return;
    }
    // Een blokje (of de hele formule) van het blad.
    if (target?.kind === 'out') {
      const step = state.steps.find((s) => String(s.id) === spec.id);
      const card = step ? listEl.querySelector<HTMLElement>(`[data-formula="${step.formula}"]`) : null;
      const dest = card?.getBoundingClientRect() ?? listEl.getBoundingClientRect();
      void ghost.flyTo(dest, { ms: 260, fade: 0, easing: 'cubic-bezier(.3,.7,.4,1)' }).then(() => ghost.remove());
      removeStep(Number(spec.id));
      return;
    }
    void ghost.flyBack(origin);
  },
  end() {
    dragInvalidNear = null;
    scrollEl.querySelectorAll('.lifted').forEach((n) => n.classList.remove('lifted'));
    markTargets();
  },
  panArea: () => scrollEl,
});

// ---------- Start ----------

function loadProblem(i: number) {
  pIndex = i;
  state = { base: null, steps: [] };
  history = [];
  picked = null;
  selected = null;
  renderProblem();
  renderSheet();
}

renderList();
loadProblem(0);
