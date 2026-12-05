import './style.css';
import { fmt, parseEquation, unitOf } from './algebra';
import { type DragSpec, enableDrag, Ghost, motionOK, type Target } from './drag';
import { FORMULAS, PROBLEMS, SYMBOLS } from './model';
import { givenText, h, renderCardEquation, renderRow, type SheetCtx, symbolNode } from './render';
import {
  combine,
  dimOf,
  type Eq,
  eqFromSrc,
  facOf,
  heads,
  moveAcross,
  other,
  plugFor,
  readySide,
  rootBoth,
  rowResult,
  type Side,
  sideOf,
  substitute,
  swap,
  unknownsIn,
} from './sheet';

// ---------- Toestand ----------

interface State {
  eqs: Eq[];
}

/** Wat er gekozen is bij tikken (in plaats van slepen). */
type Sel =
  | null
  | { kind: 'card'; id: string }
  | { kind: 'eq'; eq: string }
  | { kind: 'factor'; eq: string; fid: string }
  | { kind: 'exp'; eq: string; side: Side };

let pIndex = 0;
let state: State = { eqs: [] };
let history: State[] = [];
let sel: Sel = null;
let dragging: DragSpec | null = null;
/** Tijdens een korte animatie (ploep, doorstrepen, terugvliegen) wacht alle invoer even. */
let busy = false;
let solvedInfo: { ok: boolean; text: string } | null = null;
/** Na "Reken uit": uitkomsten tonen tot de volgende wijziging. */
let computed = false;
/** Wat "Reken uit" zegt als er nog niets uit te rekenen valt. */
let computeMsg: (string | Node)[] | null = null;
let idn = 1;
const mkId = () => `x${idn++}`;

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const problemEl = $('problem');
const sheetEl = $('sheet');
const scrollEl = $('sheet-scroll');
const feedbackEl = $('feedback');
const listEl = $('list');
const undoBtn = $<HTMLButtonElement>('undo');
const clearBtn = $<HTMLButtonElement>('clear');
const nextBtn = $<HTMLButtonElement>('next');
const computeBtn = $<HTMLButtonElement>('compute');
const toolsEl = $('sheet-tools');
const zoneEl = $('side-zone');
const live = $('live');

const newEqEl = h('div', 'new-eq', '＋ Nieuwe formule');
sheetEl.append(newEqEl);

const SPRING = 'cubic-bezier(.34,1.56,.64,1)';
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

const problem = () => PROBLEMS[pIndex];
const values = () => Object.fromEntries(problem().givens.map((g) => [g.sym, g.value]));
const ctx = (): SheetCtx => ({ givens: new Map(problem().givens.map((g) => [g.sym, g])), asked: problem().asked });
const formula = (id: string) => FORMULAS.find((f) => f.id === id)!;
const cardEq = (id: string) => eqFromSrc(formula(id).src, mkId);
const eqById = (id: string) => state.eqs.find((e) => e.id === id);
const rowEl = (id: string) => scrollEl.querySelector<HTMLElement>(`.eq-row[data-eq="${id}"]`);
const fwEl = (fid: string) => scrollEl.querySelector<HTMLElement>(`.fw[data-fid="${fid}"]`);
const rowOf = (el: HTMLElement) => el.closest<HTMLElement>('.eq-row')!.dataset.eq!;
const label = (atom: string) => SYMBOLS[atom]?.label ?? atom;

function say(msg: string) {
  live.textContent = '';
  requestAnimationFrame(() => (live.textContent = msg));
}

let toastTimer = 0;
function toast(...parts: (string | Node)[]) {
  feedbackEl.querySelector('.toast')?.remove();
  const t = h('div', 'toast', ...parts);
  feedbackEl.prepend(t);
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => t.remove(), 3200);
  say(t.textContent ?? '');
}

/** Waarom een formule niet op dit gat past. */
function toastMismatch(src: Eq, hole: HTMLElement) {
  const hs = heads(src);
  if (!hs.length) {
    toast('Vorm de formule eerst om, zodat er aan één kant één letter alleen staat.');
    return;
  }
  const a = src[hs[0]][0].atom;
  const b = hole.dataset.atom!;
  toast('Past niet: ', symbolNode(a), ` is in ${unitOf(dimOf(a))}, `, symbolNode(b), ` in ${unitOf(dimOf(b))}.`);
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
    const card = h('button', 'card', h('span', 'card-name', f.name), renderCardEquation(eq.l, eq.r)) as HTMLButtonElement;
    card.type = 'button';
    card.dataset.formula = f.id;
    card.setAttribute('aria-label', `${f.name}. Kies om op het blad te zetten.`);
    card.onclick = () => {
      if (busy) return;
      sel = sel?.kind === 'card' && sel.id === f.id ? null : { kind: 'card', id: f.id };
      markTargets();
      if (sel) say(state.eqs.length ? 'Tik op een gat, of op het blad voor een nieuwe formule.' : 'Tik op het blad.');
    };
    group!.append(card);
  }
}

