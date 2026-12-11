// De koppeling met Schoolwijs (https://www.schoolwijs.be/llms.txt).
// Zonder SDK werkt alles gewoon, met de standaardwaarden en opslag in het geheugen.
// Een fout van de SDK mag de oefening nooit stoppen: elke belofte gaat door `send`.

import { CATEGORIES, type CategoryId } from './content/formulas';
import type { AnswerInput, MilestoneId } from './game/session';

export interface Saved { guideDone: boolean; again: string[] }

/** Verkennen (llms.txt 3.7): een leerkracht die de app probeert, springt meteen naar een deel ervan. */
export type ExploreValue = string | number;
export interface ExploreOption { value: ExploreValue; label: string }
/** `value`: wat de app nu toont; zonder `value` toont ze niets uit deze dimensie (het keuzescherm). */
export interface ExploreDimension { id: string; label: string; options: ExploreOption[]; value?: ExploreValue }
export interface ExploreOffer { dimensions: ExploreDimension[]; again?: string }
/** Wat de leerkracht koos: een waarde per dimensie, en `again` voor een nieuw vraagstuk met dezelfde waarden. */
export interface ExploreChoice { values: Record<string, ExploreValue>; again: boolean }

export interface Sw {
  mode: 'learner' | 'classroom' | 'preview' | 'assign' | 'guest' | 'standalone';
  /** Bij een opdracht kiest de leerkracht de onderwerpen; anders kiest de leerling. */
  assigned: boolean;
  /** De onderwerpen uit de instellingen (standaard alle), in vaste volgorde. */
  categories: CategoryId[];
  count: number;
  params: { t?: string; seed?: number; gids?: boolean }; // enkel ingevuld in standalone en preview
  /** De versie van de app; null zonder Schoolwijs. */
  version: string | null;
  ready(): void;
  progress(done: number, total: number): void;
  answer(a: AnswerInput): void;
  milestone(id: MilestoneId): void;
  complete(score: number, max: number): Promise<void>; // wacht eerst op alle lopende sends
  load(): Promise<Saved>;
  save(s: Saved): void;
  /** Verkennen: wat er te kiezen valt en wat de app nu toont. Elk aanbod vervangt het vorige. */
  offer(o: ExploreOffer): void;
  /** Verkennen: de leerkracht koos. De speler toont Verkennen enkel in preview; elders komt er geen keuze. */
  onExplore(go: (c: ExploreChoice) => void): void;
}

const KEY = 'formulejacht.v1';
const ALL: CategoryId[] = CATEGORIES.map((c) => c.id);
const DEFAULT_SAVED = (): Saved => ({ guideDone: false, again: [] });

interface Session {
  context: { mode: Sw['mode']; settings: Record<string, unknown>; assignment?: unknown; app?: { version?: unknown } };
  ready(): void;
  progress(done: number, total: number): void;
  evidence: {
    answer(a: AnswerInput): Promise<unknown>;
    milestone(id: string): Promise<unknown>;
    complete(r: { score: number; max: number }): Promise<unknown>;
  };
  storage: { get(key: string): Promise<unknown>; set(key: string, value: unknown): Promise<void> };
  on(event: 'explore', handler: (e: unknown) => void): () => void;
  explore: { offer(o: ExploreOffer): void };
}

/** Enkel gekende onderwerpen, in vaste volgorde; alle als er geen geldig bij is. */
function categoriesFrom(x: unknown): CategoryId[] {
  const list = Array.isArray(x) ? ALL.filter((c) => x.includes(c)) : [];
  return list.length ? list : ALL;
}

function countFrom(x: unknown): number {
  if (typeof x !== 'number' || !Number.isFinite(x)) return 6;
  return Math.min(12, Math.max(4, Math.round(x)));
}

function savedFrom(x: unknown): Saved {
  if (!x || typeof x !== 'object' || Array.isArray(x)) return DEFAULT_SAVED();
  const o = x as Record<string, unknown>;
  return {
    guideDone: o.guideDone === true,
    again: Array.isArray(o.again) ? o.again.filter((s): s is string => typeof s === 'string') : [],
  };
}

