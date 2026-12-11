// Het blad in de browser: toestand en historie, tekenen, FLIP en ploep, en gebaren (slepen en tikken)
// die acties van de rekenkern worden. De rekenkern beslist wat mag; dit bestand laat het zien.

import type { Drawn } from '../content/draw';
import { formula } from '../content/formulas';
import { plainSymbol, SYMBOLS } from '../content/symbols';
import { close } from '../engine/evaluate';
import { atomsOf, type Eq, locate, other, parseEq, type Side } from '../engine/expr';
import { canNegate, plugFor } from '../engine/ops';
import {
  type Action,
  type Anim,
  apply as applyAction,
  compute as computeSheet,
  type ComputeResult,
  isRefusal,
  type Refusal,
  type Row,
  type Sheet,
} from '../engine/sheet';
import { solution, type Tip, tip as findTip, tipInput, trapWhy } from '../engine/tip';
import { fmt } from '../engine/units';
import * as X from '../texts';
import { type DragSpec, enableDrag, Ghost, type Hooks, motionOK, SPRING, type Target } from './drag';
import { h, lineNodes, renderEq, richText, type SheetCtx } from './render';

export type Verdict = 'ok' | 'wrong' | 'other' | 'none'; // juist gevraagde, fout gevraagde, ander resultaat, niets
export interface SheetHooks {
  onChange(): void;
  onComputed(r: ComputeResult, verdict: Verdict): void;
  onHint?(): void;
}

/** Wat er gekozen is bij tikken (in plaats van slepen). */
type Sel =
  | null
  | { kind: 'card'; id: string }
  | { kind: 'eq'; eq: string }
  | { kind: 'factor'; eq: string; fid: string }
  | { kind: 'term'; eq: string; tid: string }
  | { kind: 'exp'; eq: string; side: Side }
  | { kind: 'neg'; eq: string; side: Side };

/** Hoe een wijziging in beeld komt. */
interface Fx {
  /** Nieuwe blokjes die uit een punt openploepen (het gat, of waar je losliet). */
  pop?: { ids: string[]; from: DOMRect };
  /** Vertrekpunt dat afwijkt van de oude plaats (waar het spookbeeld losgelaten werd). */
  from?: Map<string, DOMRect>;
  /** Blokjes die even oplichten. */
  flash?: string[];
}

/** De uitkomst van Reken uit, zichtbaar tot de volgende wijziging. */
interface Shown {
  r: ComputeResult;
  verdict: Verdict;
  trap: string | null;
}

interface Attempt {
  sheet: Sheet;
  anim: Anim;
  msg: string;
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

function nearestIn(view: DOMRect, els: Iterable<HTMLElement>, x: number, y: number): { el: HTMLElement | null; d: number } {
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

export class SheetView {
  private state: Sheet = { rows: [] };
  private history: Sheet[] = [];
  private sel: Sel = null;
  private dragging: DragSpec | null = null;
  /** Tijdens een korte animatie (ploep, doorstrepen, terugvliegen) wacht alle invoer even. */
  private busy = false;
  private dead = false;
  private shown: Shown | null = null;
  /** De tip die oplicht, tot de volgende wijziging. */
  private tip: Tip | null = null;
  private pendingSay = '';
  private invalidNear: HTMLElement | null = null;
  private toastTimer = 0;
  private n = 0;
  private readonly mkId = () => `e${++this.n}`;
  private readonly cards = new Map<string, Eq>();
  private readonly off: (() => void)[] = [];

  private readonly scroll: HTMLElement;
  private readonly zone: HTMLElement;
  private readonly tools: HTMLElement;
  private readonly feedback: HTMLElement;
  private readonly live: HTMLElement;
  private readonly undoBtn: HTMLButtonElement;
  private readonly clearBtn: HTMLButtonElement;
  private readonly computeBtn: HTMLButtonElement;
  private readonly nextBtn: HTMLButtonElement;
  private readonly tipBtn: HTMLButtonElement;
  private readonly newEq: HTMLElement;
  private readonly removeBtn: HTMLButtonElement;

  constructor(
    private readonly root: HTMLElement,
    private readonly list: HTMLElement,
    private readonly problem: Drawn,
    private readonly hooks: SheetHooks,
    /** De formules in de lijst: de Tip wijst enkel die aan. */
    private readonly formulas: readonly string[],
  ) {
    const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
    this.scroll = $('sheet-scroll');
    this.zone = $('side-zone');
    this.tools = $('sheet-tools');
    this.feedback = $('feedback');
    this.live = $('live');
    this.undoBtn = $('undo');
    this.clearBtn = $('clear');
    this.computeBtn = $('compute');
    this.nextBtn = $('next');
    this.tipBtn = $('tip');
    this.feedback.replaceChildren();

    this.newEq = h('div', 'new-eq', X.UI.newEq);
    this.newEq.tabIndex = 0;
    this.newEq.setAttribute('role', 'button');
    root.append(this.newEq);
    this.removeBtn = h('button', 'remove-btn', X.UI.removeEq) as HTMLButtonElement;
    this.removeBtn.type = 'button';
    this.removeBtn.onclick = (e) => {
      e.stopPropagation();
      if (this.sel?.kind === 'eq') this.act({ k: 'remove', row: this.sel.eq });
    };

    this.on(this.scroll, 'click', (e) => this.onSheetClick(e as MouseEvent));
    this.on(this.scroll, 'scroll', () => {
      this.updateFades();
      this.positionRemoveButton();
    });
    this.on(list, 'click', (e) => this.onCardClick(e as MouseEvent));
    this.on(this.newEq, 'click', () => {
      if (this.sel?.kind === 'card' && !this.busy) void this.tapNewEq();
    });
    this.on(document, 'keydown', (e) => this.onKey(e as KeyboardEvent));
    this.on(document, 'click', (e) => {
      const t = e.target as HTMLElement;
      if (this.sel && !t.closest('.card, .sheet, .remove-btn')) {
        this.sel = null;
        this.markTargets();
      }
    });
    this.on(window, 'resize', () => this.render());
    // Wie met Tab door het blad of de lijst gaat, ziet altijd waar de focus staat.
    const reveal = (e: Event) => (e.target as HTMLElement).scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
    this.on(root, 'focusin', reveal);
    this.on(list, 'focusin', reveal);
    this.off.push(enableDrag([list, root], this.dragHooks()));
    this.render();
  }

  get sheet(): Sheet {
    return this.state;
  }

  /** Voert een actie uit zoals een tik dat doet (zonder spookbeeld). */
  apply(a: Action): void {
    if (this.busy || this.dead) return;
    this.act(a, (anim) => ({ flash: anim.added ?? anim.changed }));
  }

  /** De knop Tip: telt als hint (onHint) en toont de tip. */
  hint(): void {
    if (this.busy || this.dead) return;
    this.hooks.onHint?.();
    this.showTip();
  }

  /**
   * Laat oplichten wat je moet slepen (src) en waarheen (dst), met één zin; weg bij de volgende wijziging.
   * Zonder argument: de tip voor het blad zoals het nu is (telt niet als hint; voor het voorbeeld).
   */
  showTip(t: Tip = findTip(this.state, tipInput(this.problem, this.formulas), this.history.at(-1))): void {
    if (this.dead) return;
    this.tip = t;
    this.sel = null;
    this.markTargets();
    this.applyTip();
    this.renderFeedback();
    this.say(X.tipText(t, this.eqById));
    // Wat oplicht, moet je ook zien: een kaartje onderaan de lijst of een gat rechts buiten beeld.
    for (const el of document.querySelectorAll<HTMLElement>('[data-tip]'))
      el.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: motionOK() ? 'smooth' : 'auto' });
  }

