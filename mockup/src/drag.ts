// Slepen met pointer events: drempel, spookbeeld, magneet, automatisch pannen, terugvliegen.
// De browser beslist zelf over scrollen via touch-action (pan-y in de lijst, pan-x in de lade
// en op het blad); wat hij niet scrollt, komt hier binnen en wordt slepen.

export interface DragSpec {
  /** formula: kaartje uit de lijst · eq: een hele regel · factor: één blokje · exp: de macht van een kant */
  kind: 'formula' | 'eq' | 'factor' | 'exp';
  id: string;
  /** De regel waar het blokje of de macht bij hoort. */
  eq?: string;
  side?: 'l' | 'r';
  /** Het element dat de leerling vastpakt. */
  el: HTMLElement;
  /** Wat het spookbeeld toont (standaard el). */
  look?: HTMLElement;
}

export interface Target {
  /** hole: een gat · sheet: een nieuwe regel · out: van het blad af · side: de overkant · factor: een gelijk blokje */
  kind: 'hole' | 'sheet' | 'out' | 'side' | 'factor';
  el: HTMLElement;
  sym?: string;
  fid?: string;
}

export interface Hooks {
  resolve(ev: PointerEvent): DragSpec | null;
  begin(spec: DragSpec): void;
  locate(x: number, y: number, spec: DragSpec, touch: boolean): Target | null;
  drop(spec: DragSpec, target: Target | null, ghost: Ghost, origin: DOMRect): void;
  end(spec: DragSpec): void;
  panArea(): HTMLElement | null;
}

export const motionOK = () =>
  !document.documentElement.hasAttribute('data-sw-reduced-motion') &&
  !matchMedia('(prefers-reduced-motion: reduce)').matches;

const SPRING = 'cubic-bezier(.34,1.56,.64,1)';

export class Ghost {
  readonly el: HTMLElement;
  private w: number;
  private h: number;
  x: number;
  y: number;

  constructor(from: HTMLElement) {
    const r = from.getBoundingClientRect();
    const el = from.cloneNode(true) as HTMLElement;
    const cs = getComputedStyle(from);
    el.style.fontSize = cs.fontSize;
    el.style.fontFamily = cs.fontFamily;
    el.removeAttribute('id');
    el.querySelectorAll('[tabindex]').forEach((n) => n.removeAttribute('tabindex'));
    el.classList.add('ghost');
    el.classList.remove('picked', 'lifted', 'selected', 'hot', 'match', 'valid');
    el.style.width = `${r.width}px`;
    el.style.height = `${r.height}px`;
    document.getElementById('drag-layer')!.append(el);
    this.el = el;
    this.w = r.width;
    this.h = r.height;
    this.x = r.left;
    this.y = r.top;
    this.place(r.left, r.top, 0, 1);
  }

  place(x: number, y: number, rot: number, scale: number) {
    this.x = x;
    this.y = y;
    this.el.style.transform = `translate3d(${x}px, ${y}px, 0) rotate(${rot}deg) scale(${scale})`;
  }

  /** Vlieg naar een rechthoek; standaard krimp je tot die grootte (de "ploep"). */
  flyTo(rect: DOMRect, opts: { ms?: number; easing?: string; fade?: number; fit?: boolean } = {}): Promise<void> {
    const ms = motionOK() ? (opts.ms ?? 160) : 0;
    const fit = opts.fit ?? true;
    const s = fit ? Math.min(1, Math.max(0.25, rect.height / this.h, rect.width / this.w)) : 1;
    const x = rect.left + rect.width / 2 - this.w / 2;
    const y = rect.top + rect.height / 2 - this.h / 2;
    this.el.style.transition = `transform ${ms}ms ${opts.easing ?? 'cubic-bezier(.4,0,.7,1)'}, opacity ${ms}ms ease`;
    this.place(x, y, 0, s);
    if (opts.fade !== undefined) this.el.style.opacity = String(opts.fade);
    return new Promise((done) => setTimeout(done, ms));
  }

  async flyBack(to: DOMRect) {
    await this.flyTo(to, { ms: 320, easing: SPRING, fit: false });
    this.remove();
  }

  remove() {
    this.el.remove();
  }
}

let active = false;
let suppressClick = false;

