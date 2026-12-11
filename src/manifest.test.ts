import { describe, expect, it } from 'vitest';
import manifest from '../public/schoolwijs.json';
import { CATEGORIES, SKILLS } from './content/formulas';
import { MILESTONES } from './game/session';

describe('schoolwijs.json', () => {
  it('heeft een geldige id en titel', () => {
    expect(manifest.id).toMatch(/^[a-z0-9-]{2,40}$/);
    expect(manifest.id).toBe('formulejacht-fysica');
    expect(manifest.title).toBe('Formulejacht: fysica');
  });

  it('de summary is hoogstens 160 tekens (de upload weigert langer) en noemt de zes onderwerpen', () => {
    expect([...manifest.summary].length).toBeLessThanOrEqual(160);
    for (const c of CATEGORIES) expect(manifest.summary.toLowerCase()).toContain(c.label.toLowerCase());
  });

  it('de vaardigheden zijn precies die van de app, met dezelfde doelen; de labels hebben geen code meer', () => {
    expect(Object.keys(manifest.skills)).toEqual(SKILLS.map((t) => t.id));
    const skills = manifest.skills as Record<string, { label: string; goals: string[] }>;
    for (const sk of SKILLS) {
      expect(skills[sk.id].goals, sk.id).toEqual(sk.goals);
      expect(skills[sk.id].label, sk.id).not.toMatch(/\d\d\.\d\d/);
      expect([...skills[sk.id].label].length, sk.id).toBeLessThanOrEqual(80);
      for (const g of sk.goals) expect(g, sk.id).toMatch(/^so3:(11-01-\d\d|doorstroom-06-36)$/);
    }
  });

  it('de mijlpalen zijn precies die van de app, met hetzelfde label', () => {
    expect(manifest.milestones).toEqual(MILESTONES);
  });

  it('kent het fouttype verkeerde-formule', () => {
    expect(manifest.errorTypes).toHaveProperty('verkeerde-formule');
  });

  it('de instellingen: de onderwerpen als opties (standaard alle), 4 tot 12 vraagstukken (standaard 6)', () => {
    const themes = manifest.settings.themes;
    expect(themes.type).toBe('multi');
    expect(themes.label).toBe('Welke onderwerpen?');
    expect(themes.options).toEqual(CATEGORIES.map((c) => ({ value: c.id, label: c.label })));
    expect(themes.default).toEqual(CATEGORIES.map((c) => c.id));
    expect(themes.minItems).toBe(1);
    const c = manifest.settings.count;
    expect([c.min, c.max, c.default]).toEqual([4, 12, 6]);
  });
});