// ---------- Het blad ----------

function renderSheet() {
  solvedInfo = null;
  sheetEl.classList.remove('solved', 'wrong');
  if (!state.eqs.length) {
    const drop = h('div', 'empty-drop', h('span', 'empty-icon', '＋'), h('span', '', 'Sleep een formule naar het blad'));
    drop.onclick = () => sel?.kind === 'card' && void tapNewEq();
    scrollEl.replaceChildren(drop);
    sheetEl.classList.add('empty');
  } else {
    sheetEl.classList.remove('empty');
    const c = ctx();
    const vals = values();
    const rows = h('div', 'rows');
    for (const eq of state.eqs) {
      const row = renderRow(eq, c);
      const res = computed ? rowResult(eq, vals) : null;
      if (res) {
        const isAsked = res.atom === problem().asked;
        const ok: boolean = isAsked && Math.abs(res.value / problem().answer(vals) - 1) < 0.01;
        const unit = unitOf(res.dim);
        if (isAsked && !solvedInfo) solvedInfo = { ok, text: `${fmt(res.value)} ${unit}` };
        const cls = isAsked ? (ok ? ' ok' : ' wrong') : '';
        const out = h('span', 'row-result' + cls, h('span', 'op', '='), h('span', 'res', fmt(res.value), h('span', 'unit', unit)));
        row.querySelector('.eq')!.append(out);
        if (isAsked) row.classList.add(ok ? 'solved-row' : 'wrong-row');
      }
      rows.append(row);
    }
    scrollEl.replaceChildren(rows);
    fitRows(rows);
  }
  markTargets();
  updateFades();
  renderFeedback();
  undoBtn.disabled = history.length === 0;
  clearBtn.disabled = state.eqs.length === 0;
  toolsEl.hidden = history.length === 0 && state.eqs.length === 0;
}

