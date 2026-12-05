// Wat er na een opgelost vraagstuk naar Schoolwijs gaat: het bewijs en de mijlpalen.

import type { Theme } from '../content/formulas';
import { plainSymbol, SYMBOLS } from '../content/symbols';
import { fmt } from '../engine/units';

export const MILESTONES = {
  'eerste-oplossing': 'Eerste vraagstuk opgelost',
  'ketting-drie': 'Drie formules aan elkaar zonder hulp',
  'alle-themas': 'Elk gekozen thema zonder hulp',
  'lange-ketting': 'Vier formules aan elkaar zonder hulp',
} as const;
export type MilestoneId = keyof typeof MILESTONES;

export interface ProblemRecord { id: string; theme: Theme; level: number; hints: number; wrong: boolean; startedAt: number }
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
export interface Progress { themes: Theme[]; correctThemes: Theme[]; reached: MilestoneId[] }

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
    skills: [rec.theme],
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
  const themes = new Set([...p.correctThemes, rec.theme]);
  if (correct && p.themes.every((t) => themes.has(t))) earned.push('alle-themas');
  return { correct, answer, milestones: earned.filter((m) => !p.reached.includes(m)) };
}

/** Wat fout of met hulp ging, komt de volgende keer terug; wat zonder hulp lukte, niet meer. */
export function updateAgain(again: string[], id: string, correct: boolean): string[] {
  if (correct) return again.filter((x) => x !== id);
  return again.includes(id) ? again : [...again, id];
}