  /**
   * Zet de oplossing op het blad zoals de Tip ze voorzegt, en rekent uit (Verkennen: "Opgelost").
   * De oplossing is één stap: Stap terug zet het blad van daarvoor terug.
   */
  solve(): void {
    if (this.busy || this.dead) return;
    const done = solution(this.state, tipInput(this.problem, this.formulas), this.mkId);
    if (!done) return;
    if (done !== this.state) this.commit(done, {}, undefined, { silent: true });
    this.compute();
  }

  undo(): void {
    if (this.busy || this.dead) return;
    const prev = this.history.pop();
    if (!prev) return;
    const before = this.snapshot();
    this.state = prev;
    this.sel = null;
    this.shown = null;
    this.tip = null;
    this.render();
    this.flip(before, {});
    this.say(X.LIVE.undo);
    this.hooks.onChange();
  }

  clear(): void {
    if (this.busy || this.dead || !this.state.rows.length) return;
    this.commit({ rows: [] }, {}, X.LIVE.clear);
  }

  /**
   * Reken uit: elke klare regel wordt "X = …" en krijgt haar uitkomst.
   * Een regel waar X rechts staat, wordt eerst omgedraaid (dat is een stap: Stap terug zet hem terug).
   */
  compute(): void {
    if (this.busy || this.dead || !this.state.rows.length) return;
    const d = this.problem;
    const asked = d.t.asked;
    const r = computeSheet(this.state, d.values, asked);
    let verdict: Verdict = r.results.length ? 'other' : 'none';
    let trap: string | null = null;
    if (r.asked) {
      const ok = Number.isFinite(r.asked.value) && close(r.asked.value, d.truth[asked]);
      verdict = ok ? 'ok' : 'wrong';
      if (!ok) {
        const row = r.sheet.rows.find((x) => x.eq.id === r.asked!.row);
        trap = row ? trapWhy(row, d.t.traps ?? []) : null;
      }
    }
    const shown: Shown = { r, verdict, trap };
    if (r.sheet.rows.some((x, i) => x !== this.state.rows[i])) this.commit(r.sheet, {}, undefined, { shown, silent: true });
    else {
      this.shown = shown;
      this.sel = null;
      this.tip = null;
      this.render();
    }
    this.say(this.feedbackText());
    this.hooks.onComputed(r, verdict);
  }

  destroy(): void {
    this.dead = true;
    this.off.forEach((f) => f());
    this.off.length = 0;
    clearTimeout(this.toastTimer);
    this.newEq.remove();
    this.removeBtn.remove();
    this.zone.className = 'side-zone';
    document.body.classList.remove('has-pick');
    this.setDropHint();
  }

  // ---------- Toestand ----------

  private on(t: EventTarget, type: string, fn: (e: Event) => void) {
    t.addEventListener(type, fn);
    this.off.push(() => t.removeEventListener(type, fn));
  }

  private card(id: string): Eq {
    let eq = this.cards.get(id);
    if (!eq) {
      let n = 0;
      eq = parseEq(formula(id).src, () => `c${id}-${n++}`);
      this.cards.set(id, eq);
    }
    return eq;
  }

  private rowById = (id: string): Row | undefined => this.state.rows.find((r) => r.eq.id === id);
  private eqById = (id: string): Eq | undefined => this.rowById(id)?.eq;
  private rowEl = (id: string) => this.scroll.querySelector<HTMLElement>(`.eq-row[data-eq="${id}"]`);
  private fwEl = (fid: string) => this.scroll.querySelector<HTMLElement>(`.fw[data-fid="${fid}"]`);
  private cardEl = (id: string) => this.list.querySelector<HTMLElement>(`.card[data-formula="${id}"]`);
  private rowOf = (el: HTMLElement) => el.closest<HTMLElement>('.eq-row')?.dataset.eq ?? '';

  /** Probeert een actie; een weigering geeft meteen de uitleg. */
  private attempt(a: Action): Attempt | null {
    const res = applyAction(this.state, a, this.mkId);
    if (isRefusal(res)) {
      this.refuse(res);
      return null;
    }
    return { ...res, msg: this.describe(a, res.anim) };
  }

  private act(a: Action, fx: (anim: Anim) => Fx = () => ({})): boolean {
    const ok = this.attempt(a);
    if (!ok) return false;
    this.commit(ok.sheet, fx(ok.anim), ok.msg);
    return true;
  }

  private commit(next: Sheet, fx: Fx, msg?: string, opts: { shown?: Shown; silent?: boolean } = {}) {
    if (this.dead) return;
    this.history.push(this.state);
    const before = this.snapshot();
    fx.from?.forEach((r, k) => before.set(k, r));
    this.state = next;
    this.sel = null;
    this.tip = null;
    this.shown = opts.shown ?? null;
    this.render();
    this.flip(before, fx);
    if (msg) this.say(msg);
    if (fx.pop && 'vibrate' in navigator) navigator.vibrate?.(8);
    if (!opts.silent) this.hooks.onChange();
  }

  private refuse(r: Refusal) {
    if (r.refused === 'mismatch') this.toast(X.REFUSE.mismatch(r.src, r.hole));
    else if (r.refused === 'no-head') this.toast(X.REFUSE.noHead());
    else if (r.refused === 'not-every-term') this.toast(X.REFUSE.notEvery(r.atom));
  }