/** Is een regel te breed, dan krimpt alles eerst tot 80%; daarna pant het blad. */
function fitRows(rows: HTMLElement) {
  rows.style.fontSize = '';
  const avail = scrollEl.clientWidth - 40;
  const w = rows.scrollWidth;
  if (w > avail) rows.style.fontSize = `${Math.max(0.8, avail / w)}em`;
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

function renderFeedback() {
  feedbackEl.querySelectorAll(':scope > :not(.toast)').forEach((n) => n.remove());
  nextBtn.hidden = !solvedInfo?.ok;
  computeBtn.hidden = !!solvedInfo?.ok;
  computeBtn.disabled = state.eqs.length === 0;
  const p = problem();
  if (!state.eqs.length) {
    feedbackEl.append(h('div', 'hint', 'Kies een formule die past bij wat je weet of zoekt, en sleep ze naar het blad.'));
    return;
  }
  if (solvedInfo?.ok) {
    feedbackEl.append(h('div', 'deriv', h('span', 'check', '✓'), h('span', '', `Juist: ${p.askedLabel} = `), h('strong', 'result', solvedInfo.text)));
    sheetEl.classList.add('solved');
    say(`Juist! ${p.askedLabel} is ${solvedInfo.text}.`);
    return;
  }
  if (solvedInfo) {
    feedbackEl.append(h('div', 'wrong-box', 'Dat klopt niet. Past elke formule bij deze situatie?'));
    sheetEl.classList.add('wrong');
    return;
  }
  if (computeMsg) {
    feedbackEl.append(h('div', 'info-box', ...computeMsg));
    return;
  }
  feedbackEl.append(
    h(
      'div',
      'hint',
      h('b', '', 'Over het ='),
      ' naar de andere kant · ',
      h('b', '', 'op een gelijk blokje'),
      ' wegdelen · ',
      h('b', '', 'tik ='),
      ' om te draaien',
    ),
  );
}

/** Wat oplicht hangt af van wat je sleept of gekozen hebt. */
function markTargets() {
  const src: Sel = dragging
    ? dragging.kind === 'formula'
      ? { kind: 'card', id: dragging.id }
      : dragging.kind === 'eq'
        ? { kind: 'eq', eq: dragging.id }
        : dragging.kind === 'factor'
          ? { kind: 'factor', eq: dragging.eq!, fid: dragging.id }
          : { kind: 'exp', eq: dragging.eq!, side: dragging.side! }
    : sel;
  scrollEl.querySelectorAll('.valid, .invalid, .match, .drop-side, .selected').forEach((n) =>
    n.classList.remove('valid', 'invalid', 'match', 'drop-side', 'selected'),
  );

  if (src?.kind === 'card' || src?.kind === 'eq') {
    const plugging = src.kind === 'card' ? cardEq(src.id) : eqById(src.eq);
    for (const hole of scrollEl.querySelectorAll<HTMLElement>('.tile.hole')) {
      if (src.kind === 'eq' && rowOf(hole) === src.eq) continue;
      const ok = !!plugging && !!plugFor(plugging, hole.dataset.atom!);
      hole.classList.add(ok ? 'valid' : 'invalid');
    }
    if (src.kind === 'eq' && !dragging) rowEl(src.eq)?.classList.add('selected');
  }
  if (src?.kind === 'factor') {
    const eq = eqById(src.eq);
    const row = rowEl(src.eq);
    const s = eq && sideOf(eq, src.fid);
    if (eq && row && s) {
      const atom = facOf(eq, src.fid)!.atom;
      row.querySelectorAll<HTMLElement>('.fw').forEach((fw) => {
        if (fw.dataset.fid !== src.fid && fw.dataset.atom === atom) fw.classList.add('match');
      });
      row.querySelector(`.side[data-side="${other(s)}"]`)?.classList.add('drop-side');
      if (!dragging) fwEl(src.fid)?.classList.add('selected');
    }
  }
  if (src?.kind === 'exp') {
    const row = rowEl(src.eq);
    row?.querySelector(`.side[data-side="${other(src.side)}"]`)?.classList.add('drop-side');
    if (!dragging) row?.querySelector(`.exp-handle[data-side="${src.side}"]`)?.classList.add('selected');
  }
  document.querySelectorAll<HTMLElement>('.card').forEach((c) => c.classList.toggle('picked', sel?.kind === 'card' && c.dataset.formula === sel.id));
  document.body.classList.toggle('has-pick', sel?.kind === 'card');
  sheetEl.classList.toggle('accepting', src?.kind === 'card' && !state.eqs.length);
  positionRemoveButton();
}

// ---------- Animatie ----------

interface Anim {
  /** Nieuwe blokjes die uit een punt openploepen (het gat, of waar je losliet). */
  pop?: { ids: string[]; from: DOMRect };
  /** Vertrekpunt dat afwijkt van de oude plaats (waar het spookbeeld losgelaten werd). */
  from?: Map<string, DOMRect>;
  /** Blokjes die even oplichten. */
  flash?: string[];
}

function snapshot(): Map<string, DOMRect> {
  const m = new Map<string, DOMRect>();
  scrollEl.querySelectorAll<HTMLElement>('[data-fk]').forEach((el) => m.set(el.dataset.fk!, el.getBoundingClientRect()));
  return m;
}

/** FLIP: elk blokje glijdt van zijn oude naar zijn nieuwe plaats; nieuwe blokjes ploepen open. */
function flip(before: Map<string, DOMRect>, anim: Anim) {
  for (const id of anim.flash ?? []) {
    const el = scrollEl.querySelector<HTMLElement>(`[data-fk="${id}"]`);
    el?.classList.add('just-added');
    setTimeout(() => el?.classList.remove('just-added'), 900);
  }
  if (!motionOK()) return;
  const pops = new Set(anim.pop?.ids ?? []);
  const fresh = new Set<Element>();
  const deltas = new Map<Element, [number, number]>();
  const insideFresh = (el: Element) => {
    for (let p = el.parentElement; p && p !== scrollEl; p = p.parentElement) if (fresh.has(p)) return true;
    return false;
  };
  scrollEl.querySelectorAll<HTMLElement>('[data-fk]').forEach((el) => {
    if (insideFresh(el)) return;
    const k = el.dataset.fk!;
    const now = el.getBoundingClientRect();
    if (anim.pop && pops.has(k)) {
      const f = anim.pop.from;
      const dx = f.left + f.width / 2 - (now.left + now.width / 2);
      const dy = f.top + f.height / 2 - (now.top + now.height / 2);
      const s = Math.max(0.3, Math.min(1, f.width / Math.max(1, now.width)));
      el.animate([{ transform: `translate(${dx}px, ${dy}px) scale(${s})`, opacity: 0.4 }, { transform: 'none', opacity: 1 }], {
        duration: 420,
        easing: SPRING,
      });
      el.classList.add('just-added');
      setTimeout(() => el.classList.remove('just-added'), 900);
      fresh.add(el);
      return;
    }
    const old = before.get(k);
    if (!old) {
      if (el.matches('.fw, .eq-row')) {
        el.animate([{ opacity: 0, transform: 'scale(.6)' }, { opacity: 1, transform: 'none' }], { duration: 260, easing: SPRING });
        fresh.add(el);
      } else {
        el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 240, easing: 'ease-out' });
      }
      return;
    }
    let dx = old.left - now.left;
    let dy = old.top - now.top;
    for (let p = el.parentElement; p && p !== scrollEl; p = p.parentElement) {
      const d = deltas.get(p);
      if (d) {
        dx -= d[0];
        dy -= d[1];
        break;
      }
    }
    deltas.set(el, [old.left - now.left, old.top - now.top]);
    if (Math.abs(dx) + Math.abs(dy) < 0.5) return;
    el.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }], { duration: 320, easing: 'cubic-bezier(.2,.8,.2,1)' });
  });
  // De puntjes en breukstrepen springen; laat ze pas na het glijden verschijnen.
  scrollEl.querySelectorAll('.op').forEach((o) =>
    o.animate([{ opacity: 0 }, { opacity: 0, offset: 0.55 }, { opacity: 1 }], { duration: 340 }),
  );
}

