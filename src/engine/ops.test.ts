import { describe, expect, it } from 'vitest';
import { formula } from '../content/formulas';
import { evalTerms } from './evaluate';
import { type Atom, type Eq, type Factor, parseEq, shape, type Side, type Term } from './expr';
import { canNegate, canRoot, combine, type Combined, moveFactor, moveTerm, negateBoth, plugFor, rootBoth, substitute, swap } from './ops';

let n = 0;
const mk = () => `t${n++}`;
const card = (id: string) => parseEq(formula(id).src, mk);
const eq = (src: string) => parseEq(src, mk);

/** Een bovenste atoom, eventueel op kant en exponent. */
function fa(e: Eq, atom: string, side?: Side, exp?: number): Atom {
  for (const s of ['l', 'r'] as Side[]) {
    if (side && s !== side) continue;
    for (const t of e[s])
      for (const f of t.facs) if (f.k === 'atom' && f.atom === atom && (exp === undefined || f.exp === exp)) return f;
  }
  throw new Error(`geen ${atom} ${side ?? ''} ${exp ?? ''} in ${shape(e)}`);
}

/** De bovenste term die het atoom bevat. */
function te(e: Eq, atom: string, side?: Side): Term {
  for (const s of ['l', 'r'] as Side[]) {
    if (side && s !== side) continue;
    for (const t of e[s]) if (t.facs.some((f) => f.k === 'atom' && f.atom === atom)) return t;
  }
  throw new Error(`geen term met ${atom} in ${shape(e)}`);
}

function plug(target: Eq, hole: string, src: Eq): Eq {
  const p = plugFor(src, hole);
  if (!p) throw new Error(`past niet: ${hole}`);
  return substitute(target, hole, p.insert, mk).eq;
}

function comb(e: Eq, a: Factor, b: Factor): Combined {
  const c = combine(e, a.id, b.id);
  if (!c || c === 'not-every-term') throw new Error(`combine mislukt: ${shape(e)}`);
  return c;
}

const mf = (e: Eq, f: Factor) => {
  const out = moveFactor(e, f.id, mk);
  if (!out) throw new Error(`moveFactor mislukt: ${shape(e)}`);
  return out;
};
const mt = (e: Eq, t: Term) => {
  const out = moveTerm(e, t.id);
  if (!out) throw new Error(`moveTerm mislukt: ${shape(e)}`);
  return out;
};
const root = (e: Eq, s: Side) => {
  const out = rootBoth(e, s, mk);
  if (!out) throw new Error(`rootBoth mislukt: ${shape(e)}`);
  return out;
};

