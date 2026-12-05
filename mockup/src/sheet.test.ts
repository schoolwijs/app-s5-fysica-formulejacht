import { describe, expect, it } from 'vitest';
import { fmt, unitOf } from './algebra';
import { FORMULAS, PROBLEMS } from './model';
import { canRoot, combine, type Eq, eqFromSrc, type Fac, moveAcross, plugFor, readySide, rootBoth, solvedValue, substitute, swap, unknownsIn } from './sheet';

let n = 0;
const mkId = () => `t${n++}`;
const card = (id: string) => eqFromSrc(FORMULAS.find((f) => f.id === id)!.src, mkId);
const problem = (id: string) => {
  const p = PROBLEMS.find((x) => x.id === id)!;
  return { p, values: Object.fromEntries(p.givens.map((g) => [g.sym, g.value])) };
};

/** Zoek een factor op atoom (en eventueel kant en exponent). */
function f(eq: Eq, atom: string, side?: 'l' | 'r', exp?: number): Fac {
  const all = [...(side !== 'r' ? eq.l : []), ...(side !== 'l' ? eq.r : [])];
  const hit = all.find((x) => x.atom === atom && (exp === undefined || x.exp === exp));
  if (!hit) throw new Error(`geen ${atom} ${side ?? ''} ${exp ?? ''} in ${JSON.stringify(eq)}`);
  return hit;
}

const show = (eq: Eq) => {
  const side = (s: Fac[]) => s.map((x) => (x.exp === 1 ? x.atom : `${x.atom}^${x.exp}`)).join(' ') || '1';
  return `${side(eq.l)} = ${side(eq.r)}`;
};

function plug(target: Eq, hole: string, src: Eq): Eq {
  const p = plugFor(src, hole);
  if (!p) throw new Error(`past niet: ${hole}`);
  return substitute(target, hole, p.insert, mkId).eq;
}

/** Factor a op factor b laten vallen (wegdelen of samennemen). */
function cancel(eq: Eq, a: Fac, b: Fac): Eq {
  const c = combine(eq, a.id, b.id);
  if (!c) throw new Error('combine mislukt');
  return c.eq;
}