// ---------- Handelingen ----------

function commit(next: State, anim: Anim = {}, msg?: string, after: { computed?: boolean; note?: (string | Node)[] } = {}) {
  history.push(state);
  const before = snapshot();
  anim.from?.forEach((r, k) => before.set(k, r));
  state = next;
  sel = null;
  computed = !!after.computed;
  computeMsg = after.note ?? null;
  renderSheet();
  flip(before, anim);
  if (msg) say(msg);
  if (anim.pop && 'vibrate' in navigator) navigator.vibrate?.(8);
}

const withEq = (eq: Eq, without?: string): State => ({
  eqs: state.eqs.filter((e) => e.id !== without).map((e) => (e.id === eq.id ? eq : e)),
});

/** Een kaartje uit de lijst: in een gat pluggen, of (zonder gat) als nieuwe regel op het blad. */
function plugCard(cardId: string, hole: HTMLElement | null, from: DOMRect) {
  const src = cardEq(cardId);
  if (!hole) {
    commit({ eqs: [...state.eqs, src] }, { pop: { ids: [`row-${src.id}`], from } }, `${formula(cardId).name} staat op het blad.`);
    return;
  }
  const target = eqById(rowOf(hole))!;
  const atom = hole.dataset.atom!;
  const p = plugFor(src, atom);
  if (!p) return;
  const res = substitute(target, atom, p.insert, mkId);
  commit(withEq(res.eq), { pop: { ids: res.added, from } }, `${formula(cardId).name} ingeplugd voor ${label(atom)}.`);
}

/** Een regel van het blad in een gat van een andere regel pluggen. De regel zelf verdwijnt erin. */
function plugEq(srcId: string, hole: HTMLElement, popFrom: DOMRect | null) {
  const src = eqById(srcId)!;
  const target = eqById(rowOf(hole))!;
  const atom = hole.dataset.atom!;
  const p = plugFor(src, atom);
  if (!p) return;
  const res = substitute(target, atom, p.insert, mkId);
  // Met slepen ploepen de blokjes uit het gat; met tikken glijden ze van de ene regel naar de andere.
  commit(withEq(res.eq, srcId), popFrom ? { pop: { ids: res.added, from: popFrom } } : { flash: res.added }, `Ingeplugd voor ${label(atom)}.`);
}

function move(eqId: string, fid: string, from?: DOMRect) {
  commit(withEq(moveAcross(eqById(eqId)!, fid)), from ? { from: new Map([[fid, from]]) } : {}, 'Naar de andere kant gebracht.');
}

