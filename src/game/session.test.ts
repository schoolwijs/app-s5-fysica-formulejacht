import { describe, expect, it } from 'vitest';
import { MILESTONES, outcome, type ProblemRecord, type Progress, updateAgain } from './session';

const rec = (over: Partial<ProblemRecord> = {}): ProblemRecord => ({
  id: 'fietser', skill: 'beweging', level: 1, hints: 0, wrong: false, startedAt: 1000, ...over,
});
const fresh: Progress = { categories: ['kracht-beweging', 'golven'], correctCategories: [], reached: [] };

describe('sessie', () => {
  it('outcome: correct zonder tip of fout; errorType enkel bij fout; response en expected in Belgische notatie', () => {
    const o = outcome(rec(), 4.1666, 4.1667, 'v', 6000, fresh);
    expect(o.correct).toBe(true);
    expect(o.answer).toEqual({
      item: 'fietser', skills: ['beweging'], correct: true, hints: 0,
      response: 'v = 4,17 m/s', expected: '4,17 m/s', ms: 5000,
    });
    expect('errorType' in o.answer).toBe(false);

    const h = outcome(rec({ hints: 2 }), 4.1666, 4.1667, 'v', 6000, fresh);
    expect(h.correct).toBe(false);
    expect(h.answer.hints).toBe(2);
    expect('errorType' in h.answer).toBe(false);

    const w = outcome(rec({ wrong: true, id: 'boot', skill: 'krachten' }), 0.1, 0.1, 'V', 2000, fresh);
    expect(w.correct).toBe(false);
    expect(w.answer.errorType).toBe('verkeerde-formule');
    expect(w.answer.response).toBe('V = 0,100 m³');
    expect(w.answer.expected).toBe('0,100 m³');

    const big = outcome(rec({ id: 'aarde-maan', skill: 'gravitatie' }), 1.98e20, 1.98e20, 'F_g', 2000, fresh);
    expect(big.answer.response).toBe('F_g = 1,98 × 10²⁰ N');
    const omega = outcome(rec(), 62.83, 62.83, 'omega', 2000, fresh);
    expect(omega.answer.response).toBe('ω = 62,8 rad/s');
  });

  it('mijlpalen', () => {
    expect(outcome(rec({ hints: 1 }), 1, 1, 'v', 0, fresh).milestones).toEqual(['eerste-oplossing']);
    const reached: Progress = { ...fresh, reached: ['eerste-oplossing'] };
    expect(outcome(rec({ level: 3 }), 1, 1, 'v', 0, reached).milestones).toEqual(['ketting-drie']);
    expect(outcome(rec({ level: 4 }), 1, 1, 'v', 0, reached).milestones).toEqual(['ketting-drie', 'lange-ketting']);
    expect(outcome(rec({ level: 4, hints: 1 }), 1, 1, 'v', 0, reached).milestones).toEqual([]);
    // alle-themas pas als elk onderwerp uit de reeks een vraagstuk zonder hulp heeft
    expect(outcome(rec(), 1, 1, 'v', 0, reached).milestones).toEqual([]);
    const half: Progress = { ...reached, correctCategories: ['golven'] };
    expect(outcome(rec(), 1, 1, 'v', 0, half).milestones).toEqual(['alle-themas']);
    expect(outcome(rec({ skill: 'krachten' }), 1, 1, 'v', 0, half).milestones).toEqual(['alle-themas']);
    expect(outcome(rec({ wrong: true }), 1, 1, 'v', 0, half).milestones).toEqual([]);
    expect(outcome(rec({ skill: 'golven' }), 1, 1, 'v', 0, half).milestones).toEqual([]);
    // Eén onderwerp met drie vaardigheden: één vraagstuk zonder hulp volstaat.
    const one: Progress = { categories: ['kracht-beweging'], correctCategories: [], reached: ['eerste-oplossing'] };
    expect(outcome(rec({ skill: 'cirkelbeweging' }), 1, 1, 'v', 0, one).milestones).toEqual(['alle-themas']);
    // nooit een mijlpaal die al in reached zit
    const all: Progress = { ...half, reached: ['eerste-oplossing', 'alle-themas', 'ketting-drie', 'lange-ketting'] };
    expect(outcome(rec({ level: 4 }), 1, 1, 'v', 0, all).milestones).toEqual([]);
    expect(Object.keys(MILESTONES)).toEqual(['eerste-oplossing', 'ketting-drie', 'alle-themas', 'lange-ketting']);
    expect(MILESTONES['alle-themas']).toBe('Elk gekozen onderwerp zonder hulp');
  });

  it('de boot (?t=boot) heeft geen vaardigheid: geen fout, en geen mijlpaal voor de onderwerpen', () => {
    const boot = rec({ id: 'boot', skill: 'drijven' as never });
    const one: Progress = { categories: [], correctCategories: [], reached: ['eerste-oplossing'] };
    expect(() => outcome(boot, 0.1, 0.1, 'V', 0, one)).not.toThrow();
    expect(outcome(boot, 0.1, 0.1, 'V', 0, one).milestones).toEqual([]);
  });

  it('updateAgain', () => {
    let again = updateAgain([], 'slee', false);
    expect(again).toEqual(['slee']);
    again = updateAgain(again, 'slee', false);
    expect(again).toEqual(['slee']);
    again = updateAgain(again, 'kar', false);
    expect(updateAgain(again, 'slee', true)).toEqual(['kar']);
    expect(updateAgain(['kar'], 'slee', true)).toEqual(['kar']);
  });
});
