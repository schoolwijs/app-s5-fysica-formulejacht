// Het model van een vergelijking op het blad.
// Een kant is een som van termen; een term heeft een teken en is een product van factoren;
// een factor is een atoom (letter, getal of π) of een groep (een som tussen haakjes), telkens met een exponent.
// Alles krijgt een id, zodat de UI blokjes kan laten glijden (FLIP) als ze verschuiven.

export interface Atom { k: 'atom'; id: string; atom: string; exp: number } // atom: symbool, 'pi', 'ln2' of '#2'
export interface Group { k: 'group'; id: string; terms: Term[]; exp: number }
export type Factor = Atom | Group;
export interface Term { id: string; sign: 1 | -1; facs: Factor[] } // facs [] = 1
export type Side = 'l' | 'r';
export interface Eq { id: string; l: Term[]; r: Term[] } // kant [] = 0; Eq.id is de regel-id
export type MkId = () => string;

export const other = (s: Side): Side => (s === 'l' ? 'r' : 'l');

/** Exponenten blijven veelvouden van 1/12, zodat afrondingsfouten niet opstapelen. */
export const q = (x: number): number => Math.round(x * 12) / 12;

/** Benoemde constanten zonder eenheid: π en ln 2 (de vervalconstante λ = ln 2 / T½). */
export const NAMED_CONSTS: Readonly<Record<string, number>> = { pi: Math.PI, ln2: Math.LN2 };

export const isConst = (atom: string): boolean => atom.startsWith('#') || atom in NAMED_CONSTS;

// ---------- Inlezen ----------

/**
 * som := ['-'] product (('+'|'-') product)*
 * product := macht (('*'|'/') macht)*
 * macht := basis ['^' getal]
 * basis := getal | naam | '(' som ')'
 */
export function parseEq(src: string, mkId: MkId): Eq {
  const [ls, rs, ...rest] = src.split('=');
  if (rs === undefined || rest.length) throw new Error(`geen vergelijking: ${src}`);
  const id = mkId();
  return normalize({ id, l: parseSum(ls, mkId), r: parseSum(rs, mkId) });
}

function parseSum(src: string, mkId: MkId): Term[] {
  const toks = src.match(/[A-Za-z_][A-Za-z0-9_]*|\d+(?:\.\d+)?|[-+*/^()]/g) ?? [];
  let i = 0;
  const peek = () => toks[i];
  const next = () => {
    const t = toks[i++];
    if (t === undefined) throw new Error(`onverwacht einde in: ${src}`);
    return t;
  };

  function sum(): Term[] {
    const terms: Term[] = [];
    let sign: 1 | -1 = 1;
    if (peek() === '-') {
      next();
      sign = -1;
    }
    terms.push(product(sign));
    while (peek() === '+' || peek() === '-') {
      sign = next() === '-' ? -1 : 1;
      terms.push(product(sign));
    }
    return terms;
  }
  function product(sign: 1 | -1): Term {
    const id = mkId();
    const facs: Factor[] = [power()];
    while (peek() === '*' || peek() === '/') {
      const op = next();
      const f = power();
      facs.push(op === '*' ? f : { ...f, exp: -f.exp });
    }
    return { id, sign, facs };
  }
  function power(): Factor {
    const b = base();
    if (peek() !== '^') return b;
    next();
    let neg = false;
    if (peek() === '-') {
      next();
      neg = true;
    }
    const e = Number(next());
    if (!Number.isFinite(e)) throw new Error(`geen exponent in: ${src}`);
    return { ...b, exp: q(b.exp * (neg ? -e : e)) };
  }
  function base(): Factor {
    const t = next();
    if (t === '(') {
      const id = mkId();
      const terms = sum();
      if (next() !== ')') throw new Error(`haakje ontbreekt in: ${src}`);
      return { k: 'group', id, terms, exp: 1 };
    }
    if (/^\d/.test(t)) return { k: 'atom', id: mkId(), atom: '#' + Number(t), exp: 1 };
    if (/^[A-Za-z_]/.test(t)) return { k: 'atom', id: mkId(), atom: t, exp: 1 };
    throw new Error(`onverwacht '${t}' in: ${src}`);
  }

  const out = sum();
  if (i !== toks.length) throw new Error(`te veel tekens in: ${src}`);
  return out;
}

