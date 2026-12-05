import { describe, expect, it } from 'vitest';
import { type Atom, type Eq, parseEq, shape, type Side } from './expr';
import { type Action, apply, compute, isRefusal, type Row, type Sheet } from './sheet';

let n = 0;
const mk = () => `s${n++}`;

function ok(sheet: Sheet, a: Action): Sheet {
  const r = apply(sheet, a, mk);
  if (isRefusal(r)) throw new Error(`geweigerd: ${JSON.stringify(r)} bij ${JSON.stringify(a)}`);
  return r.sheet;
}

const last = (s: Sheet): Row => s.rows[s.rows.length - 1];
const rowOf = (s: Sheet, base: string): Row => s.rows.find((r) => r.base === base)!;

function fa(e: Eq, atom: string, side?: Side): Atom {
  for (const s of ['l', 'r'] as Side[]) {
    if (side && s !== side) continue;
    for (const t of e[s]) for (const f of t.facs) if (f.k === 'atom' && f.atom === atom) return f;
  }
  throw new Error(`geen ${atom} in ${shape(e)}`);
}

const row = (src: string, base = 'x'): Row => ({ eq: parseEq(src, mk), base, plugs: [] });
const empty: Sheet = { rows: [] };

/** De boot tot 'm rho^-1 = V'. */
function bootPath(): Sheet {
  let s = ok(empty, { k: 'place', formula: 'archimedes' });
  const id = last(s).eq.id;
  s = ok(s, { k: 'plugCard', formula: 'fz', row: id, hole: 'F_A' });
  const e = last(s).eq;
  s = ok(s, { k: 'combine', row: id, a: fa(e, 'g', 'l').id, b: fa(e, 'g', 'r').id });
  s = ok(s, { k: 'moveFactor', row: id, fid: fa(last(s).eq, 'rho').id });
  return s;
}