/** Blokje a op een gelijk blokje b: wegdelen (doorstrepen) of samennemen tot één macht. */
async function comb(eqId: string, aId: string, bId: string, ghost?: Ghost) {
  const c = combine(eqById(eqId)!, aId, bId);
  const aEl = fwEl(aId)!;
  const bEl = fwEl(bId)!;
  if (!c) {
    if (ghost) await bounce(ghost, aEl.getBoundingClientRect());
    return;
  }
  busy = true;
  if (c.kind === 'cancel') {
    // Zoals op papier: beide blokjes worden doorstreept, daarna schuift de rest aan.
    if (ghost) {
      await ghost.flyTo(aEl.getBoundingClientRect(), { ms: 180, fit: false, easing: SPRING });
      ghost.remove();
    }
    aEl.classList.remove('lifted');
    for (const id of c.gone) fwEl(id)?.classList.add('striking');
    await wait(motionOK() ? 560 : 0);
    busy = false;
    const names = new Set([...c.gone, ...c.changed].map((id) => label(facOf(eqById(eqId)!, id)!.atom)));
    commit(withEq(c.eq), { flash: c.changed }, `${[...names].join(', ')} weggedeeld.`);
  } else {
    const g = ghost ?? new Ghost(aEl);
    aEl.classList.add('lifted');
    await g.flyTo(bEl.getBoundingClientRect(), { ms: 180, fade: 0.2 });
    g.remove();
    busy = false;
    commit(withEq(c.eq), { flash: [bId] }, 'Samengenomen tot één macht.');
  }
}

function root(eqId: string, side: Side) {
  const eq = eqById(eqId)!;
  const k = eq[side][0].exp;
  commit(withEq(rootBoth(eq, side)), {}, k > 1 ? 'Wortel getrokken aan beide kanten.' : 'Beide kanten gekwadrateerd.');
}

function swapEq(eqId: string) {
  commit(withEq(swap(eqById(eqId)!)), {}, 'Links en rechts omgewisseld.');
}

function deleteEq(eqId: string) {
  commit({ eqs: state.eqs.filter((e) => e.id !== eqId) }, {}, 'Formule gewist.');
}

function undo() {
  const prev = history.pop();
  if (!prev || busy) return;
  const before = snapshot();
  state = prev;
  sel = null;
  computed = false;
  computeMsg = null;
  renderSheet();
  flip(before, {});
  say('Stap teruggezet.');
}

const join = (nodes: Node[]) => nodes.flatMap((n, i) => (i === 0 ? [n] : [i === nodes.length - 1 ? ' en ' : ', ', n]));

/**
 * Reken uit: elke regel in de vorm "X = enkel bekenden" krijgt haar uitkomst.
 * Staat X rechts, dan wordt de regel eerst omgedraaid tot "X = …".
 * Valt er nog niets uit te rekenen, dan zegt de knop waarom.
 */
function compute() {
  if (busy || !state.eqs.length) return;
  const vals = values();
  const a = problem().asked;
  const ready = state.eqs.filter((e) => readySide(e, vals));
  if (!ready.length) {
    computed = false;
    computeMsg = explain();
    renderFeedback();
    say(feedbackEl.textContent ?? '');
    return;
  }
  const note = ready.some((e) => e[readySide(e, vals)!][0].atom === a) ? undefined : ['Uitgerekend. Gevraagd is ', symbolNode(a), '.'];
  const next = state.eqs.map((e) => (readySide(e, vals) === 'r' ? swap(e) : e));
  if (next.some((e, i) => e !== state.eqs[i])) {
    commit({ eqs: next }, {}, 'Omgedraaid en uitgerekend.', { computed: true, note });
  } else {
    computed = true;
    computeMsg = note ?? null;
    renderSheet();
  }
}

/** Waarom er nog niets uit te rekenen valt, gekeken naar de regel met het gevraagde. */
function explain(): (string | Node)[] {
  const a = problem().asked;
  const vals = values();
  const withAsked = state.eqs.filter((e) => [...e.l, ...e.r].some((f) => f.atom === a));
  if (!withAsked.length) return ['Nog niets uit te rekenen: ', symbolNode(a), ' staat nog niet op het blad.'];
  const others = (e: Eq) => unknownsIn(e, vals).filter((x) => x !== a);
  const best = [...withAsked].sort((p, q) => others(p).length - others(q).length)[0];
  const u = others(best);
  if (u.length) return ['Nog niet uit te rekenen: ', ...join(u.map(symbolNode)), u.length > 1 ? ' zijn nog onbekend.' : ' is nog onbekend.'];
  const lone = (['l', 'r'] as Side[]).find((s) => best[s].length === 1 && best[s][0].atom === a);
  if (lone && best[lone][0].exp > 1) return ['Er staat nog een macht op ', symbolNode(a), '. Sleep ze naar de andere kant van het =.'];
  return ['Bijna: zet ', symbolNode(a), ' alleen aan één kant van het =.'];
}

/** Terugvliegen; tot het spookbeeld thuis is, blijft het origineel verborgen. */
async function bounce(ghost: Ghost, to: DOMRect) {
  busy = true;
  await ghost.flyBack(to);
  busy = false;
  scrollEl.querySelectorAll('.lifted').forEach((n) => n.classList.remove('lifted'));
}

