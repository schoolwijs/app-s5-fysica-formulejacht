import { describe, expect, it } from 'vitest';
import { type Drawn, drawProblem, mulberry32 } from '../content/draw';
import { FORMULAS, formula } from '../content/formulas';
import { dimOf } from '../content/symbols';
import { GUIDE, TEMPLATES, template } from '../content/problems';
import { close, evalTerms, holds, type Values } from './evaluate';
import { type Atom, atomsOf, type Eq, isConst, parseEq, shape, type Side } from './expr';
import { type Action, apply, compute, isRefusal, type Sheet } from './sheet';
import { dependsOn, isolate, level, nextAlgebra, shortestRoute, tip, tipAction, tipInput, type Tip } from './tip';

let n = 0;
const mk = () => `u${n++}`;
const empty: Sheet = { rows: [] };
const ALL = [...TEMPLATES, GUIDE];

function ok(sheet: Sheet, a: Action): Sheet {
  const r = apply(sheet, a, mk);
  if (isRefusal(r)) throw new Error(`geweigerd: ${JSON.stringify(r)} bij ${JSON.stringify(a)}`);
  return r.sheet;
}

/** Volg enkel tips tot het juiste antwoord. Geeft de reeks tip-soorten terug. */
function solve(d: Drawn, start: Sheet = empty, max = 40, removeBad = false): Tip[] {
  let sheet = start;
  const input = tipInput(d);
  const seen: Tip[] = [];
  for (let i = 0; i < max; i++) {
    const t = tip(sheet, input);
    seen.push(t);
    if (t.k === 'compute') {
      const res = compute(sheet, d.values, d.t.asked);
      expect(res.asked, `${d.t.id}: Reken uit gaf niets`).not.toBeNull();
      expect(close(res.asked!.value, d.truth[d.t.asked], 0.005), `${d.t.id}: ${res.asked!.value} ≠ ${d.truth[d.t.asked]}`).toBe(true);
      return seen;
    }
    if (removeBad && (t.k === 'wrong' || t.k === 'unneeded' || t.k === 'stuck') && t.row) {
      sheet = ok(sheet, { k: 'remove', row: t.row });
      continue;
    }
    const a = tipAction(t);
    if (!a) throw new Error(`${d.t.id}: geen actie bij tip ${JSON.stringify(t)} op ${sheet.rows.map((r) => shape(r.eq)).join(' | ')}`);
    sheet = ok(sheet, a);
  }
  throw new Error(`${d.t.id}: niet opgelost in ${max} stappen: ${seen.map((t) => t.k).join(', ')}`);
}

