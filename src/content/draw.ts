// Getallen trekken voor een sjabloon, en de tekst invullen.

import type { Values } from '../engine/evaluate';
import { fmtGiven } from '../engine/units';
import type { Template } from './problems';
import { SYMBOLS } from './symbols';

/** Een kleine, voorspelbare toevalsgenerator (zelfde seed → zelfde reeks). */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Elk gegeven: een waarde min + k·stap, met k gelijk verdeeld over het bereik. */
export function draw(t: Template, rnd: () => number): Values {
  const v: Values = {};
  for (const g of t.givens) {
    const n = g.max > g.min ? Math.round((g.max - g.min) / g.step) : 0;
    const k = Math.floor(rnd() * (n + 1));
    v[g.sym] = Number((g.min + k * g.step).toPrecision(12));
  }
  return v;
}

export interface Drawn { t: Template; values: Values; truth: Values; text: string }

export function drawProblem(t: Template, rnd: () => number): Drawn {
  const values = draw(t, rnd);
  const text = t.text.replace(/\{(\w+)\}/g, (_, s: string) => {
    const unit = SYMBOLS[s]?.unit ?? '';
    return fmtGiven(values[s]) + (unit ? ' ' + unit : '');
  });
  return { t, values, truth: t.truth(values), text };
}
