import { describe, expect, it } from 'vitest';
import readme from '../../README.md?raw';
import { CATEGORIES, SKILLS } from './formulas';
import { TEMPLATES } from './problems';

const START = '<!-- vraagstukken: begin -->';
const END = '<!-- vraagstukken: einde -->';

/** De tabel in de README: per vaardigheid het aantal vraagstukken op elk niveau. */
function table(): string {
  const count = (skill: string, level?: number) => TEMPLATES.filter((t) => t.theme === skill && (level === undefined || t.level === level)).length;
  const rows = SKILLS.map((s) => {
    const topic = CATEGORIES.find((c) => c.id === s.category)!.label;
    return `| ${topic} | ${s.label} | ${[1, 2, 3, 4].map((l) => count(s.id, l)).join(' | ')} | ${count(s.id)} |`;
  });
  const total = [1, 2, 3, 4].map((l) => TEMPLATES.filter((t) => t.level === l).length).join(' | ');
  return ['| Onderwerp | Vaardigheid | Niveau 1 | Niveau 2 | Niveau 3 | Niveau 4 | Samen |', '| --- | --- | --: | --: | --: | --: | --: |', ...rows, `| **Samen** | | ${total} | **${TEMPLATES.length}** |`].join('\n');
}

describe('README', () => {
  it('de tabel met vraagstukken klopt met src/content/problems.ts (anders: vervang ze door de verwachte tabel)', () => {
    const start = readme.indexOf(START);
    const end = readme.indexOf(END);
    expect(start, START).toBeGreaterThan(-1);
    expect(end, END).toBeGreaterThan(start);
    expect(readme.slice(start + START.length, end).trim()).toBe(table());
  });
});