export function enableDrag(root: HTMLElement, hooks: Hooks) {
  // Tijdens het slepen mag de pagina niet scrollen of inzoomen.
  window.addEventListener('touchmove', (e) => active && e.preventDefault(), { passive: false });
  // Na een sleep geen klik laten doorgaan op de bron.
  window.addEventListener(
    'click',
    (e) => {
      if (suppressClick) {
        e.stopPropagation();
        e.preventDefault();
      }
    },
    true,
  );

  root.addEventListener('pointerdown', (down) => {
    if (active) return;
    if (down.pointerType === 'mouse' && down.button !== 0) return;
    const spec = hooks.resolve(down);
    if (!spec) return;
    const touch = down.pointerType !== 'mouse';
    const threshold = touch ? 8 : 4;
    const id = down.pointerId;
    let session: Session | null = null;

    const move = (e: PointerEvent) => {
      if (e.pointerId !== id) return;
      if (!session) {
        if (Math.hypot(e.clientX - down.clientX, e.clientY - down.clientY) < threshold) return;
        session = new Session(spec, down, hooks, touch);
      }
      session.move(e);
    };
    const finish = (e: PointerEvent, cancelled: boolean) => {
      if (e.pointerId !== id) return;
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', cancel);
      if (!session) return;
      suppressClick = true;
      setTimeout(() => (suppressClick = false), 0);
      if (cancelled) session.cancel();
      else session.release(e);
    };
    const up = (e: PointerEvent) => finish(e, false);
    const cancel = (e: PointerEvent) => finish(e, true);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', cancel);
  });
}

class Session {
  private ghost: Ghost;
  private origin: DOMRect;
  private off: { x: number; y: number };
  private px: number;
  private py: number;
  private lastX: number;
  private tilt = 0;
  private target: Target | null = null;
  private raf = 0;

  constructor(
    private spec: DragSpec,
    down: PointerEvent,
    private hooks: Hooks,
    private touch: boolean,
  ) {
    active = true;
    const look = spec.look ?? spec.el;
    this.origin = look.getBoundingClientRect();
    this.ghost = new Ghost(look);
    this.off = { x: down.clientX - this.origin.left, y: down.clientY - this.origin.top };
    this.px = this.lastX = down.clientX;
    this.py = down.clientY;
    try {
      spec.el.setPointerCapture(down.pointerId);
    } catch {
      /* element kan intussen weg zijn */
    }
    document.body.classList.add('is-dragging', `drag-${spec.kind}`);
    hooks.begin(spec);
    this.frame();
  }

  move(e: PointerEvent) {
    this.px = e.clientX;
    this.py = e.clientY;
  }

  private frame = () => {
    const t = this.hooks.locate(this.px, this.py, this.spec, this.touch);
    if (t?.el !== this.target?.el) {
      this.target?.el.classList.remove('hot');
      t?.el.classList.add('hot');
      document.body.classList.toggle('drag-out', t?.kind === 'out');
    }
    this.target = t;

    let x = this.px - this.off.x;
    let y = this.py - this.off.y;
    let scale = 1.05;
    if (t?.kind === 'hole' || t?.kind === 'factor') {
      // Magneet: het spookbeeld wordt een beetje naar het doel gezogen.
      const r = t.el.getBoundingClientRect();
      x += (r.left + r.width / 2 - this.px) * 0.22;
      y += (r.top + r.height / 2 - this.py) * 0.22;
      scale = 0.95;
    } else if (t?.kind === 'out') {
      scale = 0.9;
    }
    const vx = this.px - this.lastX;
    this.lastX = this.px;
    this.tilt = this.tilt * 0.82 + vx * 0.18;
    const rot = motionOK() ? Math.max(-7, Math.min(7, this.tilt * 0.9)) : 0;
    this.ghost.place(x, y, rot, scale);

    this.autopan();
    this.raf = requestAnimationFrame(this.frame);
  };

  private autopan() {
    const area = this.hooks.panArea();
    if (!area) return;
    const r = area.getBoundingClientRect();
    const edge = 56;
    const speed = (d: number) => Math.ceil((1 - Math.max(0, d) / edge) * 14);
    if (area.scrollWidth > area.clientWidth && this.py > r.top - 40 && this.py < r.bottom + 40) {
      if (this.px < r.left + edge) area.scrollLeft -= speed(this.px - r.left);
      else if (this.px > r.right - edge) area.scrollLeft += speed(r.right - this.px);
    }
    if (area.scrollHeight > area.clientHeight && this.px > r.left && this.px < r.right) {
      if (this.py < r.top + edge && this.py > r.top - 40) area.scrollTop -= speed(this.py - r.top);
      else if (this.py > r.bottom - edge && this.py < r.bottom + 40) area.scrollTop += speed(r.bottom - this.py);
    }
  }

  private stop() {
    cancelAnimationFrame(this.raf);
    this.target?.el.classList.remove('hot');
    document.body.classList.remove(...Array.from(document.body.classList).filter((c) => c.startsWith('drag-')), 'is-dragging');
    active = false;
  }

  release(e: PointerEvent) {
    this.stop();
    const t = this.hooks.locate(e.clientX, e.clientY, this.spec, this.touch);
    this.hooks.drop(this.spec, t, this.ghost, this.origin);
    this.hooks.end(this.spec);
  }

  cancel() {
    this.stop();
    void this.ghost.flyBack(this.origin);
    this.hooks.end(this.spec);
  }
}