async function flyThen(ghost: Ghost, to: DOMRect, opts: Parameters<Ghost['flyTo']>[1], then: () => void) {
  busy = true;
  await ghost.flyTo(to, opts);
  ghost.remove();
  busy = false;
  then();
}

// Tikken: het kaartje vliegt naar het gat of naar het blad.
async function tapPlug(hole: HTMLElement) {
  const id = (sel as { id: string }).id;
  const card = listEl.querySelector<HTMLElement>(`[data-formula="${id}"]`)!;
  const r = hole.getBoundingClientRect();
  await flyThen(new Ghost(card), r, { ms: 220, fade: 0.3 }, () => plugCard(id, hole, r));
}

async function tapNewEq() {
  const id = (sel as { id: string }).id;
  const card = listEl.querySelector<HTMLElement>(`[data-formula="${id}"]`)!;
  const s = scrollEl.getBoundingClientRect();
  const r = new DOMRect(s.left + s.width / 2 - 70, s.bottom - 90, 140, 50);
  await flyThen(new Ghost(card), r, { ms: 220, fade: 0.3, fit: false }, () => plugCard(id, null, r));
}

// "Wis" bij een gekozen regel.
const removeBtn = h('button', 'remove-btn', '✕ Wis formule') as HTMLButtonElement;
removeBtn.type = 'button';
removeBtn.onclick = (e) => {
  e.stopPropagation();
  if (sel?.kind === 'eq') deleteEq(sel.eq);
};

function positionRemoveButton() {
  const row = sel?.kind === 'eq' ? rowEl(sel.eq) : null;
  if (!row) {
    removeBtn.remove();
    return;
  }
  if (removeBtn.parentElement !== sheetEl) sheetEl.append(removeBtn);
  const gr = row.querySelector('.grip')!.getBoundingClientRect();
  const sr = sheetEl.getBoundingClientRect();
  removeBtn.style.left = `${Math.max(64, gr.left - sr.left + 20)}px`;
  removeBtn.style.top = `${Math.max(40, gr.top - sr.top + 2)}px`;
}

// ---------- Tikken en klikken op het blad ----------

scrollEl.addEventListener('click', (e) => {
  if (busy) return;
  const t = e.target as HTMLElement;
  const row = t.closest<HTMLElement>('.eq-row');
  const eqId = row?.dataset.eq;
  const hole = t.closest<HTMLElement>('.tile.hole');
  const fw = t.closest<HTMLElement>('.fw');
  const sign = t.closest<HTMLElement>('.eqsign');
  const side = t.closest<HTMLElement>('.side');
  const handle = t.closest<HTMLElement>('.exp-handle');
  const grip = t.closest<HTMLElement>('.grip');

  if (sel?.kind === 'card') {
    if (hole?.classList.contains('valid')) void tapPlug(hole);
    else if (hole) toastMismatch(cardEq(sel.id), hole);
    else void tapNewEq();
    return;
  }
  if (sel?.kind === 'eq') {
    if (hole?.classList.contains('valid')) return plugEq(sel.eq, hole, null);
    if (hole?.classList.contains('invalid')) return toastMismatch(eqById(sel.eq)!, hole);
  }
  if (sel?.kind === 'factor' && eqId === sel.eq) {
    const eq = eqById(sel.eq)!;
    const from = sideOf(eq, sel.fid)!;
    const atom = facOf(eq, sel.fid)!.atom;
    if (fw?.dataset.fid === sel.fid) {
      sel = null;
      return markTargets();
    }
    if (fw && fw.dataset.atom === atom) return void comb(sel.eq, sel.fid, fw.dataset.fid!);
    if (sign || (side && side.dataset.side !== from)) return move(sel.eq, sel.fid);
  }
  if (sel?.kind === 'exp' && eqId === sel.eq && !handle) {
    if (sign || (side && side.dataset.side !== sel.side)) return root(sel.eq, sel.side);
  }
  if (grip) {
    sel = sel?.kind === 'eq' && sel.eq === grip.dataset.eq ? null : { kind: 'eq', eq: grip.dataset.eq! };
    markTargets();
    if (sel) say('Tik op een gat in een andere formule om deze erin te pluggen.');
    return;
  }
  if (handle) {
    const same = sel?.kind === 'exp' && sel.eq === handle.dataset.eq;
    sel = same ? null : { kind: 'exp', eq: handle.dataset.eq!, side: handle.dataset.side as Side };
    return markTargets();
  }
  if (sign) return swapEq(sign.dataset.eq!);
  if (fw && eqId) {
    sel = { kind: 'factor', eq: eqId, fid: fw.dataset.fid! };
    markTargets();
    return say('Tik aan de andere kant van het = om het blokje over te brengen, of op een gelijk blokje.');
  }
  if (sel) {
    sel = null;
    markTargets();
  }
});