  /** De melding voor aria-live, gelezen uit het blad van vóór de actie. */
  private describe(a: Action, anim: Anim): string {
    const loc = (row: string, id: string) => {
      const eq = this.eqById(row);
      return eq ? locate(eq, id) : null;
    };
    switch (a.k) {
      case 'place':
        return X.LIVE.placed(formula(a.formula).name);
      case 'plugCard':
        return X.LIVE.plugged(formula(a.formula).name, a.hole);
      case 'plugRow': {
        const from = this.rowById(a.from);
        return X.LIVE.plugged(from ? formula(from.base).name : '', a.hole);
      }
      case 'moveFactor': {
        const f = loc(a.row, a.fid)?.factor;
        return X.LIVE.moved(f?.k === 'atom' ? plainSymbol(f.atom) : X.LIVE.groupName);
      }
      case 'moveTerm': {
        const t = loc(a.row, a.tid)?.term;
        const first = t ? atomsOf([t])[0] : undefined;
        return X.LIVE.termMoved(first ? plainSymbol(first.atom) : '');
      }
      case 'combine': {
        const f = loc(a.row, a.a)?.factor;
        const x = f?.k === 'atom' ? plainSymbol(f.atom) : '';
        return anim.kind === 'merge' ? X.LIVE.merged(x) : X.LIVE.cancelled(x);
      }
      case 'root':
        return X.LIVE.root;
      case 'negate':
        return X.LIVE.negate;
      case 'swap':
        return X.LIVE.swap;
      case 'remove':
        return X.LIVE.removed;
    }
  }

  // ---------- Tekenen ----------

  /** Waar de focus in het blad staat, als selector die ook na het hertekenen klopt. */
  private focusKey(): { sel: string; row: string } | null {
    const a = document.activeElement as HTMLElement | null;
    if (!a || !this.scroll.contains(a)) return null;
    const row = this.rowOf(a);
    const fw = a.closest<HTMLElement>('.fw');
    const kind = ['side', 'exp-handle', 'neg-handle', 'grip', 'eqsign'].find((c) => a.classList.contains(c));
    let sel = '';
    if (a.matches('.f') && fw) sel = `.fw[data-fid="${fw.dataset.fid}"] > .f`;
    else if (a.matches('.fw')) sel = `.fw[data-fid="${a.dataset.fid}"]`;
    else if (a.matches('.term')) sel = `.term[data-tid="${a.dataset.tid}"]`;
    else if (kind) sel = `.${kind}[data-eq="${a.dataset.eq}"]` + (a.dataset.side ? `[data-side="${a.dataset.side}"]` : '');
    return { sel, row };
  }

  /** Na het hertekenen: de focus terug op hetzelfde blok, anders op de greep van die regel. */
  private restoreFocus(k: { sel: string; row: string } | null) {
    if (!k) return;
    const el =
      (k.sel ? this.scroll.querySelector<HTMLElement>(k.sel) : null) ??
      this.rowEl(k.row)?.querySelector<HTMLElement>('.grip') ??
      this.scroll.querySelector<HTMLElement>('.grip');
    el?.focus({ preventScroll: true });
  }

  private render() {
    if (this.dead) return;
    const focus = this.focusKey();
    const rows = this.state.rows;
    this.root.classList.remove('solved', 'wrong');
    if (!rows.length) {
      const drop = h('div', 'empty-drop', h('span', 'empty-icon', '＋'), h('span', '', X.UI.dropHere));
      this.scroll.replaceChildren(drop);
      this.root.classList.add('empty');
    } else {
      this.root.classList.remove('empty');
      const d = this.problem;
      const ctx: SheetCtx = { givens: d.values, asked: d.t.asked };
      const wrap = h('div', 'rows');
      for (const row of rows) {
        const el = renderEq(row.eq, 'sheet', ctx);
        const res = this.shown?.r.results.find((x) => x.row === row.eq.id);
        if (res) {
          const isAsked = res.atom === ctx.asked;
          const ok = isAsked && Number.isFinite(res.value) && close(res.value, d.truth[ctx.asked]);
          const unit = SYMBOLS[res.atom]?.unit ?? '';
          const cls = isAsked ? (ok ? ' ok' : ' wrong') : '';
          const out = h('span', 'row-result' + cls, h('span', 'op', '='), h('span', 'res', fmt(res.value), h('span', 'unit', unit)));
          el.querySelector('.eq')!.append(out);
          if (isAsked) el.classList.add(ok ? 'solved-row' : 'wrong-row');
        }
        wrap.append(el);
      }
      this.scroll.replaceChildren(wrap);
      this.fitRows(wrap);
    }
    this.markTargets();
    this.updateFades();
    this.renderFeedback();
    this.undoBtn.disabled = this.history.length === 0;
    this.clearBtn.disabled = rows.length === 0;
    this.tools.hidden = this.history.length === 0 && rows.length === 0;
    this.applyTip();
    this.restoreFocus(focus);
  }

  /** Zet .tip-hl en data-tip op bron en doel van de huidige tip (en wist de vorige). */
  private applyTip() {
    document.querySelectorAll<HTMLElement>('[data-tip], .tip-hl').forEach((el) => {
      el.removeAttribute('data-tip');
      el.classList.remove('tip-hl');
    });
    const t = this.tip;
    if (!t || this.dead) return;
    const mark = (el: Element | null | undefined, role?: 'src' | 'dst') => {
      if (!(el instanceof HTMLElement)) return;
      el.classList.add('tip-hl');
      if (role) el.dataset.tip = role;
    };
    const row = (id: string) => this.rowEl(id);
    const hole = (rowId: string, sym: string) => row(rowId)?.querySelector(`.tile.hole[data-sym="${sym}"]`);
    const grip = (rowId: string) => row(rowId)?.querySelector('.grip');
    const across = (rowId: string, side: Side | undefined) => (side ? row(rowId)?.querySelector(`.side[data-side="${other(side)}"]`) : null);
    switch (t.k) {
      case 'place':
      case 'helper':
        mark(this.cardEl(t.formula), 'src');
        mark(this.newEq, 'dst');
        break;
      case 'plug-card':
        mark(this.cardEl(t.formula), 'src');
        mark(hole(t.row, t.hole), 'dst');
        break;
      case 'plug-row':
        mark(grip(t.from), 'src');
        mark(hole(t.row, t.hole), 'dst');
        break;
      case 'algebra': {
        const a = t.action;
        const eq = this.eqById(t.row);
        if (!eq) break;
        if (a.k === 'moveFactor' || a.k === 'moveTerm') {
          const id = a.k === 'moveFactor' ? a.fid : a.tid;
          const el = a.k === 'moveFactor' ? this.fwEl(id) : this.scroll.querySelector(`.term[data-tid="${id}"]`);
          mark(el, 'src');
          mark(across(t.row, locate(eq, id)?.side), 'dst');
        } else if (a.k === 'combine') {
          // Sleep het blokje dat je als blokje kan grijpen: in een som grijp je de hele term.
          const inSum = (id: string) => {
            const l = locate(eq, id);
            return !!l && eq[l.side].length > 1;
          };
          const [src, dst] = inSum(a.a) && !inSum(a.b) ? [a.b, a.a] : [a.a, a.b];
          mark(this.fwEl(src), 'src');
          mark(this.fwEl(dst), 'dst');
        } else if (a.k === 'root') {
          mark(row(t.row)?.querySelector(`.exp-handle[data-side="${a.side}"]`), 'src');
          mark(across(t.row, a.side), 'dst');
        } else if (a.k === 'negate') {
          const side: Side = canNegate(eq, 'l') ? 'l' : 'r';
          mark(row(t.row)?.querySelector(`.neg-handle[data-side="${side}"]`), 'src');
          mark(across(t.row, side), 'dst');
        }
        break;
      }
      case 'compute':
        mark(this.computeBtn, 'src');
        break;
      case 'wrong':
        if (t.undo) {
          mark(this.undoBtn, 'src');
          mark(row(t.row));
        } else mark(grip(t.row), 'src');
        break;
      case 'unneeded':
        mark(grip(t.row), 'src');
        break;
      case 'stuck':
        if (t.undo) {
          mark(this.undoBtn, 'src');
          mark(row(t.row));
        } else mark(grip(t.row), 'src');
        break;
    }
  }

