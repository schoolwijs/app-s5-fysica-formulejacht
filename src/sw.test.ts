import { afterEach, describe, expect, it, vi } from 'vitest';
import { CATEGORIES } from './content/formulas';
import { connect } from './sw';

type Call = [string, ...unknown[]];

/** Een nep-SDK die elke oproep bijhoudt. */
function fakeWin(opts: {
  mode?: string;
  settings?: Record<string, unknown>;
  search?: string;
  stored?: unknown;
  fail?: { get?: boolean; answer?: boolean; set?: boolean; explore?: boolean };
  slowAnswer?: boolean;
  assignment?: unknown;
  app?: unknown;
}) {
  const calls: Call[] = [];
  const pending: (() => void)[] = [];
  const handlers: ((e: unknown) => void)[] = [];
  const session = {
    context: { mode: opts.mode ?? 'learner', settings: opts.settings ?? {}, assignment: opts.assignment ?? null, app: opts.app },
    ready: () => calls.push(['ready']),
    progress: (d: number, t: number) => calls.push(['progress', d, t]),
    evidence: {
      answer: (a: unknown) => {
        calls.push(['answer', a]);
        if (opts.fail?.answer) return Promise.reject(new Error('answer kapot'));
        if (opts.slowAnswer) return new Promise<void>((res) => pending.push(() => { calls.push(['answer-done']); res(); }));
        return Promise.resolve({ reward: { xp: 0, total: 0, capped: false } });
      },
      milestone: (id: string) => { calls.push(['milestone', id]); return Promise.resolve({}); },
      complete: (r: unknown) => { calls.push(['complete', r]); return Promise.resolve({}); },
    },
    storage: {
      get: (k: string) => { calls.push(['get', k]); return opts.fail?.get ? Promise.reject(new Error('get kapot')) : Promise.resolve(opts.stored ?? null); },
      set: (k: string, v: unknown) => { calls.push(['set', k, v]); return opts.fail?.set ? Promise.reject(new Error('set kapot')) : Promise.resolve(); },
    },
    on: (event: string, h: (e: unknown) => void) => {
      calls.push(['on', event]);
      if (opts.fail?.explore) throw new Error('on kapot');
      handlers.push(h);
      return () => {};
    },
    explore: {
      offer: (o: unknown) => {
        calls.push(['offer', o]);
        if (opts.fail?.explore) throw new Error('offer kapot');
      },
    },
  };
  /** De speler stuurt een keuze uit Verkennen. */
  const emit = (e: unknown) => handlers.forEach((h) => h(e));
  const win = {
    Schoolwijs: { version: '1', connect: () => Promise.resolve(session) },
    location: { search: opts.search ?? '' },
  } as unknown as Window & { Schoolwijs?: unknown };
  return { win, calls, pending, emit };
}

afterEach(() => vi.restoreAllMocks());