newEqEl.addEventListener('click', () => sel?.kind === 'card' && !busy && void tapNewEq());

document.addEventListener('keydown', (e) => {
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
    e.preventDefault();
    undo();
  } else if (e.key === 'Escape') {
    sel = null;
    markTargets();
  } else if (e.key === 'Enter' && !(e.target as HTMLElement).closest('button')) {
    compute();
  } else if ((e.key === 'Delete' || e.key === 'Backspace') && sel?.kind === 'eq') {
    e.preventDefault();
    deleteEq(sel.eq);
  }
});

document.addEventListener('click', (e) => {
  const t = e.target as HTMLElement;
  if (!t.closest('.card, .sheet, .remove-btn') && sel) {
    sel = null;
    markTargets();
  }
});

undoBtn.onclick = undo;
clearBtn.onclick = () => state.eqs.length && !busy && commit({ eqs: [] }, {}, 'Opnieuw begonnen. Stap terug zet alles terug.');
computeBtn.onclick = compute;
nextBtn.onclick = () => loadProblem((pIndex + 1) % PROBLEMS.length);

// ---------- Slepen ----------

let invalidNear: HTMLElement | null = null;

/** Het dichtste element (afstand tot de rand), enkel wat in het zichtbare deel van het blad staat. */
function nearest(els: Iterable<HTMLElement>, x: number, y: number): { el: HTMLElement | null; d: number } {
  const view = scrollEl.getBoundingClientRect();
  let best: HTMLElement | null = null;
  let bestD = Infinity;
  for (const el of els) {
    const r = el.getBoundingClientRect();
    if (r.right < view.left || r.left > view.right || r.bottom < view.top || r.top > view.bottom) continue;
    const d = Math.hypot(Math.max(r.left - x, 0, x - r.right), Math.max(r.top - y, 0, y - r.bottom));
    if (d < bestD) [best, bestD] = [el, d];
  }
  return { el: best, d: bestD };
}

/** Waar het =-teken van een regel staat: alles voorbij die lijn is "de andere kant". */
const signX = (row: HTMLElement) => {
  const r = row.querySelector('.eqsign')!.getBoundingClientRect();
  return r.left + r.width / 2;
};

/** De helft van het blad aan de overkant tekenen, zodat je ziet dat je er overal mag loslaten. */
function showZone(row: HTMLElement | null, from: Side | null, hot: boolean) {
  if (!row || !from) {
    zoneEl.className = 'side-zone';
    return;
  }
  const sr = sheetEl.getBoundingClientRect();
  const cx = Math.max(0, Math.min(sr.width, signX(row) - sr.left));
  zoneEl.style.left = from === 'l' ? `${cx}px` : '0';
  zoneEl.style.width = from === 'l' ? `${sr.width - cx}px` : `${cx}px`;
  zoneEl.className = `side-zone on from-${from}${hot ? ' hot' : ''}`;
}

const setDropHint = (v?: string) => {
  if (v) document.body.dataset.drop = v;
  else delete document.body.dataset.drop;
};