  /** Is een regel te breed, dan krimpt alles eerst tot 80%; daarna pant het blad. */
  private fitRows(rows: HTMLElement) {
    rows.style.fontSize = '';
    const avail = this.scroll.clientWidth - 40;
    const w = rows.scrollWidth;
    if (w > avail) rows.style.fontSize = `${Math.max(0.8, avail / w)}em`;
  }

  private updateFades() {
    const s = this.scroll;
    this.root.classList.toggle('fade-l', s.scrollLeft > 2);
    this.root.classList.toggle('fade-r', s.scrollLeft + s.clientWidth < s.scrollWidth - 2);
  }

  private resultText(): string {
    const d = this.problem;
    const a = this.shown?.r.asked;
    if (!a) return '';
    const unit = SYMBOLS[d.t.asked]?.unit ?? '';
    return fmt(a.value) + (unit ? ' ' + unit : '');
  }

  private feedbackText(): string {
    const s = this.shown;
    const asked = this.problem.t.asked;
    if (!s) return '';
    if (s.verdict === 'ok') return X.juist(this.problem.t.askedLabel, this.resultText());
    if (s.verdict === 'wrong') return X.fout(s.trap);
    if (s.verdict === 'other') return X.plain(X.otherResult(asked));
    return s.r.why ? X.plain(X.why(s.r.why)) : '';
  }

  private renderFeedback() {
    this.feedback.querySelectorAll(':scope > :not(#toast)').forEach((n) => n.remove());
    const s = this.shown;
    const solved = s?.verdict === 'ok';
    this.nextBtn.hidden = !solved;
    this.computeBtn.hidden = solved;
    this.tipBtn.hidden = solved;
    this.computeBtn.disabled = this.state.rows.length === 0;
    if (this.tip) {
      const box = h('div', 'tip-box', h('span', 'tip-icon', '💡'), h('span', '', ...richText(X.tipText(this.tip, this.eqById))));
      // Na een fout antwoord blijft de uitleg staan, met de tip eronder.
      if (s?.verdict === 'wrong') this.feedback.append(h('div', 'wrong-box', this.feedbackText()));
      this.feedback.append(box);
      return;
    }
    if (!this.state.rows.length) {
      this.feedback.append(h('div', 'hint', X.EMPTY));
      return;
    }
    if (s?.verdict === 'ok') {
      this.feedback.append(h('div', 'deriv', h('span', 'check', '✓'), h('span', 'result', this.feedbackText())));
      this.root.classList.add('solved');
      return;
    }
    if (s?.verdict === 'wrong') {
      this.feedback.append(h('div', 'wrong-box', this.feedbackText()));
      this.root.classList.add('wrong');
      return;
    }
    if (s?.verdict === 'other') {
      this.feedback.append(h('div', 'info-box', ...lineNodes(X.otherResult(this.problem.t.asked))));
      return;
    }
    if (s?.verdict === 'none' && s.r.why) {
      this.feedback.append(h('div', 'info-box', ...lineNodes(X.why(s.r.why))));
      return;
    }
    const hint = h('div', 'hint');
    X.HELP.forEach(([b, rest], i) => {
      if (i) hint.append(' · ');
      hint.append(h('b', '', b), rest);
    });
    this.feedback.append(hint);
  }