describe('het blad: de leerling vormt zelf om', () => {
  it('de boot: F_z = m·g op F_A (zelfde eenheid), g wegdelen, ρ overbrengen, omdraaien', () => {
    const { p, values } = problem('boot');
    expect(unknownsIn(card('archimedes'), values)).toEqual(['F_A', 'V']);
    let eq = plug(card('archimedes'), 'F_A', card('fz'));
    expect(show(eq)).toBe('m g = rho V g');
    expect(unknownsIn(eq, values)).toEqual(['V']);
    expect(readySide(eq, values)).toBeNull();
    // Nog niet opgelost: V staat niet alleen.
    expect(solvedValue(eq, 'V', values)).toBeNull();
    const c = combine(eq, f(eq, 'g', 'l').id, f(eq, 'g', 'r').id)!;
    expect(c.kind).toBe('cancel');
    expect(c.gone.length).toBe(2);
    eq = c.eq;
    eq = moveAcross(eq, f(eq, 'rho').id);
    expect(show(eq)).toBe('m rho^-1 = V');
    // "m/ρ = V" is klaar om uit te rekenen; "Reken uit" draait het eerst om tot "V = …".
    expect(solvedValue(eq, 'V', values)).toBeNull();
    expect(readySide(eq, values)).toBe('r');
    eq = swap(eq);
    const r = solvedValue(eq, 'V', values)!;
    expect(r.value).toBeCloseTo(p.answer(values), 9);
    expect(unitOf(r.dim)).toBe('m³');
    expect(fmt(r.value)).toBe('0,100');
  });

  it('de vallende bal: m wegdelen, 2 overbrengen, omdraaien, ² naar de overkant', () => {
    const { p, values } = problem('bal');
    let eq = plug(card('ek'), 'E_k', card('ep'));
    expect(show(eq)).toBe('m g h = m v^2 #2^-1');
    eq = cancel(eq, f(eq, 'm', 'l'), f(eq, 'm', 'r'));
    eq = moveAcross(eq, f(eq, '#2').id);
    eq = swap(eq);
    expect(show(eq)).toBe('v^2 = g h #2');
    expect(canRoot(eq, 'l')).toBe(true);
    expect(canRoot(eq, 'r')).toBe(false);
    eq = rootBoth(eq, 'l');
    const r = solvedValue(eq, 'v', values)!;
    expect(r.value).toBeCloseTo(p.answer(values), 9);
    expect(unitOf(r.dim)).toBe('m/s');
  });

  it('een tweede formule apart omvormen en dan inpluggen', () => {
    // E_p = m·g·h op m slepen mag niet (J is geen kg) …
    const target = card('ek');
    expect(plugFor(card('ep'), 'm')).toBeNull();
    // … maar wie ze eerst omvormt tot m = E_p/(g·h), mag ze inpluggen.
    let side = card('ep');
    side = moveAcross(side, f(side, 'g').id);
    side = moveAcross(side, f(side, 'h').id);
    side = swap(side);
    expect(show(side)).toBe('m = E_p g^-1 h^-1');
    const p = plugFor(side, 'm')!;
    const res = substitute(target, 'm', p.insert, mkId);
    expect(show(res.eq)).toBe('E_k = E_p g^-1 h^-1 v^2 #2^-1');
    // De ingeplugde factoren houden hun id, zodat ze op het scherm van de ene regel naar de andere glijden.
    expect(res.added).toEqual(p.insert.map((x) => x.id));
  });

  it('de satelliet: lange keten met een tweede formule; de valkuil F_z = m·g geeft een fout antwoord', () => {
    const { p, values } = problem('satelliet');
    let eq = plug(card('fc'), 'F_c', card('gravitatiewet'));
    eq = plug(eq, 'v', card('baansnelheid'));
    expect(show(eq)).toBe('G m M r^-2 = m #2^2 pi^2 r^2 T^-2 r^-1');
    eq = cancel(eq, f(eq, 'm', 'l'), f(eq, 'm', 'r'));
    // r²/r → r (samennemen aan dezelfde kant)
    const merged = combine(eq, f(eq, 'r', 'r', -1).id, f(eq, 'r', 'r', 2).id)!;
    expect(merged.kind).toBe('merge');
    eq = merged.eq;
    eq = moveAcross(eq, f(eq, 'T').id);
    for (const a of ['G', 'M', 'r']) eq = moveAcross(eq, f(eq, a, 'l').id);
    expect(show(eq)).toBe('T^2 = #2^2 pi^2 r G^-1 M^-1 r^2');
    eq = cancel(eq, f(eq, 'r', 'r', 1), f(eq, 'r', 'r', 2));
    eq = rootBoth(eq, 'l');
    const r = solvedValue(eq, 'T', values)!;
    expect(unitOf(r.dim)).toBe('s');
    expect(r.value / p.answer(values)).toBeCloseTo(1, 9);

    // Valkuil: F_z = m·g heeft ook de eenheid N, dus het mag, maar het klopt niet in een baan.
    let trap = plug(card('fc'), 'F_c', card('fz'));
    trap = plug(trap, 'v', card('baansnelheid'));
    trap = cancel(trap, f(trap, 'm', 'l'), f(trap, 'm', 'r'));
    trap = moveAcross(trap, f(trap, 'T').id);
    trap = moveAcross(trap, f(trap, 'g', 'l').id);
    trap = rootBoth(trap, 'l');
    const w = solvedValue(trap, 'T', values)!;
    expect(unitOf(w.dim)).toBe('s');
    expect(Math.abs(w.value / p.answer(values) - 1)).toBeGreaterThan(0.01);
  });

  it('wegdelen over het =-teken neemt de gemeenschappelijke macht weg', () => {
    const eq: Eq = {
      id: 'e',
      l: [{ id: 'a', atom: 'r', exp: 2 }],
      r: [
        { id: 'b', atom: 'r', exp: 1 },
        { id: 'c', atom: 'G', exp: 1 },
      ],
    };
    const c = combine(eq, 'b', 'a')!;
    expect(c.kind).toBe('cancel');
    expect(show(c.eq)).toBe('r = G');
    expect(c.gone).toEqual(['b']);
    expect(c.changed).toEqual(['a']);
    // Teller tegen noemer over het =: overbrengen en samennemen.
    const d: Eq = { id: 'e', l: [{ id: 'a', atom: 'r', exp: -1 }], r: [{ id: 'b', atom: 'r', exp: 2 }] };
    expect(show(combine(d, 'a', 'b')!.eq)).toBe('1 = r^3');
    // Verschillende letters gaan niet samen.
    expect(combine(eq, 'a', 'c')).toBeNull();
  });

  it('getallen in Belgische notatie', () => {
    expect(fmt(0.1)).toBe('0,100');
    expect(fmt(15.344)).toBe('15,3');
    expect(fmt(5546)).toBe('5,55 × 10³');
    expect(fmt(6.67e-11)).toBe('6,67 × 10⁻¹¹');
  });
});