enableDrag(document.body, {
  resolve(ev) {
    if (busy) return null;
    const t = ev.target as HTMLElement;
    const card = t.closest<HTMLElement>('.card');
    if (card) return { kind: 'formula', id: card.dataset.formula!, el: card };
    if (!scrollEl.contains(t)) return null;
    const grip = t.closest<HTMLElement>('.grip');
    if (grip) return { kind: 'eq', id: grip.dataset.eq!, el: grip, look: grip.closest('.eq-row')!.querySelector<HTMLElement>('.eq')! };
    const hd = t.closest<HTMLElement>('.exp-handle');
    if (hd) return { kind: 'exp', id: hd.dataset.eq!, eq: hd.dataset.eq!, side: hd.dataset.side as Side, el: hd };
    const fw = t.closest<HTMLElement>('.fw');
    if (fw) return { kind: 'factor', id: fw.dataset.fid!, eq: rowOf(fw), el: fw };
    return null;
  },
  begin(spec) {
    sel = null;
    dragging = spec;
    markTargets();
    if (spec.kind === 'eq') spec.look?.classList.add('lifted');
    if (spec.kind === 'factor') spec.el.classList.add('lifted');
  },
  locate(x, y, spec, touch): Target | null {
    const radius = touch ? 60 : 38;
    const sr = sheetEl.getBoundingClientRect();
    const inSheet = x >= sr.left && x <= sr.right && y >= sr.top && y <= sr.bottom;
    if (spec.kind === 'formula' || spec.kind === 'eq') {
      if (spec.kind === 'formula' && !state.eqs.length) return inSheet ? { kind: 'sheet', el: sheetEl } : null;
      const ok = nearest(scrollEl.querySelectorAll<HTMLElement>('.tile.hole.valid'), x, y);
      const bad = nearest(scrollEl.querySelectorAll<HTMLElement>('.tile.hole.invalid'), x, y);
      invalidNear = bad.d < radius * 0.6 && bad.d < ok.d ? bad.el : null;
      if (ok.el && ok.d < radius) return { kind: 'hole', el: ok.el, sym: ok.el.dataset.atom };
      // Recht boven een gat dat niet past: terugkaatsen met uitleg, geen nieuwe regel.
      if (invalidNear) return null;
      if (spec.kind === 'formula') return inSheet ? { kind: 'sheet', el: newEqEl } : null;
      return inSheet ? null : { kind: 'out', el: listEl };
    }
    const row = rowEl(spec.eq!);
    const eq = eqById(spec.eq!);
    if (!row || !eq) return null;
    const from = spec.kind === 'exp' ? spec.side! : sideOf(eq, spec.id)!;
    const target = ((): Target | null => {
      if (!inSheet) return null;
      if (spec.kind === 'factor') {
        const m = nearest(row.querySelectorAll<HTMLElement>('.fw.match'), x, y);
        if (m.el && m.d < radius * 0.7) return { kind: 'factor', el: m.el, fid: m.el.dataset.fid };
      }
      // Overal voorbij het =-teken telt, ook onder of boven de formule.
      const past = from === 'l' ? x > signX(row) : x < signX(row);
      return past ? { kind: 'side', el: row.querySelector<HTMLElement>(`.side[data-side="${other(from)}"]`)! } : null;
    })();
    showZone(row, from, target?.kind === 'side');
    if (target?.kind === 'side') {
      if (spec.kind === 'factor') setDropHint(facOf(eq, spec.id)!.exp > 0 ? 'den' : 'num');
      else setDropHint(eq[from][0].exp > 1 ? 'root' : 'square');
    } else setDropHint();
    return target;
  },
  drop(spec, target, ghost, origin) {
    switch (spec.kind) {
      case 'formula':
        if (target?.kind === 'hole') {
          const r = target.el.getBoundingClientRect();
          return void flyThen(ghost, r, { ms: 130, fade: 0.25 }, () => plugCard(spec.id, target.el, r));
        }
        if (target?.kind === 'sheet') {
          const r = ghost.el.getBoundingClientRect();
          ghost.remove();
          return plugCard(spec.id, null, r);
        }
        if (invalidNear) toastMismatch(cardEq(spec.id), invalidNear);
        return void ghost.flyBack(origin);
      case 'eq':
        if (target?.kind === 'hole') {
          const r = target.el.getBoundingClientRect();
          return void flyThen(ghost, r, { ms: 150, fade: 0.25 }, () => plugEq(spec.id, target.el, r));
        }
        if (target?.kind === 'out') {
          void ghost.flyTo(listEl.getBoundingClientRect(), { ms: 260, fade: 0, easing: 'cubic-bezier(.3,.7,.4,1)' }).then(() => ghost.remove());
          return deleteEq(spec.id);
        }
        if (invalidNear) toastMismatch(eqById(spec.id)!, invalidNear);
        return void bounce(ghost, origin);
      case 'factor':
        if (target?.kind === 'factor') return void comb(spec.eq!, spec.id, target.fid!, ghost);
        if (target?.kind === 'side') {
          const r = ghost.el.getBoundingClientRect();
          ghost.remove();
          return move(spec.eq!, spec.id, r);
        }
        return void bounce(ghost, origin);
      case 'exp':
        if (target?.kind === 'side') {
          ghost.remove();
          return root(spec.eq!, spec.side!);
        }
        return void bounce(ghost, origin);
    }
  },
  end() {
    dragging = null;
    invalidNear = null;
    showZone(null, null, false);
    setDropHint();
    if (!busy) scrollEl.querySelectorAll('.lifted').forEach((n) => n.classList.remove('lifted'));
    markTargets();
  },
  panArea: () => scrollEl,
});

// ---------- Start ----------

function loadProblem(i: number) {
  pIndex = i;
  state = { eqs: [] };
  history = [];
  sel = null;
  computed = false;
  computeMsg = null;
  renderProblem();
  renderSheet();
}

renderList();
loadProblem(0);