// ---------- Normaliseren ----------

const odd = (e: number) => Number.isInteger(e) && Math.abs(e) % 2 === 1;

/**
 * Van binnen naar buiten, met behoud van de ids van wat blijft:
 * 1. weg: atomen met exp 0, atomen '#1' en groepen met exp 0;
 * 2. een groep met één term (teken + of gehele exp) wordt de factoren van die term, met exp × groep-exp;
 *    het teken (−1)^exp gaat naar de omringende term;
 * 3. een term die enkel uit één groep met exp 1 bestaat, lost op in de omringende som.
 */
export function normalize(eq: Eq): Eq {
  return { ...eq, l: normTerms(eq.l), r: normTerms(eq.r) };
}

function normTerms(terms: Term[]): Term[] {
  const out: Term[] = [];
  for (const t of terms) {
    let sign = t.sign;
    const facs: Factor[] = [];
    for (const f of t.facs) {
      if (f.exp === 0) continue;
      if (f.k === 'atom') {
        if (f.atom !== '#1') facs.push(f);
        continue;
      }
      const inner = normTerms(f.terms);
      if (inner.length === 1 && (inner[0].sign === 1 || Number.isInteger(f.exp))) {
        if (inner[0].sign === -1 && odd(f.exp)) sign = sign === 1 ? -1 : 1;
        for (const g of inner[0].facs) facs.push({ ...g, exp: q(g.exp * f.exp) });
        continue;
      }
      facs.push({ ...f, terms: inner });
    }
    const only = facs.length === 1 ? facs[0] : null;
    if (only && only.k === 'group' && only.exp === 1) {
      for (const it of only.terms) out.push({ ...it, sign: it.sign === sign ? 1 : -1 });
      continue;
    }
    out.push({ ...t, sign, facs });
  }
  return out;
}

// ---------- Opzoeken ----------

export interface Loc { side: Side; term: Term; factor: Factor | null; nested: boolean }

/** Een bovenste term, of een factor (ook genest in een groep). `term` is altijd de bovenste term. */
export function locate(eq: Eq, id: string): Loc | null {
  for (const side of ['l', 'r'] as Side[]) {
    for (const term of eq[side]) {
      if (term.id === id) return { side, term, factor: null, nested: false };
      for (const f of term.facs) {
        if (f.id === id) return { side, term, factor: f, nested: false };
        if (f.k === 'group') {
          const hit = findNested(f.terms, id);
          if (hit) return { side, term, factor: hit, nested: true };
        }
      }
    }
  }
  return null;
}

function findNested(terms: Term[], id: string): Factor | null {
  for (const t of terms)
    for (const f of t.facs) {
      if (f.id === id) return f;
      if (f.k === 'group') {
        const hit = findNested(f.terms, id);
        if (hit) return hit;
      }
    }
  return null;
}

/** Alle atomen, recursief, in leesvolgorde. */
export function atomsOf(terms: Term[]): Atom[] {
  const out: Atom[] = [];
  const walk = (ts: Term[]) => {
    for (const t of ts)
      for (const f of t.facs) {
        if (f.k === 'atom') out.push(f);
        else walk(f.terms);
      }
  };
  walk(terms);
  return out;
}

// ---------- Tekst voor tests ----------

const expStr = (e: number) => (e === 1 ? '' : '^' + String(Math.round(e * 1000) / 1000));

function sideStr(terms: Term[]): string {
  if (!terms.length) return '0';
  return terms
    .map((t, i) => {
      const body = t.facs.length ? t.facs.map(facStr).join(' ') : '1';
      if (i === 0) return (t.sign === -1 ? '-' : '') + body;
      return (t.sign === -1 ? ' - ' : ' + ') + body;
    })
    .join('');
}

function facStr(f: Factor): string {
  if (f.k === 'group') return `(${sideStr(f.terms)})${expStr(f.exp)}`;
  return (f.atom.startsWith('#') ? f.atom.slice(1) : f.atom) + expStr(f.exp);
}

/** De vergelijking als tekst zonder ids: 'Dx = v0 Dt + a Dt^2 2^-1'. */
export function shape(eq: Eq): string {
  return `${sideStr(eq.l)} = ${sideStr(eq.r)}`;
}
