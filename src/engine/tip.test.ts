import { describe, expect, it } from 'vitest';
import { type Drawn, drawProblem, mulberry32 } from '../content/draw';
import { CATEGORIES, FORMULAS, formula, formulasFor } from '../content/formulas';
import { dimOf } from '../content/symbols';
import { GUIDE, TEMPLATES, formulasOf, template } from '../content/problems';
import { close, evalTerms, holds, type Values } from './evaluate';
import { type Atom, atomsOf, type Eq, isConst, parseEq, shape, type Side } from './expr';
import { type Action, apply, compute, isRefusal, type Sheet } from './sheet';
import { dependsOn, isolate, level, nextAlgebra, shortestRoute, solution, tip, tipAction, tipInput, type TipInput, type Tip } from './tip';

let n = 0;
const mk = () => `u${n++}`;
const empty: Sheet = { rows: [] };
const ALL = [...TEMPLATES, GUIDE];
/** De Tip met de formules die de leerling bij dit sjabloon minstens ziet: die van zijn onderwerp. */
const inp = (d: Drawn): TipInput => tipInput(d, formulasOf(d.t));

function ok(sheet: Sheet, a: Action): Sheet {
  const r = apply(sheet, a, mk);
  if (isRefusal(r)) throw new Error(`geweigerd: ${JSON.stringify(r)} bij ${JSON.stringify(a)}`);
  return r.sheet;
}

