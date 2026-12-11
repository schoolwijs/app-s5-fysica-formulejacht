import { describe, expect, it } from 'vitest';
import { atomsOf, type Eq, parseEq } from './engine/expr';
import { tipText } from './texts';

let n = 0;
const mk = () => `t${n++}`;
const ids = (eq: Eq, atom: string) => atomsOf([...eq.l, ...eq.r]).filter((a) => a.atom === atom).map((a) => a.id);
const none = () => undefined;

describe('tipText', () => {
  it('formules zetten en inpluggen', () => {
    expect(tipText({ k: 'place', formula: 'archimedes' }, none)).toBe('Zet Archimedeskracht op het blad.');
    expect(tipText({ k: 'plug-card', formula: 'fz', row: 'x', hole: 'F_A' }, none)).toBe('Sleep Zwaartekracht op het gat F_A.');
    expect(tipText({ k: 'plug-row', from: 'y', row: 'x', hole: 'Dt' }, none)).toBe('Sleep deze formule aan ⠿ op het gat Δt.');
    expect(tipText({ k: 'helper', formula: 'gveld', atom: 'M' }, none)).toBe('Zet Gravitatieveld van een hemellichaam op het blad. Vorm deze formule om tot M = …');
  });

  it('algebra: het woord hangt af van de actie', () => {
    const boot = parseEq('m*g = rho*V*g', mk);
    const [g1, g2] = ids(boot, 'g');
    const at = (eq: Eq) => (row: string) => (row === eq.id ? eq : undefined);
    expect(tipText({ k: 'algebra', row: boot.id, action: { k: 'combine', row: boot.id, a: g1, b: g2 } }, at(boot))).toBe(
      'g staat aan beide kanten: sleep g op g.',
    );
    const ac = parseEq('a_c = v^2/r*r', mk);
    const [r1, r2] = ids(ac, 'r');
    expect(tipText({ k: 'algebra', row: ac.id, action: { k: 'combine', row: ac.id, a: r1, b: r2 } }, at(ac))).toBe(
      'r staat twee keer in dezelfde term: sleep r op r.',
    );
    expect(tipText({ k: 'algebra', row: boot.id, action: { k: 'moveFactor', row: boot.id, fid: ids(boot, 'rho')[0] } }, at(boot))).toBe(
      'Breng ρ naar de andere kant van het =.',
    );
    const grp = parseEq('(v - v0)/Dt = a', mk);
    const gid = grp.l[0].facs.find((f) => f.k === 'group')!.id;
    expect(tipText({ k: 'algebra', row: grp.id, action: { k: 'moveFactor', row: grp.id, fid: gid } }, at(grp))).toBe(
      'Breng de haakjes naar de andere kant van het =.',
    );
    const tl = parseEq('v^2 = v0^2 + 2*a*Dx', mk);
    expect(tipText({ k: 'algebra', row: tl.id, action: { k: 'moveTerm', row: tl.id, tid: tl.r[1].id } }, at(tl))).toBe(
      'Breng de term met a naar de andere kant van het =.',
    );
    expect(tipText({ k: 'algebra', row: tl.id, action: { k: 'root', row: tl.id, side: 'l' } }, at(tl))).toBe(
      'Sleep de macht van v naar de andere kant.',
    );
    expect(tipText({ k: 'algebra', row: tl.id, action: { k: 'negate', row: tl.id } }, at(tl))).toBe('Sleep het minteken naar de andere kant.');
  });

  it('rekenen, fout, overbodig en doodlopend', () => {
    expect(tipText({ k: 'compute' }, none)).toBe('Druk op Reken uit.');
    expect(tipText({ k: 'wrong', row: 'x', why: 'Uitleg.', undo: true }, none)).toBe('Uitleg. Zet die stap terug met Stap terug.');
    expect(tipText({ k: 'wrong', row: 'x', why: null, undo: false }, none)).toBe(
      'Deze formule klopt niet in deze situatie. Wis ze: sleep ze van het blad.',
    );
    expect(tipText({ k: 'unneeded', row: 'x' }, none)).toBe('Deze formule heb je hier niet nodig. Wis ze: sleep ze van het blad.');
    expect(tipText({ k: 'stuck', row: 'x', undo: true }, none)).toBe('Deze weg loopt dood. Zet een stap terug met Stap terug.');
    expect(tipText({ k: 'stuck', row: 'x', undo: false }, none)).toBe('Deze weg loopt dood. Wis ze: sleep ze van het blad.');
  });
});
