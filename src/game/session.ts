// Wat er na een opgelost vraagstuk naar Schoolwijs gaat: het bewijs en de mijlpalen.

import { type CategoryId, SKILLS, type SkillId } from '../content/formulas';
import { plainSymbol, SYMBOLS } from '../content/symbols';
import { fmt } from '../engine/units';

export const MILESTONES = {
  'eerste-oplossing': 'Eerste vraagstuk opgelost',
  'ketting-drie': 'Drie formules aan elkaar zonder hulp',
  'alle-themas': 'Elk gekozen onderwerp zonder hulp',
  'lange-ketting': 'Vier formules aan elkaar zonder hulp',
} as const;
export type MilestoneId = keyof typeof MILESTONES;

export interface ProblemRecord { id: string; skill: SkillId; level: number; hints: number; wrong: boolean; startedAt: number }
export interface AnswerInput {
  item: string;
  skills: string[];
  correct: boolean;
  hints: number;
  response: string;
  expected: string;
  ms: number;
  errorType?: 'verkeerde-formule';
}
/** `categories`: de onderwerpen die in de reeks zitten; `correctCategories`: die met een vraagstuk zonder hulp. */
export interface Progress { categories: CategoryId[]; correctCategories: CategoryId[]; reached: MilestoneId[] }

const withUnit = (x: number, asked: string) => {
  const unit = SYMBOLS[asked]?.unit ?? '';
  return fmt(x) + (unit ? ' ' + unit : '');
};

export function outcome(
  rec: ProblemRecord, value: number, truth: number, asked: string, now: number, p: Progress,
): { correct: boolean; answer: AnswerInput; milestones: MilestoneId[] } {
  const correct = rec.hints === 0 && !rec.wrong;
  const answer: AnswerInput = {
    item: rec.id,
    skills: [rec.skill],
    correct,
    hints: rec.hints,
    response: `${plainSymbol(asked)} = ${withUnit(value, asked)}`,
    expected: withUnit(truth, asked),
    ms: now - rec.startedAt,
  };
  if (rec.wrong) answer.errorType = 'verkeerde-formule';

  const earned: MilestoneId[] = ['eerste-oplossing'];
  if (correct && rec.level >= 3) earned.push('ketting-drie');
  if (correct && rec.level >= 4) earned.push('lange-ketting');
  // De boot (?t=boot) heeft geen vaardigheid en dus geen onderwerp.
  const cat = SKILLS.find((s) => s.id === rec.skill)?.category;
  const done = new Set([...p.correctCategories, cat]);
  if (correct && cat && p.categories.every((c) => done.has(c))) earned.push('alle-themas');
  return { correct, answer, milestones: earned.filter((m) => !p.reached.includes(m)) };
}

/** Wat fout of met hulp ging, komt de volgende keer terug; wat zonder hulp lukte, niet meer. */
export function updateAgain(again: string[], id: string, correct: boolean): string[] {
  if (correct) return again.filter((x) => x !== id);
  return again.includes(id) ? again : [...again, id];
}