/** Volg enkel tips tot het juiste antwoord. Geeft de reeks tip-soorten terug. */
function solve(d: Drawn, start: Sheet = empty, max = 40, removeBad = false): Tip[] {
  let sheet = start;
  const input = inp(d);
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

/**
 * Volg de tips zoals een leerling in de UI: Stap terug waar de tip dat zegt (de historie gaat terug),
 * wissen waar hij "Wis ze" zegt, en anders de aangewezen stap. Geeft null als het juiste antwoord er komt,
 * anders wat er misging (bv. een lus).
 */
function follow(d: Drawn, start: Sheet, hist: Sheet[], max = 60): string | null {
  const input = inp(d);
  let sheet = start;
  const history = hist.slice();
  const log: string[] = [];
  for (let i = 0; i < max; i++) {
    const t = tip(sheet, input, history.at(-1));
    log.push(t.k + ('undo' in t && t.undo ? '(terug)' : ''));
    if (t.k === 'compute') {
      const res = compute(sheet, d.values, d.t.asked);
      if (!res.asked || !close(res.asked.value, d.truth[d.t.asked], 0.005)) return `fout antwoord op ${sheet.rows.map((r) => shape(r.eq)).join(' | ')}`;
      return null;
    }
    if ((t.k === 'wrong' || t.k === 'stuck') && t.undo) {
      const prev = history.pop();
      if (!prev) return 'Stap terug zonder stap: ' + log.join(' > ');
      sheet = prev;
      continue;
    }
    const a: Action | null = t.k === 'wrong' || t.k === 'unneeded' || t.k === 'stuck' ? { k: 'remove', row: t.row } : tipAction(t);
    if (!a) return 'geen actie bij ' + JSON.stringify(t);
    const r = apply(sheet, a, mk);
    if (isRefusal(r)) return 'geweigerd: ' + JSON.stringify(t);
    history.push(sheet);
    sheet = r.sheet;
  }
  return 'niet opgelost: ' + log.slice(0, 12).join(' > ');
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

  it('solution: het blad van de tips geeft bij Reken uit het juiste antwoord (Verkennen: Opgelost)', () => {
    for (const t of ALL) {
      const d = drawProblem(t, mulberry32(t.id.length));
      const done = solution(empty, inp(d), mk);
      expect(done, t.id).not.toBeNull();
      const res = compute(done!, d.values, t.asked);
      expect(close(res.asked!.value, d.truth[t.asked], 0.005), t.id).toBe(true);
    }
    // Een regel die er niet hoort: de tip zegt ze te wissen, en dat doet solution niet zelf.
    const d = drawProblem(template('fietser'), mulberry32(1));
    expect(solution(ok(empty, { k: 'place', formula: 'fz' }), inp(d), mk)).toBeNull();
  });

  it('het niveau van elk sjabloon klopt', () => {
    for (const t of ALL)
      for (let s = 1; s <= 5; s++) expect(level(inp(drawProblem(t, mulberry32(s)))), t.id).toBe(t.level);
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
    const placed = ok(empty, { k: 'place', formula: 'newton2' });
    let s = ok(placed, { k: 'plugCard', formula: 'fz', row: placed.rows[0].eq.id, hole: 'F_res' });
    const why = 'De zwaartekracht staat loodrecht op de beweging. Ze is hier niet de resulterende kracht.';
    // De laatste stap was de foute plug: Stap terug helpt.
    expect(tip(s, inp(kv), placed)).toEqual({ k: 'wrong', row: s.rows[0].eq.id, undo: true, why });
    // Na de foute plug kwam nog een andere regel: Stap terug zou die wissen, dus de Tip zegt de foute te wissen.
    const later = ok(s, { k: 'place', formula: 'wrijving' });
    expect(tip(later, inp(kv), s)).toEqual({ k: 'wrong', row: s.rows[0].eq.id, undo: false, why });

    const oa = drawProblem(template('optrekken-a'), mulberry32(1));
    s = ok(empty, { k: 'place', formula: 'erb' });
    expect(tip(s, inp(oa))).toEqual({
      k: 'wrong', row: s.rows[0].eq.id, undo: false,
      why: 'v = Δx/Δt geldt enkel bij een constante snelheid. Hier versnelt het voertuig.',
    });

    const boot = drawProblem(GUIDE, mulberry32(1));
    s = ok(empty, { k: 'place', formula: 'ek' });
    expect(tip(s, inp(boot))).toEqual({ k: 'unneeded', row: s.rows[0].eq.id });

    const { F_z: _gone, ...noFz } = boot.truth;
    void _gone;
    s = ok(empty, { k: 'place', formula: 'archimedes' });
    expect(tip(s, { ...inp(boot), truth: noFz }, empty)).toEqual({ k: 'stuck', row: s.rows[0].eq.id, undo: true });
    expect(tip(s, { ...inp(boot), truth: noFz })).toEqual({ k: 'stuck', row: s.rows[0].eq.id, undo: false });
    expect(tip(empty, { ...inp(boot), truth: { m: 100, rho: 1000, g: 9.81 } })).toEqual({ k: 'stuck', row: '', undo: false });
  });

  it('tip na willekeurig spel', () => {
    const ids = ['boot', 'worp', 'kist-versnelling', 'slinger', 'satelliet-T', 'paard-slee', 'optrekken-a', 'geostationair', 'massaspectrometer', 'platen', 'waterstof-T', 'inductie', 'transformator', 'touwgolf', 'zon'];
    for (const id of ids)
      for (const seed of [1, 2, 3]) {
        const rnd = mulberry32(seed * 7919);
        const d = drawProblem(template(id), rnd);
        const input = inp(d);
        let sheet = empty;
        const history: Sheet[] = [];
        let done = 0;
        for (let tries = 0; done < 30 && tries < 500; tries++) {
          const a = randomAction(sheet, rnd);
          if (!a) continue;
          const r = apply(sheet, a, mk);
          if (isRefusal(r)) continue;
          history.push(sheet);
          sheet = r.sheet;
          done++;
          expect(() => tip(sheet, input), `${id}/${seed} na ${JSON.stringify(a)}`).not.toThrow();
        }
        expect(done).toBe(30);
        expect(follow(d, sheet, history), `${id}/${seed}`).toBeNull();
      }
  });

  it('vanaf elke juiste start van één of twee stappen leidt de tip naar de oplossing (zonder lus)', () => {
    const fails: string[] = [];
    for (const t of ALL) {
      const d = drawProblem(t, mulberry32(4242));
      type S = { sheet: Sheet; hist: Sheet[]; path: string };
      let level: S[] = [{ sheet: empty, hist: [], path: '' }];
      for (let depth = 1; depth <= 2; depth++) {
        const next: S[] = [];
        for (const s of level) {
          const acts: Action[] = [];
          for (const id of formulasOf(t)) {
            acts.push({ k: 'place', formula: id });
            for (const row of s.sheet.rows)
              for (const hole of new Set(atomsOf([...row.eq.l, ...row.eq.r]).map((x) => x.atom)))
                if (!isConst(hole) && !(hole in d.values)) acts.push({ k: 'plugCard', formula: id, row: row.eq.id, hole });
          }
          for (const a of acts) {
            const r = apply(s.sheet, a, mk);
            if (isRefusal(r) || !r.sheet.rows.every((x) => holds(x.eq, d.truth) === true)) continue;
            const ns: S = { sheet: r.sheet, hist: [...s.hist, s.sheet], path: `${s.path} > ${a.k} ${'formula' in a ? a.formula : ''}${'hole' in a ? '→' + a.hole : ''}` };
            const res = follow(d, ns.sheet, ns.hist);
            if (res) fails.push(`${t.id}${ns.path}: ${res}`);
            next.push(ns);
          }
        }
        level = next;
      }
    }
    expect(fails.slice(0, 8)).toEqual([]);
  });

  it('een overbodige regel boven een foute: de tip draait niet rond', () => {
    const d = drawProblem(template('kist-resultante'), mulberry32(1));
    const s1 = ok(empty, { k: 'place', formula: 'arbeid' });
    const s2 = ok(s1, { k: 'place', formula: 'newton2' });
    const s3 = ok(s2, { k: 'plugCard', formula: 'wrijving', row: s2.rows[1].eq.id, hole: 'F_res' });
    expect(follow(d, s3, [empty, s1, s2])).toBeNull();
  });

  it('de Tip gebruikt enkel de zichtbare formules', () => {
    const d = drawProblem(template('kar'), mulberry32(1));
    expect(level(tipInput(d, ['newton2']))).toBe(1);
    expect(level(tipInput(d, ['fz', 'erb']))).toBeNull();
    expect(tip(empty, tipInput(d, ['fz', 'erb']))).toEqual({ k: 'stuck', row: '', undo: false });
    // Zonder de centripetale versnelling neemt de satelliet een andere weg, even lang.
    const sat = drawProblem(template('satelliet-v'), mulberry32(1));
    const without = formulasOf(sat.t).filter((x) => x !== 'ac');
    const r = shortestRoute(empty, tipInput(sat, without))!;
    const used = ['formula' in r.from ? r.from.formula : '', ...r.steps.map((x) => x.formula)];
    expect(used).not.toContain('ac');
    expect(used.length).toBe(2);
    // Over alle sjablonen: de kortste weg gebruikt enkel formules van het eigen onderwerp.
    for (const t of ALL) {
      const route = shortestRoute(empty, inp(drawProblem(t, mulberry32(3))))!;
      for (const id of ['formula' in route.from ? route.from.formula : '', ...route.steps.map((x) => x.formula)])
        expect(formulasOf(t), `${t.id}: ${id}`).toContain(id);
    }
  });

  it('een juiste regel met Newton of de hoeksnelheid is nooit "niet nodig" (Bohr, lading in een magneetveld)', () => {
    const all = formulasFor(CATEGORIES.map((c) => c.id));
    const bad = (t: Tip) => t.k === 'unneeded' || t.k === 'wrong' || t.k === 'stuck';
    // Waterstof: F_res = m·a, met de wet van Coulomb in F_res.
    const w = drawProblem(template('waterstof'), mulberry32(1));
    let s = ok(empty, { k: 'place', formula: 'newton2' });
    s = ok(s, { k: 'plugCard', formula: 'coulomb', row: s.rows[0].eq.id, hole: 'F_res' });
    expect(bad(tip(s, tipInput(w, all))), JSON.stringify(tip(s, tipInput(w, all)))).toBe(false);
    // Waterstof, één omloop: F_c = m·v²/r met Coulomb, dan v = ω·r.
    const wt = drawProblem(template('waterstof-T'), mulberry32(1));
    s = ok(empty, { k: 'place', formula: 'fc' });
    s = ok(s, { k: 'plugCard', formula: 'coulomb', row: s.rows[0].eq.id, hole: 'F_c' });
    s = ok(s, { k: 'plugCard', formula: 'v-omega', row: s.rows[0].eq.id, hole: 'v' });
    expect(bad(tip(s, tipInput(wt, all))), JSON.stringify(tip(s, tipInput(wt, all)))).toBe(false);
    // Proton in een magneetveld: F_res = m·a met de lorentzkracht in F_res.
    const p = drawProblem(template('proton-cirkel'), mulberry32(1));
    s = ok(empty, { k: 'place', formula: 'newton2' });
    s = ok(s, { k: 'plugCard', formula: 'lorentz-lading', row: s.rows[0].eq.id, hole: 'F_res' });
    expect(bad(tip(s, tipInput(p, all))), JSON.stringify(tip(s, tipInput(p, all)))).toBe(false);
    // Proton: één omloop (T) hoort ook bij de situatie.
    expect(p.truth.T).toBeCloseTo((2 * Math.PI * p.truth.r) / p.values.v, 12);
  });

  it('met alle onderwerpen gekozen is elk vraagstuk even lang als met enkel zijn eigen onderwerp', () => {
    const all = formulasFor(CATEGORIES.map((c) => c.id), ['archimedes']);
    for (const t of ALL) {
      const d = drawProblem(t, mulberry32(8));
      expect(level(tipInput(d, all)), t.id).toBe(level(inp(d)));
    }
  });

  it('tip is snel genoeg', () => {
    const d = drawProblem(template('satelliet-f'), mulberry32(5));
    let s = ok(empty, { k: 'place', formula: 'fc' });
    s = ok(s, { k: 'plugCard', formula: 'gravitatiewet', row: s.rows[0].eq.id, hole: 'F_c' });
    const input = inp(d);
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