describe('de Tip', () => {
  it('isolate vormt elke formule naar elke letter die één keer voorkomt', () => {
    const rnd = mulberry32(11);
    for (const F of FORMULAS) {
      const eq = parseEq(F.src, mk);
      const atoms = atomsOf([...eq.l, ...eq.r]).filter((a) => !isConst(a.atom));
      for (const X of new Set(atoms.map((a) => a.atom))) {
        if (atoms.filter((a) => a.atom === X).length !== 1) continue;
        const iso = isolate(F.src, X, {});
        expect(iso, `${F.id} → ${X}`).not.toBeNull();
        expect(shape(iso!).startsWith(`${X} = `), `${F.id} → ${X}: ${shape(iso!)}`).toBe(true);
        let checked = false;
        for (let tries = 0; tries < 50 && !checked; tries++) {
          const v: Values = {};
          for (const a of atoms) if (a.atom !== X) v[a.atom] = 0.5 + rnd() * 3;
          const x = evalTerms(iso!.r, v);
          if (!Number.isFinite(x)) continue;
          expect(holds(parseEq(F.src, mk), { ...v, [X]: x }), `${F.id} → ${X}`).toBe(true);
          checked = true;
        }
        expect(checked, `${F.id} → ${X}: nooit een eindige waarde`).toBe(true);
      }
    }
  });

  it('isolate weigert een letter die twee keer staat', () => {
    expect(isolate(formula('evrb-x').src, 'Dt', {})).toBeNull();
    expect(isolate(formula('evrb-x').src, 'pi', {})).toBeNull();
  });

  it('nextAlgebra: geostationair klassiek pad', () => {
    const values = { T: 86164, M: 5.97e24, G: 6.67e-11 };
    let sheet: Sheet = { rows: [{ eq: parseEq('G*m*M/r^2 = m*2^2*pi^2*r^2/T^2/r', mk), base: 'fc', plugs: [] }] };
    expect(shape(sheet.rows[0].eq)).toBe('G m M r^-2 = m 2^2 pi^2 r^2 T^-2 r^-1');
    const kinds: string[] = [];
    for (let i = 0; i < 20; i++) {
      const a = nextAlgebra(sheet.rows[0].eq, 'r', values);
      if (a === 'done' || a === null) {
        kinds.push(String(a));
        break;
      }
      kinds.push(a.k === 'root' ? `root(${a.side})` : a.k);
      sheet = ok(sheet, a);
    }
    expect(kinds).toEqual(['combine', 'combine', 'combine', 'moveFactor', 'moveFactor', 'moveFactor', 'root(r)', 'done']);
    expect(shape(sheet.rows[0].eq)).toBe('G^0.333 M^0.333 2^-0.667 pi^-0.667 T^0.667 = r');
  });

  it('nextAlgebra: wegdelen, samennemen, termen en factoren, minteken, macht', () => {
    const v = { v0: 1, v: 2, Dt: 3, g: 9.81, h: 1 };
    const kind = (src: string, target: string) => {
      const a = nextAlgebra(parseEq(src, mk), target, v);
      return a === 'done' || a === null ? a : a.k;
    };
    expect(kind('m*g = rho*V*g', 'V')).toBe('combine'); // ook een gekende letter wegdelen
    expect(kind('V = m/rho', 'V')).toBe('done');
    expect(kind('m/rho = V', 'V')).toBe('done');
    expect(kind('v = v0 + a*Dt', 'a')).toBe('moveTerm');
    expect(kind('v - v0 = a*Dt', 'a')).toBe('moveFactor');
    expect(kind('-a = v0 - v', 'a')).toBe('negate');
    expect(kind('g*h*2 = v^2', 'v')).toBe('root');
    expect(kind('x = a^-1', 'a')).toBe('moveFactor');
    expect(kind('x = r*r', 'r')).toBe('combine');
    expect(kind('x = y', 'a')).toBeNull();
  });

  it('dependsOn', () => {
    const truth = { m: 1000, G: 6.67e-11, M: 5.97e24, r: 7e6, v: Math.sqrt((6.67e-11 * 5.97e24) / 7e6) };
    const e = parseEq('G*m*M/r^2 = m*v^2/r', mk);
    expect(dependsOn(e, 'm', truth)).toBe(false);
    expect(dependsOn(e, 'v', truth)).toBe(true);
  });

  it('tip-reeks voor de boot', () => {
    const d = drawProblem(GUIDE, mulberry32(1));
    const seq = solve(d);
    expect(seq.map((t) => (t.k === 'algebra' ? `algebra(${t.action.k})` : t.k))).toEqual([
      'place', 'plug-card', 'algebra(combine)', 'algebra(moveFactor)', 'compute',
    ]);
    expect(seq[0]).toEqual({ k: 'place', formula: 'archimedes' });
    expect(seq[1]).toMatchObject({ k: 'plug-card', formula: 'fz', hole: 'F_A' });
  });

  it('tip-reeks voor de worp', () => {
    const d = drawProblem(template('worp'), mulberry32(2));
    const seq = solve(d);
    expect(seq.map((t) => t.k)).toEqual(['place', 'helper', 'algebra', 'algebra', 'algebra', 'plug-row', 'compute']);
    expect(seq[0]).toEqual({ k: 'place', formula: 'worp-x' });
    expect(seq[1]).toEqual({ k: 'helper', formula: 'val', atom: 'Dt' });
    expect(seq[5]).toMatchObject({ k: 'plug-row', hole: 'Dt' });
  });

  it('elk sjabloon (ook de boot) × 5 trekkingen wordt opgelost door enkel tips te volgen', () => {
    for (const t of ALL)
      for (let s = 1; s <= 5; s++) solve(drawProblem(t, mulberry32(100 * s + t.id.length)));
  });

  it('het niveau van elk sjabloon klopt', () => {
    for (const t of ALL)
      for (let s = 1; s <= 5; s++) expect(level(tipInput(drawProblem(t, mulberry32(s)))), t.id).toBe(t.level);
  });

  it('elke valkuil is echt fout', () => {
    for (const t of ALL)
      for (const trap of t.traps ?? [])
        for (let s = 1; s <= 5; s++) {
          const d = drawProblem(t, mulberry32(s));
          const F = formula(trap.formula);
          const card = parseEq(F.src, mk);
          if (!trap.hole) {
            expect(holds(card, d.truth), `${t.id}: ${trap.formula}`).toBe(false);
            continue;
          }
          const hole = trap.hole;
          const atoms = atomsOf([...card.l, ...card.r]).filter((a) => !isConst(a.atom));
          const candidates = [...new Set(atoms.map((a) => a.atom))].filter((X) => atoms.filter((a) => a.atom === X).length === 1);
          const wrong = candidates.some((X) => {
            const iso = isolate(F.src, X, d.values);
            if (!iso) return false;
            if (dimOf(X).join() !== dimOf(hole).join()) return false;
            return !close(evalTerms(iso.r, d.truth), d.truth[hole], 0.01);
          });
          expect(wrong, `${t.id}: ${trap.formula} → ${hole}`).toBe(true);
        }
  });

  it('fout, overbodig en doodlopend', () => {
    const kv = drawProblem(template('kist-versnelling'), mulberry32(1));
    let s = ok(empty, { k: 'place', formula: 'newton2' });
    s = ok(s, { k: 'plugCard', formula: 'fz', row: s.rows[0].eq.id, hole: 'F_res' });
    expect(tip(s, tipInput(kv))).toEqual({
      k: 'wrong', row: s.rows[0].eq.id, hasPlugs: true,
      why: 'De zwaartekracht staat loodrecht op de beweging. Ze is hier niet de resulterende kracht.',
    });

    const oa = drawProblem(template('optrekken-a'), mulberry32(1));
    s = ok(empty, { k: 'place', formula: 'erb' });
    expect(tip(s, tipInput(oa))).toEqual({
      k: 'wrong', row: s.rows[0].eq.id, hasPlugs: false,
      why: 'v = Δx/Δt geldt enkel bij een constante snelheid. Hier versnelt het voertuig.',
    });

    const boot = drawProblem(GUIDE, mulberry32(1));
    s = ok(empty, { k: 'place', formula: 'ek' });
    expect(tip(s, tipInput(boot))).toEqual({ k: 'unneeded', row: s.rows[0].eq.id });

    const { F_z: _gone, ...noFz } = boot.truth;
    void _gone;
    s = ok(empty, { k: 'place', formula: 'archimedes' });
    expect(tip(s, { ...tipInput(boot), truth: noFz })).toEqual({ k: 'stuck', row: s.rows[0].eq.id });
    expect(tip(empty, { ...tipInput(boot), truth: { m: 100, rho: 1000, g: 9.81 } })).toEqual({ k: 'stuck', row: '' });
  });

  it('tip na willekeurig spel', () => {
    const ids = ['boot', 'worp', 'kist-versnelling', 'slinger', 'satelliet-T', 'paard-slee', 'optrekken-a', 'geostationair'];
    for (const id of ids)
      for (const seed of [1, 2, 3]) {
        const rnd = mulberry32(seed * 7919);
        const d = drawProblem(template(id), rnd);
        const input = tipInput(d);
        let sheet = empty;
        let done = 0;
        for (let tries = 0; done < 30 && tries < 500; tries++) {
          const a = randomAction(sheet, rnd);
          if (!a) continue;
          const r = apply(sheet, a, mk);
          if (isRefusal(r)) continue;
          sheet = r.sheet;
          done++;
          expect(() => tip(sheet, input), `${id}/${seed} na ${JSON.stringify(a)}`).not.toThrow();
        }
        expect(done).toBe(30);
        solve(d, sheet, 60, true);
      }
  });

  it('tip is snel genoeg', () => {
    const d = drawProblem(template('satelliet-f'), mulberry32(5));
    let s = ok(empty, { k: 'place', formula: 'fc' });
    s = ok(s, { k: 'plugCard', formula: 'gravitatiewet', row: s.rows[0].eq.id, hole: 'F_c' });
    const input = tipInput(d);
    const t0 = performance.now();
    const t = tip(s, input);
    const ms = performance.now() - t0;
    expect(t.k).not.toBe('stuck');
    expect(ms).toBeLessThan(100);
    expect(shortestRoute(s, input)).not.toBeNull();
  });
});