describe('SDK-koppeling', () => {
  it('zonder Schoolwijs: standalone, standaardwaarden, opslag in het geheugen', async () => {
    const sw = await connect({ location: { search: '' } } as unknown as Window);
    expect(sw.mode).toBe('standalone');
    expect(sw.categories).toEqual(CATEGORIES.map((c) => c.id));
    expect(sw.assigned).toBe(false);
    expect(sw.count).toBe(6);
    expect(await sw.load()).toEqual({ guideDone: false, again: [] });
    sw.save({ guideDone: true, again: ['slee'] });
    expect(await sw.load()).toEqual({ guideDone: true, again: ['slee'] });
    // De rest mag niets doen en niets breken.
    sw.ready();
    sw.progress(1, 6);
    sw.answer({ item: 'x', skills: [], correct: true, hints: 0, response: '', expected: '', ms: 0 });
    sw.milestone('eerste-oplossing');
    await sw.complete(1, 6);
    sw.offer({ dimensions: [{ id: 'toon', label: 'Toon', options: [{ value: 'tip', label: 'Tip' }] }] });
    sw.onExplore(() => {
      throw new Error('zonder Schoolwijs komt er geen keuze');
    });
  });

  it('geeft de versie van de app enkel binnen Schoolwijs door', async () => {
    expect((await connect({ location: { search: '' } } as unknown as Window)).version).toBeNull();
    expect((await connect(fakeWin({ app: { id: 'formulejacht-fysica', version: 'v12', title: 'Formulejacht: fysica' } }).win)).version).toBe('v12');
    expect((await connect(fakeWin({}).win)).version).toBeNull();
  });

  it('met Schoolwijs: instellingen gefilterd en geknipt; answer en milestone gaan door; complete wacht op lopende sends', async () => {
    const f = fakeWin({ settings: { themes: ['golven', 'onzin', 'coulomb'], count: 20 }, slowAnswer: true, stored: { guideDone: true, again: ['kar', 3] } });
    const sw = await connect(f.win);
    expect(sw.mode).toBe('learner');
    expect(sw.assigned).toBe(false);
    // In vaste volgorde, wat de leerkracht ook eerst aanvinkte.
    expect(sw.categories).toEqual(['coulomb', 'golven']);
    expect(sw.count).toBe(12);
    expect(await sw.load()).toEqual({ guideDone: true, again: ['kar'] });
    expect(f.calls).toContainEqual(['get', 'formulejacht.v1']);
    sw.save({ guideDone: true, again: [] });
    expect(f.calls).toContainEqual(['set', 'formulejacht.v1', { guideDone: true, again: [] }]);
    sw.answer({ item: 'kar', skills: ['krachten'], correct: true, hints: 0, response: 'a = 2,00 m/s²', expected: '2,00 m/s²', ms: 10 });
    sw.milestone('eerste-oplossing');
    sw.progress(1, 4);
    sw.ready();
    const done = sw.complete(1, 4);
    await Promise.resolve();
    expect(f.calls.some((c) => c[0] === 'complete')).toBe(false);
    f.pending.forEach((p) => p());
    await done;
    const names = f.calls.map((c) => c[0]);
    expect(names.indexOf('answer-done')).toBeLessThan(names.indexOf('complete'));
    expect(f.calls).toContainEqual(['complete', { score: 1, max: 4 }]);
    expect(f.calls).toContainEqual(['milestone', 'eerste-oplossing']);
    expect(f.calls).toContainEqual(['progress', 1, 4]);

    expect((await connect(fakeWin({ settings: { themes: [], count: 2.4 } }).win)).count).toBe(4);
    expect((await connect(fakeWin({ settings: { themes: [] } }).win)).categories.length).toBe(CATEGORIES.length);
    expect((await connect(fakeWin({ settings: { themes: ['beweging'] } }).win)).categories.length).toBe(CATEGORIES.length);
    expect((await connect(fakeWin({ assignment: { id: 'a1' } }).win)).assigned).toBe(true);
    // Een oude bewaarde keuze van het keuzescherm valt weg: de leerling kiest elke keer opnieuw.
    expect(await (await connect(fakeWin({ stored: { guideDone: true, again: [], categories: ['golven'] } }).win)).load()).toEqual({
      guideDone: true, again: [],
    });
    expect((await connect(fakeWin({ settings: { count: 'veel' } }).win)).count).toBe(6);
    expect(await (await connect(fakeWin({ stored: 'onzin' }).win)).load()).toEqual({ guideDone: false, again: [] });
  });

  it('sw vangt fouten op', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const f = fakeWin({ fail: { get: true, answer: true, set: true } });
    const sw = await connect(f.win);
    expect(await sw.load()).toEqual({ guideDone: false, again: [] });
    sw.answer({ item: 'kar', skills: ['krachten'], correct: true, hints: 0, response: '', expected: '', ms: 0 });
    sw.save({ guideDone: true, again: [] });
    await sw.complete(0, 4);
    expect(f.calls).toContainEqual(['complete', { score: 0, max: 4 }]);
    expect(warn).toHaveBeenCalled();
    // Ook een connect die faalt, stopt de app niet.
    const broken = { Schoolwijs: { connect: () => Promise.reject(new Error('geen speler')) }, location: { search: '' } } as unknown as Window;
    expect((await connect(broken)).mode).toBe('standalone');
  });

  it('Verkennen: het aanbod gaat door, een keuze komt terug met enkel teksten en getallen', async () => {
    const f = fakeWin({ mode: 'preview' });
    const sw = await connect(f.win);
    const offer = { dimensions: [{ id: 'niveau', label: 'Niveau', options: [{ value: 1, label: '1' }], value: 1 }], again: 'Ander vraagstuk' };
    sw.offer(offer);
    expect(f.calls).toContainEqual(['offer', offer]);
    const got: unknown[] = [];
    sw.onExplore((c) => got.push(c));
    expect(f.calls).toContainEqual(['on', 'explore']);
    f.emit({ values: { skill: 'golven', niveau: 2, toon: 'tip' }, again: false });
    f.emit({ values: { skill: 'golven', niveau: Number.NaN, raar: { a: 1 }, lijst: [1] }, again: true });
    f.emit({ values: null, again: 'ja' });
    f.emit(null);
    f.emit('onzin');
    expect(got).toEqual([
      { values: { skill: 'golven', niveau: 2, toon: 'tip' }, again: false },
      { values: { skill: 'golven' }, again: true },
      { values: {}, again: false },
    ]);
  });

  it('Verkennen: een SDK zonder of met een kapotte explore stopt de app niet', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const f = fakeWin({ mode: 'preview', fail: { explore: true } });
    const sw = await connect(f.win);
    expect(() => sw.offer({ dimensions: [] })).not.toThrow();
    expect(() => sw.onExplore(() => {})).not.toThrow();
    expect(warn).toHaveBeenCalledTimes(2);
    // Een oudere SDK zonder `on` en `explore`.
    const old = fakeWin({});
    const s = (await (old.win as unknown as { Schoolwijs: { connect: () => Promise<Record<string, unknown>> } }).Schoolwijs.connect());
    delete s.on;
    delete s.explore;
    const sw2 = await connect(old.win);
    expect(() => sw2.offer({ dimensions: [] })).not.toThrow();
    expect(() => sw2.onExplore(() => {})).not.toThrow();
  });

  it('testparameters enkel in standalone en preview', async () => {
    const search = '?t=boot&seed=3&gids=0';
    expect((await connect(fakeWin({ mode: 'learner', search }).win)).params).toEqual({});
    expect((await connect(fakeWin({ mode: 'preview', search }).win)).params).toEqual({ t: 'boot', seed: 3, gids: false });
    expect((await connect({ location: { search } } as unknown as Window)).params).toEqual({ t: 'boot', seed: 3, gids: false });
    expect((await connect({ location: { search: '?seed=x' } } as unknown as Window)).params).toEqual({});
  });
});
