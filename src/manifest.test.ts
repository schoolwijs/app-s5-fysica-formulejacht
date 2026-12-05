import { describe, expect, it } from 'vitest';
import manifest from '../public/schoolwijs.json';
import { THEMES } from './content/formulas';
import { MILESTONES } from './game/session';

describe('schoolwijs.json', () => {
  it('heeft een geldige id', () => {
    expect(manifest.id).toMatch(/^[a-z0-9-]{2,40}$/);
  });

  it('de vaardigheden zijn precies de thema\'s, zonder doelen', () => {
    expect(Object.keys(manifest.skills).sort()).toEqual(THEMES.map((t) => t.id).sort());
    for (const s of Object.values(manifest.skills) as { goals: unknown[] }[]) expect(s.goals).toEqual([]);
  });

  it('de mijlpalen zijn precies die van de app, met hetzelfde label', () => {
    expect(manifest.milestones).toEqual(MILESTONES);
  });

  it('kent het fouttype verkeerde-formule', () => {
    expect(manifest.errorTypes).toHaveProperty('verkeerde-formule');
  });

  it('de instellingen: alle thema\'s als opties, 4 tot 12 vraagstukken (standaard 6)', () => {
    const themes = manifest.settings.themes;
    expect(themes.options).toEqual(THEMES.map((t) => ({ value: t.id, label: t.label })));
    expect(themes.default).toEqual(THEMES.map((t) => t.id));
    expect(themes.minItems).toBe(1);
    const c = manifest.settings.count;
    expect([c.min, c.max, c.default]).toEqual([4, 12, 6]);
  });
});