/** Een keuze uit Verkennen, met enkel waarden die een tekst of een getal zijn; null als het geen keuze is. */
function choiceFrom(x: unknown): ExploreChoice | null {
  if (!x || typeof x !== 'object') return null;
  const o = x as { values?: unknown; again?: unknown };
  const values: Record<string, ExploreValue> = {};
  if (o.values && typeof o.values === 'object' && !Array.isArray(o.values))
    for (const [k, v] of Object.entries(o.values)) if (typeof v === 'string' || (typeof v === 'number' && Number.isFinite(v))) values[k] = v;
  return { values, again: o.again === true };
}

function paramsFrom(search: string): Sw['params'] {
  const q = new URLSearchParams(search);
  const p: Sw['params'] = {};
  const t = q.get('t');
  if (t) p.t = t;
  const seed = q.get('seed');
  if (seed !== null && /^\d+$/.test(seed)) p.seed = Number(seed);
  if (q.get('gids') === '0') p.gids = false;
  return p;
}

const warn = (e: unknown) => console.warn(e instanceof Error ? e.message : e);

function standalone(search: string): Sw {
  let mem: Saved = DEFAULT_SAVED();
  return {
    mode: 'standalone',
    assigned: false,
    categories: ALL,
    count: 6,
    params: paramsFrom(search),
    version: null,
    ready() {},
    progress() {},
    answer() {},
    milestone() {},
    async complete() {},
    async load() {
      return savedFrom(structuredClone(mem));
    },
    save(s) {
      mem = structuredClone(s);
    },
    offer() {},
    onExplore() {},
  };
}

export async function connect(win?: Window & { Schoolwijs?: unknown }): Promise<Sw> {
  const w = win ?? (typeof window !== 'undefined' ? (window as Window & { Schoolwijs?: unknown }) : undefined);
  const search = w?.location?.search ?? '';
  const sdk = w?.Schoolwijs as { connect?: () => Promise<Session> } | undefined;
  if (!sdk || typeof sdk.connect !== 'function') return standalone(search);

  let s: Session;
  try {
    s = await sdk.connect();
  } catch (e) {
    warn(e);
    return standalone(search);
  }

  const sent: Promise<unknown>[] = [];
  const send = (call: () => Promise<unknown> | undefined) => {
    try {
      const p = call();
      if (p && typeof p.then === 'function') sent.push(p.catch(warn));
    } catch (e) {
      warn(e);
    }
  };
  const fire = (call: () => void) => {
    try {
      call();
    } catch (e) {
      warn(e);
    }
  };

  const mode = s.context?.mode ?? 'learner';
  const settings = s.context?.settings ?? {};
  return {
    mode,
    assigned: s.context?.assignment != null,
    categories: categoriesFrom(settings.themes),
    count: countFrom(settings.count),
    params: mode === 'standalone' || mode === 'preview' ? paramsFrom(search) : {},
    version: mode !== 'standalone' && typeof s.context?.app?.version === 'string' ? s.context.app.version : null,
    ready: () => fire(() => s.ready()),
    progress: (done, total) => fire(() => s.progress(done, total)),
    answer: (a) => send(() => s.evidence.answer(a)),
    milestone: (id) => send(() => s.evidence.milestone(id)),
    async complete(score, max) {
      await Promise.all(sent);
      send(() => s.evidence.complete({ score, max }));
      await Promise.all(sent);
    },
    async load() {
      try {
        return savedFrom(await s.storage.get(KEY));
      } catch (e) {
        warn(e);
        return DEFAULT_SAVED();
      }
    },
    save: (saved) => send(() => s.storage.set(KEY, saved)),
    offer: (o) => fire(() => s.explore.offer(o)),
    onExplore: (go) =>
      fire(() =>
        s.on('explore', (e) => {
          const c = choiceFrom(e);
          if (c) go(c);
        }),
      ),
  };
}