describe('bewerkingen', () => {
  it('de boot', () => {
    let e = plug(card('archimedes'), 'F_A', card('fz'));
    expect(shape(e)).toBe('m g = rho V g');
    const c = comb(e, fa(e, 'g', 'l'), fa(e, 'g', 'r'));
    expect(c.kind).toBe('cancel');
    expect(c.gone.length).toBe(2);
    e = c.eq;
    expect(shape(e)).toBe('m = rho V');
    e = mf(e, fa(e, 'rho'));
    expect(shape(e)).toBe('m rho^-1 = V');
    expect(shape(swap(e))).toBe('V = m rho^-1');
  });

  it('de vallende bal', () => {
    let e = plug(card('ek'), 'E_k', card('ep'));
    expect(shape(e)).toBe('m g h = m v^2 2^-1');
    e = comb(e, fa(e, 'm', 'l'), fa(e, 'm', 'r')).eq;
    e = mf(e, fa(e, '#2'));
    expect(shape(e)).toBe('g h 2 = v^2');
    expect(canRoot(e, 'r')).toBe(true);
    expect(canRoot(e, 'l')).toBe(false);
    expect(shape(root(e, 'r'))).toBe('g^0.5 h^0.5 2^0.5 = v');
  });

  it('een tweede formule apart omvormen en inpluggen', () => {
    expect(plugFor(card('ep'), 'm')).toBeNull();
    let side = card('ep');
    side = mf(side, fa(side, 'g'));
    side = mf(side, fa(side, 'h'));
    expect(shape(side)).toBe('E_p g^-1 h^-1 = m');
    const p = plugFor(side, 'm')!;
    expect(p).not.toBeNull();
    expect(p.head).toBe('r');
    const res = substitute(card('ek'), 'm', p.insert, mk);
    expect(shape(res.eq)).toBe('E_k = E_p g^-1 h^-1 v^2 2^-1');
    expect(res.added).toEqual(p.insert[0].facs.map((x) => x.id));
  });

  it('de satelliet: samennemen aan dezelfde kant en over het =', () => {
    const values = { r: 6.77e6, M: 5.97e24, G: 6.67e-11 };
    let e = plug(card('fc'), 'F_c', card('gravitatiewet'));
    e = plug(e, 'v', card('baansnelheid'));
    expect(shape(e)).toBe('G m M r^-2 = m 2^2 pi^2 r^2 T^-2 r^-1');
    e = comb(e, fa(e, 'm', 'l'), fa(e, 'm', 'r')).eq;
    const merged = comb(e, fa(e, 'r', 'r', -1), fa(e, 'r', 'r', 2));
    expect(merged.kind).toBe('merge');
    e = merged.eq;
    e = mf(e, fa(e, 'T'));
    for (const a of ['G', 'M', 'r']) e = mf(e, fa(e, a, 'l'));
    expect(shape(e)).toBe('T^2 = 2^2 pi^2 r G^-1 M^-1 r^2');
    e = comb(e, fa(e, 'r', 'r', 1), fa(e, 'r', 'r', 2)).eq;
    e = root(e, 'l');
    expect(shape(e).startsWith('T = ')).toBe(true);
    const T = evalTerms(e.r, values);
    const expected = 2 * Math.PI * Math.sqrt(values.r ** 3 / (values.G * values.M));
    expect(Math.abs(T / expected - 1)).toBeLessThan(1e-9);
  });

  it('som: v = v0 + a·Δt naar a', () => {
    let e = card('evrb-v');
    e = mt(e, te(e, 'v0'));
    expect(shape(e)).toBe('v - v0 = a Dt');
    e = mf(e, fa(e, 'Dt'));
    expect(shape(e)).toBe('(v - v0) Dt^-1 = a');
  });

  it('som: factor uit een kant met meer termen kan niet', () => {
    const e = card('evrb-v');
    expect(moveFactor(e, fa(e, 'v0').id, mk)).toBeNull();
    expect(moveFactor(e, 'bestaat-niet', mk)).toBeNull();
    expect(moveTerm(e, fa(e, 'v0').id)).toBeNull(); // een factor is geen term
  });

  it('som: tijdloze formule naar v', () => {
    expect(shape(root(card('evrb-tijdloos'), 'l'))).toBe('v = (v0^2 + 2 a Dx)^0.5');
  });

  it('minteken', () => {
    let e = card('evrb-v');
    e = mt(e, te(e, 'a'));
    expect(shape(e)).toBe('v - a Dt = v0');
    e = mt(e, te(e, 'v', 'l'));
    expect(shape(e)).toBe('-a Dt = v0 - v');
    expect(canNegate(e, 'l')).toBe(true);
    expect(canNegate(e, 'r')).toBe(false);
    expect(shape(negateBoth(e))).toBe('a Dt = -v0 + v');
  });

  it('inpluggen in en met een som', () => {
    let e = plug(card('resultante'), 'F_res', card('newton2'));
    expect(shape(e)).toBe('m a = F_m - F_w');
    e = plug(e, 'F_w', card('wrijving'));
    expect(shape(e)).toBe('m a = F_m - mu F_N');
    e = plug(e, 'F_N', card('fz'));
    expect(shape(e)).toBe('m a = F_m - mu m g');
    expect(shape(plug(card('archimedes'), 'F_A', card('resultante')))).toBe('F_m - F_w = rho V g');
    expect(shape(plug(card('ek'), 'v', card('evrb-v')))).toBe('E_k = m (v0 + a Dt)^2 2^-1');
    expect(shape(plug(card('ac'), 'v', card('baansnelheid')))).toBe('a_c = 2^2 pi^2 r^2 T^-2 r^-1');
  });

  it('inpluggen met een negatieve term', () => {
    const neg = eq('x = -m*g');
    expect(shape(plug(eq('F_z = x*a'), 'x', neg))).toBe('F_z = -m g a');
    expect(shape(plug(eq('F_z = x^2*a'), 'x', neg))).toBe('F_z = m^2 g^2 a');
  });

  it('een tweede vervanging krijgt nieuwe ids', () => {
    const target = eq('F_res = F_w + F_w');
    const p = plugFor(card('wrijving'), 'F_w')!;
    const res = substitute(target, 'F_w', p.insert, mk);
    expect(shape(res.eq)).toBe('F_res = mu F_N + mu F_N');
    const ids = res.eq.r.flatMap((t) => t.facs.map((f) => f.id));
    expect(new Set(ids).size).toBe(4);
    expect(res.added.length).toBe(4);
  });

  it('plugFor kiest de exacte letter, anders dezelfde eenheid', () => {
    expect(plugFor(card('fz'), 'F_z')?.head).toBe('l');
    expect(plugFor(card('fz'), 'F_N')?.head).toBe('l');
    expect(plugFor(card('evrb-tijdloos'), 'v')).toBeNull();
    // Beide kanten zijn een kop: de exacte letter wint.
    expect(plugFor(eq('F_z = F_N'), 'F_N')?.head).toBe('r');
  });

  it('wegdelen in elke term', () => {
    let e = eq('m*g*h + m*v0^2/2 = m*v^2/2');
    const c = comb(e, fa(e, 'm', 'l'), fa(e, 'm', 'r'));
    expect(c.kind).toBe('cancel');
    expect(c.gone.length).toBe(3);
    expect(shape(c.eq)).toBe('g h + v0^2 2^-1 = v^2 2^-1');
    e = eq('m*a = F_m - mu*m*g');
    expect(combine(e, fa(e, 'm', 'l').id, fa(e, 'm', 'r').id)).toBe('not-every-term');
  });

  it('combine-regels', () => {
    const A = (id: string, atom: string, exp: number): Atom => ({ k: 'atom', id, atom, exp });
    const T1 = (...facs: Factor[]): Term => ({ id: mk(), sign: 1, facs });
    const e: Eq = { id: 'e', l: [T1(A('a', 'r', 2))], r: [T1(A('b', 'r', 1), A('c', 'G', 1))] };
    const c = comb(e, { k: 'atom', id: 'b', atom: 'r', exp: 1 }, { k: 'atom', id: 'a', atom: 'r', exp: 2 });
    expect(c.kind).toBe('cancel');
    expect(shape(c.eq)).toBe('r = G');
    expect(c.gone).toEqual(['b']);
    expect(c.changed).toEqual(['a']);
    const d: Eq = { id: 'e', l: [T1(A('a', 'r', -1))], r: [T1(A('b', 'r', 2))] };
    const cd = combine(d, 'a', 'b') as Combined;
    expect(shape(cd.eq)).toBe('1 = r^3');
    expect(cd.kind).toBe('merge');
    expect(combine(e, 'a', 'c')).toBeNull();
    expect(combine(e, 'a', 'a')).toBeNull();
    // Zelfde kant, andere termen: niet.
    const s = eq('x = m*g + m*a');
    expect(combine(s, fa(s, 'm', 'r').id, s.r[1].facs[0].id)).toBeNull();
    // Teller tegen noemer over het =, maar een kant met meer termen: niet.
    const o = eq('r^-1 = r^2 + G');
    expect(combine(o, fa(o, 'r', 'l').id, fa(o, 'r', 'r').id)).toBeNull();
    // Samennemen in dezelfde term tot 0: wegdelen.
    const z = eq('x = m/m*g');
    const cz = comb(z, z.r[0].facs[0], z.r[0].facs[1]);
    expect(cz.kind).toBe('cancel');
    expect(shape(cz.eq)).toBe('x = g');
  });

  it('wortel met andere machten', () => {
    const r3 = root(eq('r^3 = G*M'), 'l');
    expect(shape(r3)).toBe('r = G^0.333 M^0.333');
    expect((r3.r[0].facs[0] as Atom).exp).toBe(4 / 12);
    expect(shape(root(eq('r^1.5 = x'), 'l'))).toBe('r = x^0.667');
    expect(shape(root(eq('v^0.5 = a'), 'l'))).toBe('v = a^2');
    expect(canRoot(eq('v = a'), 'l')).toBe(false);
    expect(canRoot(eq('v^-2 = a'), 'l')).toBe(false);
    expect(canRoot(eq('v^2*a = a'), 'l')).toBe(false);
    expect(canRoot(eq('-v^2 = a'), 'l')).toBe(false);
    expect(rootBoth(eq('v = a'), 'l', mk)).toBeNull();
    expect(shape(root(eq('v^2 = -x'), 'l'))).toBe('v = (-x)^0.5');
  });

  it('bewerkingen veranderen hun invoer niet', () => {
    const e = card('evrb-v');
    const copy = structuredClone(e);
    mt(e, te(e, 'v0'));
    rootBoth(card('evrb-tijdloos'), 'l', mk);
    negateBoth(e);
    swap(e);
    expect(e).toEqual(copy);
  });
});
