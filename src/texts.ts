// Alle vaste teksten van de app (ontwerp, "Teksten (exact)") en de meldingen voor aria-live.
// Een tekst is een lijst stukken: gewone tekst of een symbool. Zo tekent de UI symbolen met hun index
// (F met "res" eronder), en kan dezelfde tekst ook als platte tekst naar #live.

import { plainSymbol, SYMBOLS } from './content/symbols';
import type { Why } from './engine/sheet';

export type Seg = string | { sym: string };
export type Line = Seg[];

const S = (sym: string): Seg => ({ sym });

/** Een tekst als platte tekst, symbolen zoals in het bewijs (Δt, v₀, F_res). */
export const plain = (line: Line): string => line.map((s) => (typeof s === 'string' ? s : plainSymbol(s.sym))).join('');

const unitOf = (atom: string) => SYMBOLS[atom]?.unit ?? '';
const labelOf = (atom: string) => SYMBOLS[atom]?.label ?? plainSymbol(atom);

/** "Y", "Y en Z", "X, Y en Z" */
function list(atoms: string[]): Line {
  const out: Line = [];
  atoms.forEach((a, i) => {
    if (i) out.push(i === atoms.length - 1 ? ' en ' : ', ');
    out.push(S(a));
  });
  return out;
}

// ---------- Terugkaatsen ----------

export const REFUSE = {
  mismatch(a: string, b: string): Line {
    const ua = unitOf(a);
    const ub = unitOf(b);
    // μ heeft geen eenheid: dan zeggen we dat, in plaats van een lege plek.
    return ['Past niet: ', S(a), ua ? ` is in ${ua}, ` : ' heeft geen eenheid, ', S(b), ub ? ` in ${ub}.` : ' heeft geen eenheid.'];
  },
  noHead: (): Line => ['Vorm de formule eerst om, zodat er aan één kant één letter alleen staat.'],
  notEvery: (x: string): Line => [S(x), ' staat niet in elke term.'],
};

// ---------- Labels op het spookbeeld ----------

const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);

/** 1/k als breuk; k is een veelvoud van 1/12. */
function inverse(k: number): string {
  const p = Math.round(k * 12);
  const g = gcd(12, p);
  const num = 12 / g;
  const den = p / g;
  return den === 1 ? String(num) : `${num}/${den}`;
}

export const DROP = {
  den: '÷ onder de breukstreep',
  num: '× boven de breukstreep',
  termPlus: '− aan de andere kant',
  termMinus: '+ aan de andere kant',
  neg: '× (−1) aan beide kanten',
  power(k: number): string {
    if (k === 2) return '√ van beide kanten';
    if (k === 3) return '∛ van beide kanten';
    if (k === 0.5) return 'beide kanten kwadrateren';
    return `beide kanten tot de macht ${inverse(k)}`;
  },
};

// ---------- Reken uit ----------

export function why(w: Why): Line {
  switch (w.k) {
    case 'absent':
      return ['Nog niets uit te rekenen: ', S(w.atom), ' staat nog niet op het blad.'];
    case 'unknowns':
      return ['Nog niet uit te rekenen: ', ...list(w.atoms), w.atoms.length > 1 ? ' zijn nog onbekend.' : ' is nog onbekend.'];
    case 'power':
      return ['Er staat nog een macht op ', S(w.atom), '. Sleep ze naar de andere kant van het =.'];
    case 'minus':
      return ['Er staat nog een minteken voor ', S(w.atom), '. Sleep het naar de andere kant van het =.'];
    case 'alone':
      return ['Bijna: zet ', S(w.atom), ' alleen aan één kant van het =.'];
  }
}

export const otherResult = (asked: string): Line => ['Uitgerekend. Gevraagd is ', S(asked), '.'];
export const juist = (askedLabel: string, result: string): string => `Juist: ${askedLabel} = ${result}`;
export const fout = (trap: string | null): string =>
  `Dat klopt niet. ${trap ?? 'Past elke formule bij deze situatie?'} Tip helpt je verder.`;

// ---------- Hulp onder het blad ----------

/** "Over het = naar de andere kant · op een gelijk blokje wegdelen · tik = om te draaien", met de vette stukken apart. */
export const HELP: [string, string][] = [
  ['Over het =', ' naar de andere kant'],
  ['op een gelijk blokje', ' wegdelen'],
  ['tik =', ' om te draaien'],
];
export const EMPTY = 'Kies een formule die past bij wat je weet of zoekt, en sleep ze naar het blad.';

// ---------- Knoppen en blad ----------

export const UI = {
  dropHere: 'Sleep een formule naar het blad',
  newEq: '＋ Nieuwe formule',
  removeEq: '✕ Wis formule',
  asked: 'Gevraagd:',
  gripTitle: 'Sleep deze formule in een gat van een andere formule, of van het blad om ze te wissen',
  signTitle: 'Tik om links en rechts om te wisselen',
  expTitle: 'Sleep naar de andere kant: de macht gaat naar beide kanten',
  negTitle: 'Sleep naar de andere kant: beide kanten maal −1',
  cardLabel: (name: string) => `${name}. Kies om op het blad te zetten.`,
};

// ---------- Toetsenbord en schermlezer: labels ----------

export const A11Y = {
  grip: (f: string) => `Formule ${f}. Kies om in een gat te pluggen, of druk Delete om te wissen.`,
  side: (side: 'l' | 'r') => (side === 'l' ? 'Linkerkant van het =' : 'Rechterkant van het ='),
  sign: 'Is gelijk aan. Kies om links en rechts te wisselen.',
  given: (sym: string, value: string) => `${sym} = ${value}, gegeven`,
  hole: (sym: string, label: string, asked: boolean) => `${sym}, ${label}, ${asked ? 'gevraagd' : 'onbekend'}`,
  number: (n: string) => `het getal ${n}`,
  power: (base: string, exp: string) => `${base}, tot de macht ${exp}`,
  group: (inner: string) => `haakjes: ${inner}`,
  term: (t: string) => `term ${t}`,
  exp: 'Macht van deze kant. Kies, en kies dan de andere kant.',
  neg: 'Minteken van deze kant. Kies, en kies dan de andere kant.',
};

// ---------- aria-live ----------

export const LIVE = {
  placed: (name: string) => `${name} staat op het blad.`,
  plugged: (name: string, hole: string) => `${name} ingeplugd voor ${labelOf(hole)}.`,
  moved: (x: string) => `${x} naar de andere kant gebracht.`,
  termMoved: (x: string) => `Term met ${x} naar de andere kant gebracht.`,
  cancelled: (x: string) => `${x} weggedeeld.`,
  merged: (x: string) => `${x} samengenomen.`,
  root: 'Macht naar de andere kant gebracht.',
  negate: 'Beide kanten maal −1.',
  swap: 'Links en rechts gewisseld.',
  removed: 'Formule gewist.',
  undo: 'Stap teruggezet.',
  clear: 'Opnieuw begonnen. Stap terug zet alles terug.',
  pickCard: (hasRows: boolean) => (hasRows ? 'Tik op een gat, of op het blad voor een nieuwe formule.' : 'Tik op het blad.'),
  pickRow: 'Tik op een gat in een andere formule om deze erin te pluggen.',
  pickFactor: 'Tik aan de andere kant van het = om het blokje over te brengen, of op een gelijk blokje.',
  pickHandle: 'Tik aan de andere kant van het =.',
  groupName: 'De haakjes',
};
