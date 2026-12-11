// Verkennen (llms.txt, "Verkennen"): een leerkracht die de app probeert, springt meteen naar een vaardigheid,
// een niveau en wat de app toont. Hier staat wat er te kiezen valt en welk sjabloon bij een keuze hoort;
// main.ts springt erheen. De vaardigheden en niveaus komen uit de inhoud, zodat een nieuwe vaardigheid of een
// nieuw sjabloon vanzelf in Verkennen staat.

import { SKILLS, type Skill, type SkillId } from '../content/formulas';
import { type Template, TEMPLATES } from '../content/problems';
import type { ExploreChoice, ExploreDimension, ExploreOffer, ExploreValue } from '../sw';
import { EXPLORE } from '../texts';

/** Wat de app toont: het uitgewerkte voorbeeld, een vraagstuk, dat vraagstuk met de Tip, of opgelost (na een juist Reken uit). */
export type Toon = keyof typeof EXPLORE.show;
export const TOON = Object.keys(EXPLORE.show) as Toon[];

/**
 * Wat er nu op het scherm staat; leeg op het keuzescherm. Bij het voorbeeld blijven de vaardigheid en het niveau
 * staan, zodat "Vraagstuk" daarna terugkeert naar wat de leerkracht koos.
 */
export interface Now { skill?: SkillId; level?: number; toon?: Toon }

/** Wat de leerkracht koos, aangevuld met wat er nu staat. */
export interface Pick { skill: SkillId; level: number; toon: Toon }

/** De sjablonen van de reeks: zonder het voorbeeld (de boot heeft geen vaardigheid). */
const inSeries = (): Template[] => TEMPLATES.filter((t) => t.theme !== 'drijven');

/** De vaardigheden met minstens één sjabloon: een vaardigheid zonder vraagstuk kun je niet tonen. */
export const exploreSkills = (): Skill[] => SKILLS.filter((s) => inSeries().some((t) => t.theme === s.id));

/** De niveaus die er zijn, oplopend. */
export const exploreLevels = (): number[] => [...new Set(inSeries().map((t) => t.level as number))].sort((a, b) => a - b);

/** Het niveau van deze vaardigheid dat het dichtst bij `level` ligt; bij gelijke afstand het laagste. */
export function levelFor(skill: SkillId, level: number): number {
  const have = [...new Set(inSeries().filter((t) => t.theme === skill).map((t) => t.level as number))].sort((a, b) => a - b);
  let best = have[0];
  for (const l of have) if (Math.abs(l - level) < Math.abs(best - level)) best = l;
  return best;
}

/** De sjablonen bij een keuze: die vaardigheid, op het dichtste niveau dat bestaat. */
export function templatesFor(skill: SkillId, level: number): Template[] {
  const at = levelFor(skill, level);
  return inSeries().filter((t) => t.theme === skill && t.level === at);
}

/**
 * Een sjabloon bij een keuze. "Ander vraagstuk" geeft `avoid` mee: dan een ander sjabloon als er meer zijn,
 * anders hetzelfde (met nieuwe getallen).
 */
export function templateFor(skill: SkillId, level: number, rnd: () => number, avoid?: string): Template {
  const all = templatesFor(skill, level);
  const others = all.filter((t) => t.id !== avoid);
  const from = others.length ? others : all;
  return from[Math.floor(rnd() * from.length)];
}

/** Het aanbod voor Verkennen, met in `value` wat de app nu toont. */
export function exploreOffer(now: Now): ExploreOffer {
  const dim = (id: string, label: string, options: ExploreDimension['options'], value?: ExploreValue): ExploreDimension =>
    value === undefined ? { id, label, options } : { id, label, options, value };
  return {
    dimensions: [
      dim('skill', EXPLORE.skill, exploreSkills().map((s) => ({ value: s.id, label: s.label })), now.skill),
      dim('niveau', EXPLORE.level, exploreLevels().map((n) => ({ value: n, label: String(n) })), now.level),
      dim('toon', EXPLORE.shows, TOON.map((t) => ({ value: t, label: EXPLORE.show[t] })), now.toon),
    ],
    again: EXPLORE.again,
  };
}

/**
 * De keuze van de leerkracht. Een ontbrekende of onbekende waarde houdt wat er nu staat (of de eerste optie):
 * de speler stuurt elke dimensie mee, maar een fout in de speler mag de app niet stoppen.
 */
export function readChoice(c: ExploreChoice, now: Now): Pick {
  const skills = exploreSkills();
  const skill = skills.find((s) => s.id === c.values.skill)?.id ?? now.skill ?? skills[0].id;
  const n = Number(c.values.niveau);
  const level = Number.isFinite(n) ? n : (now.level ?? exploreLevels()[0]);
  const toon = TOON.find((t) => t === c.values.toon) ?? now.toon ?? 'vraagstuk';
  return { skill, level, toon };
}