describe('het blad', () => {
  it('place, plugCard en plugRow houden de herkomst bij', () => {
    let s = ok(empty, { k: 'place', formula: 'archimedes' });
    expect(s.rows.length).toBe(1);
    const r1 = apply(empty, { k: 'place', formula: 'archimedes' }, mk);
    expect(!isRefusal(r1) && r1.anim.newRow).toBe(!isRefusal(r1) && r1.sheet.rows[0].eq.id);
    s = ok(s, { k: 'plugCard', formula: 'fz', row: last(s).eq.id, hole: 'F_A' });
    expect(last(s).plugs).toEqual([{ formula: 'fz', hole: 'F_A' }]);
    expect(shape(last(s).eq)).toBe('m g = rho V g');

    let t = ok(empty, { k: 'place', formula: 'ek' });
    t = ok(t, { k: 'place', formula: 'ep' });
    const ep = rowOf(t, 'ep');
    t = ok(t, { k: 'moveFactor', row: ep.eq.id, fid: fa(ep.eq, 'g').id });
    t = ok(t, { k: 'moveFactor', row: ep.eq.id, fid: fa(rowOf(t, 'ep').eq, 'h').id });
    const ek = rowOf(t, 'ek');
    const res = apply(t, { k: 'plugRow', from: ep.eq.id, row: ek.eq.id, hole: 'm' }, mk);
    if (isRefusal(res)) throw new Error('geweigerd');
    expect(res.sheet.rows.length).toBe(1);
    expect(res.sheet.rows[0].plugs).toEqual([{ formula: 'ep', hole: 'm' }]);
    expect(shape(res.sheet.rows[0].eq)).toBe('E_k = E_p g^-1 h^-1 v^2 2^-1');
    expect(res.anim.removedRow).toBe(ep.eq.id);
    expect(res.anim.added?.length).toBe(3);
  });

  it('plugRow neemt de herkomst van de bronregel mee', () => {
    let s = ok(empty, { k: 'place', formula: 'fc' });
    s = ok(s, { k: 'place', formula: 'v-omega' });
    const vo = rowOf(s, 'v-omega');
    s = ok(s, { k: 'plugCard', formula: 'hoeksnelheid', row: vo.eq.id, hole: 'omega' });
    s = ok(s, { k: 'plugRow', from: vo.eq.id, row: rowOf(s, 'fc').eq.id, hole: 'v' });
    expect(s.rows[0].plugs).toEqual([
      { formula: 'v-omega', hole: 'v' },
      { formula: 'hoeksnelheid', hole: 'omega' },
    ]);
  });

  it('weigert met de juiste reden', () => {
    const s = ok(empty, { k: 'place', formula: 'ek' });
    const id = last(s).eq.id;
    expect(apply(s, { k: 'plugCard', formula: 'ep', row: id, hole: 'm' }, mk)).toEqual({ refused: 'mismatch', src: 'E_p', hole: 'm' });
    expect(apply(s, { k: 'plugCard', formula: 'evrb-tijdloos', row: id, hole: 'v' }, mk)).toEqual({ refused: 'no-head' });
    const k: Sheet = { rows: [row('m*a = F_m - mu*m*g')] };
    const e = k.rows[0].eq;
    expect(apply(k, { k: 'combine', row: e.id, a: fa(e, 'm', 'l').id, b: fa(e, 'm', 'r').id }, mk)).toEqual({ refused: 'not-every-term', atom: 'm' });
    expect(apply(k, { k: 'moveFactor', row: e.id, fid: fa(e, 'F_m').id }, mk)).toEqual({ refused: 'invalid' });
    expect(apply(k, { k: 'root', row: e.id, side: 'l' }, mk)).toEqual({ refused: 'invalid' });
    expect(apply(k, { k: 'negate', row: e.id }, mk)).toEqual({ refused: 'invalid' });
    expect(apply(k, { k: 'swap', row: 'bestaat-niet' }, mk)).toEqual({ refused: 'invalid' });
    // Een gat dat niet in de regel staat.
    expect(apply(s, { k: 'plugCard', formula: 'fz', row: id, hole: 'F_A' }, mk)).toEqual({ refused: 'invalid' });
  });

  it('verandert het blad niet', () => {
    let s = ok(empty, { k: 'place', formula: 'evrb-v' });
    s = ok(s, { k: 'place', formula: 'ek' });
    s = ok(s, { k: 'place', formula: 'evrb-tijdloos' });
    const [v, ek, tl] = s.rows.map((r) => r.eq);
    const actions: Action[] = [
      { k: 'place', formula: 'fz' },
      { k: 'plugCard', formula: 'newton2', row: ek.id, hole: 'm' },
      { k: 'plugRow', from: v.id, row: ek.id, hole: 'v' },
      { k: 'moveTerm', row: v.id, tid: v.r[0].id },
      { k: 'moveFactor', row: ek.id, fid: fa(ek, 'm').id },
      { k: 'combine', row: ek.id, a: fa(ek, 'm').id, b: fa(ek, 'v').id },
      { k: 'root', row: tl.id, side: 'l' },
      { k: 'negate', row: v.id },
      { k: 'swap', row: v.id },
      { k: 'remove', row: ek.id },
    ];
    for (const a of actions) {
      const before = structuredClone(s);
      apply(s, a, mk);
      expect(s).toEqual(before);
    }
  });

  it('wissen, omdraaien, wortel en minteken', () => {
    let s: Sheet = { rows: [row('v^2 = v0^2 + 2*a*Dx'), row('-a*Dt = v0 - v')] };
    const [tl, neg] = s.rows.map((r) => r.eq);
    s = ok(s, { k: 'root', row: tl.id, side: 'l' });
    expect(shape(s.rows[0].eq)).toBe('v = (v0^2 + 2 a Dx)^0.5');
    s = ok(s, { k: 'negate', row: neg.id });
    expect(shape(s.rows[1].eq)).toBe('a Dt = -v0 + v');
    s = ok(s, { k: 'swap', row: neg.id });
    expect(shape(s.rows[1].eq)).toBe('-v0 + v = a Dt');
    const r = apply(s, { k: 'remove', row: tl.id }, mk);
    expect(!isRefusal(r) && r.sheet.rows.length).toBe(1);
    expect(!isRefusal(r) && r.anim.removedRow).toBe(tl.id);
  });

  it('Reken uit draait om en rekent', () => {
    const s = bootPath();
    expect(shape(last(s).eq)).toBe('m rho^-1 = V');
    const res = compute(s, { m: 100, rho: 1000, g: 9.81 }, 'V');
    expect(shape(res.sheet.rows[0].eq)).toBe('V = m rho^-1');
    expect(res.asked?.row).toBe(s.rows[0].eq.id);
    expect(res.asked?.value).toBeCloseTo(0.1, 12);
    expect(res.results).toEqual([{ row: s.rows[0].eq.id, atom: 'V', value: res.asked!.value }]);
    expect(res.why).toBeNull();
    // Een ander resultaat dan het gevraagde.
    const other = compute({ rows: [row('F_z = m*g', 'fz')] }, { m: 100, g: 9.81 }, 'V');
    expect(other.asked).toBeNull();
    expect(other.results.map((x) => x.atom)).toEqual(['F_z']);
  });

  it('Reken uit zegt waarom niet', () => {
    const boot = { m: 100, rho: 1000, g: 9.81 };
    expect(compute({ rows: [row('F_z = m*g', 'fz')] }, boot, 'V').why).toEqual({ k: 'absent', atom: 'V' });
    expect(compute({ rows: [row('F_A = rho*V*g', 'archimedes')] }, boot, 'V').why).toEqual({ k: 'unknowns', atoms: ['F_A'] });
    expect(compute({ rows: [row('g*h*2 = v^2')] }, { g: 9.81, h: 10 }, 'v').why).toEqual({ k: 'power', atom: 'v' });
    expect(compute({ rows: [row('-a = (v0 - v)/Dt')] }, { v0: 1, v: 5, Dt: 2 }, 'a').why).toEqual({ k: 'minus', atom: 'a' });
    expect(compute({ rows: [row('m = rho*V')] }, boot, 'V').why).toEqual({ k: 'alone', atom: 'V' });
    // De regel met de minste andere onbekenden telt; bij gelijkheid de laatste.
    const two = compute({ rows: [row('F_A = rho*V*g'), row('m = rho*V')] }, boot, 'V');
    expect(two.why).toEqual({ k: 'alone', atom: 'V' });
    const tie = compute({ rows: [row('F_A = rho*V*g'), row('F_z = rho*V')] }, boot, 'V');
    expect(tie.why).toEqual({ k: 'unknowns', atoms: ['F_z'] });
  });
});