function randomAction(sheet: Sheet, rnd: () => number): Action | null {
  const pick = <T>(xs: T[]): T | undefined => (xs.length ? xs[Math.floor(rnd() * xs.length)] : undefined);
  const kinds = ['place', 'plugCard', 'plugRow', 'moveFactor', 'moveTerm', 'combine', 'root', 'negate', 'swap'] as const;
  const k = sheet.rows.length ? pick([...kinds])! : 'place';
  if (k === 'place') return { k, formula: pick(FORMULAS)!.id };
  const row = pick(sheet.rows)!;
  const eq = row.eq;
  const tops = [...eq.l, ...eq.r];
  const facs = tops.flatMap((t) => t.facs);
  const atoms = facs.filter((f): f is Atom => f.k === 'atom' && !isConst(f.atom));
  switch (k) {
    case 'plugCard': {
      const h = pick(atomsOf(tops).filter((a) => !isConst(a.atom)));
      return h ? { k, formula: pick(FORMULAS)!.id, row: eq.id, hole: h.atom } : null;
    }
    case 'plugRow': {
      const from = pick(sheet.rows)!;
      const h = pick(atomsOf(tops).filter((a) => !isConst(a.atom)));
      return h ? { k, from: from.eq.id, row: eq.id, hole: h.atom } : null;
    }
    case 'moveFactor': {
      const f = pick(facs);
      return f ? { k, row: eq.id, fid: f.id } : null;
    }
    case 'moveTerm': {
      const t = pick(tops);
      return t ? { k, row: eq.id, tid: t.id } : null;
    }
    case 'combine': {
      const a = pick(atoms);
      const b = a && pick(atoms.filter((x) => x.atom === a.atom && x.id !== a.id));
      return a && b ? { k, row: eq.id, a: a.id, b: b.id } : null;
    }
    case 'root':
      return { k, row: eq.id, side: pick(['l', 'r'] as Side[])! };
    case 'negate':
    case 'swap':
      return { k, row: eq.id };
  }
}
