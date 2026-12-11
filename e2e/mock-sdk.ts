import type { Page } from '@playwright/test';

export interface MockOpts {
  mode: string;
  settings?: Record<string, unknown>;
  saved?: unknown;
  /** storage.get en evidence.answer weigeren, explore.offer gooit een fout. */
  fail?: boolean;
  /** Een opdracht van de leerkracht (anders null: vrij oefenen). */
  assignment?: unknown;
  /** De versie in context.app (standaard v12). */
  version?: string;
}

export type Call = [string, ...unknown[]];

/**
 * Een nep-Schoolwijs: window.Schoolwijs.connect() geeft een sessie die elke oproep bijhoudt in window.__sw.calls.
 * window.__sw.emit(event, data) speelt de speler na, bv. een keuze in Verkennen (zie `explore`).
 */
export async function installMockSdk(page: Page, opts: MockOpts) {
  await page.addInitScript((o: MockOpts) => {
    const calls: unknown[][] = [];
    const rec = (name: string, ...args: unknown[]) => calls.push([name, ...JSON.parse(JSON.stringify(args))]);
    const ok = (v?: unknown) => Promise.resolve(v);
    const no = () => Promise.reject(new Error('mock: geweigerd'));
    const store = new Map<string, unknown>();
    const handlers = new Map<string, ((data: unknown) => void)[]>();
    if (o.saved !== undefined) store.set('formulejacht.v1', o.saved);
    const session = {
      context: {
        mode: o.mode, settings: o.settings ?? {}, assignment: o.assignment ?? null,
        app: { id: 'formulejacht-fysica', version: o.version ?? 'v12', title: 'Formulejacht: fysica' },
      },
      ready: () => rec('ready'),
      progress: (done: number, total: number) => rec('progress', done, total),
      evidence: {
        answer: (a: unknown) => (rec('answer', a), o.fail ? no() : ok({ reward: 0 })),
        milestone: (id: string) => (rec('milestone', id), ok({ reward: 0, first: true })),
        complete: (r: unknown) => (rec('complete', r), ok({ reward: 0, summary: null })),
      },
      storage: {
        get: (k: string) => (rec('storage.get', k), o.fail ? no() : ok(store.get(k) ?? null)),
        set: (k: string, v: unknown) => (rec('storage.set', k, v), store.set(k, v), ok()),
      },
      on: (event: string, h: (data: unknown) => void) => {
        handlers.set(event, [...(handlers.get(event) ?? []), h]);
        return () => handlers.set(event, (handlers.get(event) ?? []).filter((x) => x !== h));
      },
      explore: {
        offer: (offer: unknown) => {
          rec('explore.offer', offer);
          if (o.fail) throw new Error('mock: offer kapot');
        },
      },
    };
    const emit = (event: string, data: unknown) => (handlers.get(event) ?? []).forEach((h) => h(data));
    (window as unknown as { __sw: unknown }).__sw = { calls, emit };
    (window as unknown as { Schoolwijs: unknown }).Schoolwijs = { connect: () => Promise.resolve(session) };
  }, opts);
}

export const calls = (page: Page) => page.evaluate(() => (window as unknown as { __sw: { calls: Call[] } }).__sw.calls);
export const callsOf = async (page: Page, name: string) => (await calls(page)).filter((c) => c[0] === name).map((c) => c.slice(1));

/** De leerkracht kiest in Verkennen (de speler stuurt het event `explore`). */
export const explore = (page: Page, values: Record<string, string | number>, again = false) =>
  page.evaluate(
    (e) => (window as unknown as { __sw: { emit: (event: string, data: unknown) => void } }).__sw.emit('explore', e),
    { values, again },
  );