  private toast(line: X.Line) {
    this.feedback.querySelector('#toast')?.remove();
    const t = h('div', 'toast', ...lineNodes(line));
    t.id = 'toast';
    this.feedback.prepend(t);
    clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => t.remove(), 3200);
    this.say(X.plain(line));
  }

  /** Meldt iets via aria-live; meldingen uit hetzelfde frame (een stap en de tip erna) komen samen. */
  private say(msg: string) {
    if (!msg) return;
    if (this.pendingSay) {
      this.pendingSay += ' ' + msg;
      return;
    }
    this.pendingSay = msg;
    this.live.textContent = '';
    requestAnimationFrame(() => {
      this.live.textContent = this.pendingSay;
      this.pendingSay = '';
    });
  }

  private specToSel(d: DragSpec): Sel {
    switch (d.kind) {
      case 'formula':
        return { kind: 'card', id: d.id };
      case 'eq':
        return { kind: 'eq', eq: d.id };
      case 'factor':
        return { kind: 'factor', eq: d.eq!, fid: d.id };
      case 'term':
        return { kind: 'term', eq: d.eq!, tid: d.id };
      case 'exp':
        return { kind: 'exp', eq: d.eq!, side: d.side! };
      case 'neg':
        return { kind: 'neg', eq: d.eq!, side: d.side! };
    }
  }

  /** Zegt de tip net dat dit blokje naar de overkant moet? Dan trekt de magneet van gelijke blokjes niet. */
  private tipMoves(fid: string): boolean {
    const t = this.tip;
    return t?.k === 'algebra' && t.action.k === 'moveFactor' && t.action.fid === fid;
  }

  /** De kant waar een gekozen blokje, term of greep staat. */
  private sideOfSel(src: Sel): Side | null {
    if (!src || src.kind === 'card' || src.kind === 'eq') return null;
    if (src.kind === 'exp' || src.kind === 'neg') return src.side;
    const eq = this.eqById(src.eq);
    if (!eq) return null;
    return locate(eq, src.kind === 'factor' ? src.fid : src.tid)?.side ?? null;
  }

  /** Wat oplicht hangt af van wat je sleept of gekozen hebt. */
  private markTargets() {
    const drag = this.dragging;
    const src: Sel = drag ? this.specToSel(drag) : this.sel;
    this.scroll
      .querySelectorAll('.valid, .invalid, .match, .drop-side, .selected')
      .forEach((n) => n.classList.remove('valid', 'invalid', 'match', 'drop-side', 'selected'));

    if (src?.kind === 'card' || src?.kind === 'eq') {
      const plugging = src.kind === 'card' ? this.card(src.id) : this.eqById(src.eq);
      for (const hole of this.scroll.querySelectorAll<HTMLElement>('.tile.hole')) {
        if (src.kind === 'eq' && this.rowOf(hole) === src.eq) continue;
        const ok = !!plugging && !!plugFor(plugging, hole.dataset.sym!);
        hole.classList.add(ok ? 'valid' : 'invalid');
      }
      if (src.kind === 'eq' && !drag) this.rowEl(src.eq)?.classList.add('selected');
    }
    const side = this.sideOfSel(src);
    if (src && side && src.kind !== 'card' && src.kind !== 'eq') {
      const eq = this.eqById(src.eq)!;
      const row = this.rowEl(src.eq);
      row?.querySelector(`.side[data-side="${other(side)}"]`)?.classList.add('drop-side', 'valid');
      if (src.kind === 'factor') {
        const f = locate(eq, src.fid)?.factor;
        if (f?.k === 'atom' && !this.tipMoves(src.fid))
          row?.querySelectorAll<HTMLElement>(`.fw[data-atom="${f.atom}"]:not([data-nested])`).forEach((fw) => {
            if (fw.dataset.fid !== src.fid) fw.classList.add('match', 'valid');
          });
        if (!drag) this.fwEl(src.fid)?.classList.add('selected');
      }
      if (!drag && src.kind === 'term') row?.querySelector(`.term[data-tid="${src.tid}"]`)?.classList.add('selected');
      if (!drag && src.kind === 'exp') row?.querySelector(`.exp-handle[data-side="${src.side}"]`)?.classList.add('selected');
      if (!drag && src.kind === 'neg') row?.querySelector(`.neg-handle[data-side="${src.side}"]`)?.classList.add('selected');
    }
    const picked = this.sel?.kind === 'card' ? this.sel.id : null;
    this.list.querySelectorAll<HTMLElement>('.card').forEach((c) => {
      c.classList.toggle('picked', c.dataset.formula === picked);
      c.classList.toggle('selected', c.dataset.formula === picked);
    });
    document.body.classList.toggle('has-pick', !!picked);
    document.body.classList.toggle('has-sel-factor', !!side && !drag);
    this.root.classList.toggle('accepting', src?.kind === 'card' && !this.state.rows.length);
    this.positionRemoveButton();
  }

  private positionRemoveButton() {
    const row = this.sel?.kind === 'eq' ? this.rowEl(this.sel.eq) : null;
    if (!row || this.dead) {
      this.removeBtn.remove();
      return;
    }
    if (this.removeBtn.parentElement !== this.root) this.root.append(this.removeBtn);
    const gr = row.querySelector('.grip')!.getBoundingClientRect();
    const sr = this.root.getBoundingClientRect();
    this.removeBtn.style.left = `${Math.max(64, gr.left - sr.left + 20)}px`;
    this.removeBtn.style.top = `${Math.max(40, gr.top - sr.top + 2)}px`;
  }

  // ---------- Animatie ----------

  private snapshot(): Map<string, DOMRect> {
    const m = new Map<string, DOMRect>();
    this.scroll.querySelectorAll<HTMLElement>('[data-fk]').forEach((el) => m.set(el.dataset.fk!, el.getBoundingClientRect()));
    return m;
  }

  /** FLIP: elk blokje glijdt van zijn oude naar zijn nieuwe plaats; nieuwe blokjes ploepen open. */
  private flip(before: Map<string, DOMRect>, fx: Fx) {
    const scroll = this.scroll;
    for (const id of fx.flash ?? []) {
      const el = scroll.querySelector<HTMLElement>(`[data-fk="${id}"]`);
      el?.classList.add('just-added');
      setTimeout(() => el?.classList.remove('just-added'), 900);
    }
    if (!motionOK()) return;
    const pops = new Set(fx.pop?.ids ?? []);
    const fresh = new Set<Element>();
    const deltas = new Map<Element, [number, number]>();
    const insideFresh = (el: Element) => {
      for (let p = el.parentElement; p && p !== scroll; p = p.parentElement) if (fresh.has(p)) return true;
      return false;
    };
    scroll.querySelectorAll<HTMLElement>('[data-fk]').forEach((el) => {
      if (insideFresh(el)) return;
      const k = el.dataset.fk!;
      const now = el.getBoundingClientRect();
      if (fx.pop && pops.has(k)) {
        const f = fx.pop.from;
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
        if (el.matches('.fw, .term, .eq-row')) {
          el.animate([{ opacity: 0, transform: 'scale(.6)' }, { opacity: 1, transform: 'none' }], { duration: 260, easing: SPRING });
          fresh.add(el);
        } else {
          el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 240, easing: 'ease-out' });
        }
        return;
      }
      let dx = old.left - now.left;
      let dy = old.top - now.top;
      for (let p = el.parentElement; p && p !== scroll; p = p.parentElement) {
        const d = deltas.get(p);
        if (d) {
          dx -= d[0];
          dy -= d[1];
          break;
        }
      }
      deltas.set(el, [old.left - now.left, old.top - now.top]);
      if (Math.abs(dx) + Math.abs(dy) < 0.5) return;
      el.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }], {
        duration: 320,
        easing: 'cubic-bezier(.2,.8,.2,1)',
      });
    });
    // De puntjes, tekens en breukstrepen springen; laat ze pas na het glijden verschijnen.
    scroll.querySelectorAll('.op').forEach((o) => o.animate([{ opacity: 0 }, { opacity: 0, offset: 0.55 }, { opacity: 1 }], { duration: 340 }));
  }

  private clearLifted() {
    this.scroll.querySelectorAll('.lifted').forEach((n) => n.classList.remove('lifted'));
  }

  /** Terugvliegen; tot het spookbeeld thuis is, blijft het origineel verborgen. */
  private async bounce(ghost: Ghost, to: DOMRect) {
    this.busy = true;
    await ghost.flyBack(to);
    this.busy = false;
    this.clearLifted();
  }

  private async flyThen(ghost: Ghost, to: DOMRect, opts: Parameters<Ghost['flyTo']>[1], then: () => void) {
    this.busy = true;
    await ghost.flyTo(to, opts);
    ghost.remove();
    this.busy = false;
    then();
  }

  // ---------- Gebaren → acties ----------

  /** Een kaartje of regel op een gat: eerst kijken of het past, dan vliegen en ploepen. */
  private async plugInto(a: Action, hole: HTMLElement, ghost: Ghost, origin: DOMRect, ms: number) {
    const ok = this.attempt(a);
    if (!ok) return this.bounce(ghost, origin);
    const r = hole.getBoundingClientRect();
    await this.flyThen(ghost, r, { ms, fade: 0.25 }, () => this.commit(ok.sheet, { pop: { ids: ok.anim.added ?? [], from: r } }, ok.msg));
  }

  /** Een factor of term naar de overkant; met een spookbeeld glijdt hij van waar je losliet. */
  private moveAcross(a: Action, key: string, ghost?: Ghost, origin?: DOMRect) {
    const ok = this.attempt(a);
    if (!ok) {
      if (ghost && origin) void this.bounce(ghost, origin);
      return;
    }
    const fx: Fx = {};
    if (ghost) {
      fx.from = new Map([[key, ghost.el.getBoundingClientRect()]]);
      ghost.remove();
    }
    this.commit(ok.sheet, fx, ok.msg);
  }

  /** Blokje a op een gelijk blokje b: wegdelen (doorstrepen) of samennemen tot één macht. */
  private async combineOnto(eqId: string, aId: string, bId: string, past: boolean, ghost?: Ghost, origin?: DOMRect) {
    const a: Action = { k: 'combine', row: eqId, a: aId, b: bId };
    const res = applyAction(this.state, a, this.mkId);
    if (isRefusal(res)) {
      // Niet samen te nemen, maar wel voorbij het =: dan gewoon overbrengen.
      if (res.refused === 'invalid' && past) return this.moveAcross({ k: 'moveFactor', row: eqId, fid: aId }, aId, ghost, origin);
      this.refuse(res);
      if (ghost && origin) await this.bounce(ghost, origin);
      return;
    }
    const msg = this.describe(a, res.anim);
    const aEl = this.fwEl(aId);
    const bEl = this.fwEl(bId);
    this.busy = true;
    if (res.anim.kind === 'cancel') {
      // Zoals op papier: de blokjes worden doorstreept, daarna schuift de rest aan.
      if (ghost && aEl) {
        await ghost.flyTo(aEl.getBoundingClientRect(), { ms: 180, fit: false, easing: SPRING });
        ghost.remove();
      } else ghost?.remove();
      aEl?.classList.remove('lifted');
      for (const id of res.anim.gone ?? []) this.fwEl(id)?.classList.add('striking');
      await wait(motionOK() ? 560 : 0);
    } else {
      const g = ghost ?? (aEl ? new Ghost(aEl) : null);
      aEl?.classList.add('lifted');
      if (g && bEl) await g.flyTo(bEl.getBoundingClientRect(), { ms: 180, fade: 0.2 });
      g?.remove();
    }
    this.busy = false;
    this.commit(res.sheet, { flash: res.anim.kind === 'cancel' ? res.anim.changed : [bId] }, msg);
  }

  // Tikken: het kaartje vliegt naar het gat of naar het blad.
  private async tapPlug(hole: HTMLElement) {
    if (this.sel?.kind !== 'card') return;
    const id = this.sel.id;
    const ok = this.attempt({ k: 'plugCard', formula: id, row: this.rowOf(hole), hole: hole.dataset.sym! });
    const card = this.cardEl(id);
    if (!ok || !card) return;
    const r = hole.getBoundingClientRect();
    await this.flyThen(new Ghost(card), r, { ms: 220, fade: 0.3 }, () =>
      this.commit(ok.sheet, { pop: { ids: ok.anim.added ?? [], from: r } }, ok.msg),
    );
  }

  private async tapNewEq() {
    if (this.sel?.kind !== 'card') return;
    const id = this.sel.id;
    const ok = this.attempt({ k: 'place', formula: id });
    const card = this.cardEl(id);
    if (!ok || !card) return;
    const s = this.scroll.getBoundingClientRect();
    const r = new DOMRect(s.left + s.width / 2 - 70, s.bottom - 90, 140, 50);
    await this.flyThen(new Ghost(card), r, { ms: 220, fade: 0.3, fit: false }, () =>
      this.commit(ok.sheet, { pop: { ids: [`row-${ok.anim.newRow}`], from: r } }, ok.msg),
    );
  }

  private onCardClick(e: MouseEvent) {
    const card = (e.target as HTMLElement).closest<HTMLElement>('.card');
    if (!card || this.busy) return;
    const id = card.dataset.formula!;
    this.sel = this.sel?.kind === 'card' && this.sel.id === id ? null : { kind: 'card', id };
    this.markTargets();
    if (this.sel) this.say(X.LIVE.pickCard(this.state.rows.length > 0));
  }

  private onSheetClick(e: MouseEvent) {
    if (this.busy) return;
    const t = e.target as HTMLElement;
    const row = t.closest<HTMLElement>('.eq-row');
    const eqId = row?.dataset.eq;
    const hole = t.closest<HTMLElement>('.tile.hole');
    const fw = t.closest<HTMLElement>('.fw:not([data-nested])');
    const term = t.closest<HTMLElement>('.term:not([data-nested])');
    const sign = t.closest<HTMLElement>('.eqsign');
    const sideEl = t.closest<HTMLElement>('.side');
    const handle = t.closest<HTMLElement>('.exp-handle');
    const neg = t.closest<HTMLElement>('.neg-handle');
    const grip = t.closest<HTMLElement>('.grip');
    const sel = this.sel;

    if (sel?.kind === 'card') {
      if (hole?.classList.contains('valid')) return void this.tapPlug(hole);
      if (hole) return void this.attempt({ k: 'plugCard', formula: sel.id, row: this.rowOf(hole), hole: hole.dataset.sym! });
      return void this.tapNewEq();
    }
    if (sel?.kind === 'eq' && hole && this.rowOf(hole) !== sel.eq) {
      this.act({ k: 'plugRow', from: sel.eq, row: this.rowOf(hole), hole: hole.dataset.sym! }, (anim) => ({ flash: anim.added }));
      return;
    }
    if (sel && sel.kind !== 'eq' && eqId === sel.eq) {
      const eq = this.eqById(sel.eq)!;
      const from = this.sideOfSel(sel);
      const across = !!sign || (!!sideEl && sideEl.dataset.side !== from);
      if (sel.kind === 'factor') {
        if (fw?.dataset.fid === sel.fid) {
          this.sel = null;
          return this.markTargets();
        }
        const f = locate(eq, sel.fid)?.factor;
        if (fw && f?.k === 'atom' && fw.dataset.atom === f.atom) {
          const past = fw.closest<HTMLElement>('.side')?.dataset.side !== from;
          return void this.combineOnto(sel.eq, sel.fid, fw.dataset.fid!, past);
        }
        if (across) return this.moveAcross({ k: 'moveFactor', row: sel.eq, fid: sel.fid }, sel.fid);
      }
      if (sel.kind === 'term' && across) return this.moveAcross({ k: 'moveTerm', row: sel.eq, tid: sel.tid }, sel.tid);
      if (sel.kind === 'exp' && across && !handle) return void this.act({ k: 'root', row: sel.eq, side: sel.side });
      if (sel.kind === 'neg' && across && !neg) return void this.act({ k: 'negate', row: sel.eq });
    }
    if (grip) {
      this.sel = sel?.kind === 'eq' && sel.eq === grip.dataset.eq ? null : { kind: 'eq', eq: grip.dataset.eq! };
      this.markTargets();
      if (this.sel) this.say(X.LIVE.pickRow);
      return;
    }
    if (handle || neg) {
      const el = (handle ?? neg)!;
      const kind = handle ? 'exp' : 'neg';
      const same = sel?.kind === kind && sel.eq === el.dataset.eq;
      this.sel = same ? null : { kind, eq: el.dataset.eq!, side: el.dataset.side as Side };
      this.markTargets();
      if (this.sel) this.say(X.LIVE.pickHandle);
      return;
    }
    if (sign) return void this.act({ k: 'swap', row: sign.dataset.eq! });
    if ((fw || term) && eqId) {
      const eq = this.eqById(eqId)!;
      const loc = locate(eq, fw ? fw.dataset.fid! : term!.dataset.tid!);
      if (loc && eq[loc.side].length > 1) this.sel = { kind: 'term', eq: eqId, tid: loc.term.id };
      else if (fw) this.sel = { kind: 'factor', eq: eqId, fid: fw.dataset.fid! };
      else this.sel = null;
      this.markTargets();
      if (this.sel) this.say(X.LIVE.pickFactor);
      return;
    }
    if (this.sel) {
      this.sel = null;
      this.markTargets();
    }
  }

  private onKey(e: KeyboardEvent) {
    const t = e.target as HTMLElement;
    // Enter of spatie op een blok, greep, kant of gat: tikken.
    const pseudo = t.closest?.<HTMLElement>('[role="button"]:not(button)');
    if ((e.key === 'Enter' || e.key === ' ') && pseudo && (this.root.contains(pseudo) || this.list.contains(pseudo))) {
      e.preventDefault();
      if (!e.repeat) pseudo.click();
      return;
    }
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
      e.preventDefault();
      this.undo();
    } else if (e.key === 'Escape') {
      this.sel = null;
      this.markTargets();
    } else if (e.key === 'Enter' && !e.repeat && !this.sel && !t.closest?.('button, [role="button"], a, input, textarea, select')) {
      this.compute();
    } else if ((e.key === 'Delete' || e.key === 'Backspace') && this.sel?.kind === 'eq') {
      e.preventDefault();
      this.act({ k: 'remove', row: this.sel.eq });
    }
  }

  // ---------- Slepen ----------

  /** Waar het =-teken van een regel staat: alles voorbij die lijn is "de andere kant". */
  private signX(row: HTMLElement) {
    const r = row.querySelector('.eqsign')!.getBoundingClientRect();
    return r.left + r.width / 2;
  }

  /** De helft van het blad aan de overkant tekenen, zodat je ziet dat je er overal mag loslaten. */
  private showZone(row: HTMLElement | null, from: Side | null, hot: boolean) {
    if (!row || !from) {
      this.zone.className = 'side-zone';
      return;
    }
    const sr = this.root.getBoundingClientRect();
    const cx = Math.max(0, Math.min(sr.width, this.signX(row) - sr.left));
    this.zone.style.left = from === 'l' ? `${cx}px` : '0';
    this.zone.style.width = from === 'l' ? `${sr.width - cx}px` : `${cx}px`;
    this.zone.className = `side-zone on from-${from}${hot ? ' hot' : ''}`;
  }

  /** Het label op het spookbeeld: wat er aan de overkant gebeurt. */
  private setDropHint(label?: string) {
    const b = document.body;
    if (label) {
      b.dataset.drop = label;
      b.style.setProperty('--drop-label', JSON.stringify(label));
    } else {
      delete b.dataset.drop;
      b.style.removeProperty('--drop-label');
    }
  }

  private dropLabel(spec: DragSpec, eq: Eq): string | undefined {
    switch (spec.kind) {
      case 'factor': {
        const f = locate(eq, spec.id)?.factor;
        return f && f.exp > 0 ? X.DROP.den : X.DROP.num;
      }
      case 'term':
        return locate(eq, spec.id)?.term.sign === -1 ? X.DROP.termMinus : X.DROP.termPlus;
      case 'exp':
        return X.DROP.power(eq[spec.side!][0].facs[0].exp);
      case 'neg':
        return X.DROP.neg;
      default:
        return undefined;
    }
  }

  private resolve(t: HTMLElement): DragSpec | null {
    if (this.busy || this.dead) return null;
    const card = t.closest<HTMLElement>('.card');
    if (card && this.list.contains(card)) return { kind: 'formula', id: card.dataset.formula!, el: card };
    if (!this.scroll.contains(t)) return null;
    const grip = t.closest<HTMLElement>('.grip');
    if (grip) {
      const id = grip.dataset.eq!;
      return { kind: 'eq', id, eq: id, el: grip, look: grip.closest('.eq-row')!.querySelector<HTMLElement>('.eq')! };
    }
    const hd = t.closest<HTMLElement>('.exp-handle, .neg-handle');
    if (hd) {
      const id = hd.dataset.eq!;
      const kind = hd.classList.contains('exp-handle') ? 'exp' : 'neg';
      return { kind, id, eq: id, side: hd.dataset.side as Side, el: hd };
    }
    const fw = t.closest<HTMLElement>('.fw:not([data-nested])');
    const termEl = t.closest<HTMLElement>('.term:not([data-nested])');
    const eqId = this.rowOf(fw ?? termEl ?? t);
    const eq = this.eqById(eqId);
    if (!eq || !(fw || termEl)) return null;
    const loc = locate(eq, fw ? fw.dataset.fid! : termEl!.dataset.tid!);
    if (!loc) return null;
    if (eq[loc.side].length > 1) {
      // In een som grijp je altijd de hele term.
      const el = this.scroll.querySelector<HTMLElement>(`.term[data-tid="${loc.term.id}"]`)!;
      return { kind: 'term', id: loc.term.id, eq: eqId, side: loc.side, el };
    }
    if (!fw) return null;
    return { kind: 'factor', id: fw.dataset.fid!, eq: eqId, side: loc.side, el: fw };
  }

  private locate(x: number, y: number, spec: DragSpec, touch: boolean): Target | null {
    const radius = touch ? 60 : 38;
    const sr = this.root.getBoundingClientRect();
    const view = this.scroll.getBoundingClientRect();
    const inSheet = x >= sr.left && x <= sr.right && y >= sr.top && y <= sr.bottom;
    if (spec.kind === 'formula' || spec.kind === 'eq') {
      if (spec.kind === 'formula' && !this.state.rows.length) return inSheet ? { kind: 'sheet', el: this.root } : null;
      const ok = nearestIn(view, this.scroll.querySelectorAll<HTMLElement>('.tile.hole.valid'), x, y);
      const bad = nearestIn(view, this.scroll.querySelectorAll<HTMLElement>('.tile.hole.invalid'), x, y);
      this.invalidNear = bad.d < radius * 0.6 && bad.d < ok.d ? bad.el : null;
      if (ok.el && ok.d < radius) return { kind: 'hole', el: ok.el, sym: ok.el.dataset.sym };
      // Recht boven een gat dat niet past: terugkaatsen met uitleg, geen nieuwe regel.
      if (this.invalidNear) return null;
      if (spec.kind === 'formula') return inSheet ? { kind: 'sheet', el: this.newEq } : null;
      return inSheet ? null : { kind: 'out', el: this.list };
    }
    const row = this.rowEl(spec.eq!);
    const eq = this.eqById(spec.eq!);
    if (!row || !eq) return null;
    const from = spec.side!;
    const sx = this.signX(row);
    // Overal voorbij het =-teken telt, ook onder of boven de formule.
    const past = from === 'l' ? x > sx : x < sx;
    let target: Target | null = null;
    if (inSheet) {
      if (spec.kind === 'factor' && !this.tipMoves(spec.id)) {
        const m = nearestIn(view, row.querySelectorAll<HTMLElement>('.fw.match'), x, y);
        if (m.el && m.d < radius * 0.7) target = { kind: 'factor', el: m.el, fid: m.el.dataset.fid, past };
      }
      if (!target && past) target = { kind: 'side', el: row.querySelector<HTMLElement>(`.side[data-side="${other(from)}"]`)!, past };
    }
    this.showZone(row, from, target?.kind === 'side');
    this.setDropHint(target?.kind === 'side' ? this.dropLabel(spec, eq) : undefined);
    return target;
  }

  private drop(spec: DragSpec, target: Target | null, ghost: Ghost, origin: DOMRect) {
    const near = this.invalidNear;
    switch (spec.kind) {
      case 'formula':
        if (target?.kind === 'hole')
          return void this.plugInto({ k: 'plugCard', formula: spec.id, row: this.rowOf(target.el), hole: target.sym! }, target.el, ghost, origin, 130);
        if (target?.kind === 'sheet') {
          const r = ghost.el.getBoundingClientRect();
          ghost.remove();
          return void this.act({ k: 'place', formula: spec.id }, (anim) => ({ pop: { ids: [`row-${anim.newRow}`], from: r } }));
        }
        // Boven een gat dat niet past: de weigering zegt waarom.
        if (near) this.attempt({ k: 'plugCard', formula: spec.id, row: this.rowOf(near), hole: near.dataset.sym! });
        return void ghost.flyBack(origin);
      case 'eq':
        if (target?.kind === 'hole')
          return void this.plugInto({ k: 'plugRow', from: spec.id, row: this.rowOf(target.el), hole: target.sym! }, target.el, ghost, origin, 150);
        if (target?.kind === 'out') {
          void ghost
            .flyTo(this.list.getBoundingClientRect(), { ms: 260, fade: 0, easing: 'cubic-bezier(.3,.7,.4,1)' })
            .then(() => ghost.remove());
          return void this.act({ k: 'remove', row: spec.id });
        }
        if (near) this.attempt({ k: 'plugRow', from: spec.id, row: this.rowOf(near), hole: near.dataset.sym! });
        return void this.bounce(ghost, origin);
      case 'factor':
        if (target?.kind === 'factor') return void this.combineOnto(spec.eq!, spec.id, target.fid!, !!target.past, ghost, origin);
        if (target?.kind === 'side') return this.moveAcross({ k: 'moveFactor', row: spec.eq!, fid: spec.id }, spec.id, ghost, origin);
        return void this.bounce(ghost, origin);
      case 'term':
        if (target?.kind === 'side') return this.moveAcross({ k: 'moveTerm', row: spec.eq!, tid: spec.id }, spec.id, ghost, origin);
        return void this.bounce(ghost, origin);
      case 'exp':
      case 'neg':
        if (target?.kind === 'side') {
          ghost.remove();
          return void this.act(spec.kind === 'exp' ? { k: 'root', row: spec.eq!, side: spec.side! } : { k: 'negate', row: spec.eq! });
        }
        return void this.bounce(ghost, origin);
    }
  }

  private dragHooks(): Hooks {
    return {
      resolve: (ev) => this.resolve(ev.target as HTMLElement),
      begin: (spec) => {
        this.sel = null;
        this.dragging = spec;
        this.markTargets();
        if (spec.kind === 'factor' || spec.kind === 'term') spec.el.classList.add('lifted');
      },
      locate: (x, y, spec, touch) => this.locate(x, y, spec, touch),
      drop: (spec, target, ghost, origin) => this.drop(spec, target, ghost, origin),
      end: () => {
        this.dragging = null;
        this.invalidNear = null;
        this.showZone(null, null, false);
        this.setDropHint();
        if (!this.busy) this.clearLifted();
        this.markTargets();
      },
      panArea: () => this.scroll,
    };
  }
}
