// De vaste formulelijst: bij elk vraagstuk dezelfde, zoals een formularium.
// Er zijn geen situatieformules (F_A = F_z …): een formule mag op elk gat met dezelfde eenheid.
// Of die gelijkstelling hier geldt, is het oordeel van de leerling.

/** Een vaardigheid: waarvoor bewijs gaat (`evidence.skills`). */
export type SkillId = 'beweging' | 'krachten' | 'cirkelbeweging' | 'gravitatie' | 'energie' | 'coulomb' | 'elektromagnetisme' | 'golven';
/** @deprecated oude naam van SkillId */
export type Theme = SkillId;

/** Een onderwerp: wat de leerling of de leerkracht kiest. */
export type CategoryId = 'kracht-beweging' | 'gravitatie' | 'energie' | 'coulomb' | 'elektromagnetisme' | 'golven';

export interface Skill { id: SkillId; label: string; category: CategoryId; code?: string }

// Enkel de vaardigheden uit de eindtermen krijgen een code: llms.txt zegt "verzin geen codes".
export const SKILLS: Skill[] = [
  { id: 'beweging', label: 'Beweging', category: 'kracht-beweging', code: '11.01.07' },
  { id: 'krachten', label: 'Krachten', category: 'kracht-beweging', code: '11.01.06' },
  { id: 'cirkelbeweging', label: 'Cirkelbeweging', category: 'kracht-beweging', code: '11.01.08' },
  { id: 'gravitatie', label: 'Gravitatie', category: 'gravitatie', code: '11.01.13' },
  { id: 'energie', label: 'Energie', category: 'energie', code: '11.01.03' },
  { id: 'coulomb', label: 'Coulomb', category: 'coulomb' },
  { id: 'elektromagnetisme', label: 'Elektromagnetisme', category: 'elektromagnetisme' },
  { id: 'golven', label: 'Golven', category: 'golven' },
];

export interface Category {
  id: CategoryId;
  label: string;
  /** Korte omschrijving op het keuzescherm. */
  about: string;
  /** Formules van andere onderwerpen die de vraagstukken van dit onderwerp nodig hebben. */
  borrow: string[];
}

export const CATEGORIES: Category[] = [
  { id: 'kracht-beweging', label: 'Kracht en beweging', about: 'ERB, EVRB, vrije val, worp, ECB, Newton', borrow: [] },
  { id: 'gravitatie', label: 'Gravitatie', about: 'gravitatiewet, satellieten', borrow: ['baansnelheid', 'hoeksnelheid', 'v-omega', 'ac', 'fc', 'frequentie', 'fz'] },
  { id: 'energie', label: 'Energie', about: 'arbeid, energie, vermogen, E\u00a0=\u00a0m·c²', borrow: ['fz', 'wrijving'] },
  { id: 'coulomb', label: 'Coulomb', about: 'ladingen, elektrisch veld, spanning', borrow: ['newton2', 'ek', 'fc', 'baansnelheid'] },
  { id: 'elektromagnetisme', label: 'Elektromagnetisme', about: 'magneetveld, lorentzkracht, inductie', borrow: ['fc', 'ek', 'wqu'] },
  { id: 'golven', label: 'Golven', about: 'golflengte, frequentie, v\u00a0=\u00a0λ·f', borrow: ['frequentie', 'erb'] },
];

/** @deprecated de vaardigheden; weg zodra reeks en SDK met onderwerpen werken */
export const THEMES = SKILLS.filter((x) => x.code) as (Skill & { code: string })[];

export interface Formula {
  id: string;
  name: string;
  group: SkillId | 'drijven';
  src: string;
}

const f = (group: Formula['group'], id: string, name: string, src: string): Formula => ({ id, name, group, src });

export const FORMULAS: Formula[] = [
  f('beweging', 'erb', 'Eenparige beweging', 'v = Dx/Dt'),
  f('beweging', 'evrb-v', 'Snelheid bij EVRB', 'v = v0 + a*Dt'),
  f('beweging', 'evrb-x', 'Verplaatsing bij EVRB', 'Dx = v0*Dt + a*Dt^2/2'),
  f('beweging', 'evrb-tijdloos', 'Tijdloze formule', 'v^2 = v0^2 + 2*a*Dx'),
  f('beweging', 'worp-x', 'Horizontale worp', 'Dx = v0*Dt'),
  f('beweging', 'val', 'Vrije val', 'h = g*Dt^2/2'),
  f('krachten', 'newton2', 'Tweede wet van Newton', 'F_res = m*a'),
  f('krachten', 'fz', 'Zwaartekracht', 'F_z = m*g'),
  f('krachten', 'wrijving', 'Wrijvingskracht', 'F_w = mu*F_N'),
  f('krachten', 'resultante', 'Resulterende kracht', 'F_res = F_m - F_w'),
  f('krachten', 'hooke', 'Wet van Hooke', 'F_v = k*u'),
  f('cirkelbeweging', 'baansnelheid', 'Baansnelheid', 'v = 2*pi*r/T'),
  f('cirkelbeweging', 'hoeksnelheid', 'Hoeksnelheid', 'omega = 2*pi/T'),
  f('cirkelbeweging', 'v-omega', 'Baan- en hoeksnelheid', 'v = omega*r'),
  f('cirkelbeweging', 'ac', 'Centripetale versnelling', 'a_c = v^2/r'),
  f('cirkelbeweging', 'fc', 'Centripetale kracht', 'F_c = m*v^2/r'),
  f('cirkelbeweging', 'frequentie', 'Frequentie', 'f = 1/T'),
  f('gravitatie', 'gravitatiewet', 'Gravitatiewet', 'F_g = G*m*M/r^2'),
  f('gravitatie', 'gveld', 'Gravitatieveld', 'g = G*M/r^2'),
  f('energie', 'ek', 'Kinetische energie', 'E_k = m*v^2/2'),
  f('energie', 'ep', 'Potentiële energie', 'E_p = m*g*h'),
  f('energie', 'eel', 'Elastische energie', 'E_el = k*u^2/2'),
  f('energie', 'arbeid', 'Arbeid', 'W = F*Dx'),
  f('energie', 'vermogen', 'Vermogen', 'P = W/Dt'),
  f('energie', 'vermogen-v', 'Vermogen en snelheid', 'P = F*v'),
  f('energie', 'einstein', 'Massa en energie', 'E = m*c^2'),
  f('coulomb', 'coulomb', 'Wet van Coulomb', 'F_e = kC*q1*q2/r^2'),
  f('coulomb', 'eveld', 'Elektrische veldsterkte', 'Eveld = F_e/q'),
  f('coulomb', 'epunt', 'Veld van een puntlading', 'Eveld = kC*Q/r^2'),
  f('coulomb', 'ud', 'Homogeen elektrisch veld', 'U = Eveld*d'),
  f('coulomb', 'wqu', 'Arbeid van het elektrisch veld', 'W = q*U'),
  f('elektromagnetisme', 'lorentz-draad', 'Lorentzkracht op een stroomdraad', 'F_L = B*I*l'),
  f('elektromagnetisme', 'lorentz-lading', 'Lorentzkracht op een lading', 'F_L = q*v*B'),
  f('elektromagnetisme', 'bdraad', 'Veld van een rechte stroomdraad', 'B = mu0*I/(2*pi*r)'),
  f('elektromagnetisme', 'bspoel', 'Veld in een spoel', 'B = mu0*N*I/l'),
  f('elektromagnetisme', 'flux', 'Magnetische flux', 'Phi = B*A'),
  f('elektromagnetisme', 'inductie', 'Inductiewet', 'eps = N*DPhi/Dt'),
  f('elektromagnetisme', 'transfo', 'Transformator', 'U_p/U_s = N_p/N_s'),
  f('golven', 'golf', 'Golfsnelheid', 'v = lambda*f'),
  f('drijven', 'archimedes', 'Archimedeskracht', 'F_A = rho*V*g'),
];

const BY_ID = new Map(FORMULAS.map((x) => [x.id, x]));

export function formula(id: string): Formula {
  const hit = BY_ID.get(id);
  if (!hit) throw new Error(`onbekende formule: ${id}`);
  return hit;
}

const SKILL_BY_ID = new Map(SKILLS.map((x) => [x.id, x]));

/** Het onderwerp van een vaardigheid. */
export function categoryOf(skill: string): CategoryId {
  const hit = SKILL_BY_ID.get(skill as SkillId);
  if (!hit) throw new Error(`onbekende vaardigheid: ${skill}`);
  return hit.category;
}

/** De eigen formules van een onderwerp: die van zijn vaardigheden, in lijstvolgorde. */
const own = (c: CategoryId) => FORMULAS.filter((x) => x.group !== 'drijven' && categoryOf(x.group) === c).map((x) => x.id);

/**
 * De zichtbare formules bij deze onderwerpen: per onderwerp (in vaste volgorde) de eigen, dan de geleende,
 * en tot slot `extra` (de boot: de Archimedeskracht). Elke formule één keer.
 */
export function formulasFor(cats: readonly string[], extra: readonly string[] = []): string[] {
  const out = new Set<string>();
  for (const c of CATEGORIES) {
    if (!cats.includes(c.id)) continue;
    for (const id of [...own(c.id), ...c.borrow]) out.add(id);
  }
  for (const id of extra) out.add(id);
  return [...out];
}

export interface ListGroup { id: string; label: string; formulas: Formula[] }

const GROUP_LABEL: Record<string, string> = { drijven: 'Drijven' };

/**
 * De formulelijst: een kop per gekozen onderwerp, elke formule onder het eerste onderwerp dat ze toont.
 * Extra formules die nog niet getoond zijn, komen onder de kop van hun eigen groep.
 */
export function listFor(cats: readonly string[], extra: readonly string[] = []): ListGroup[] {
  const shown = new Set<string>();
  const out: ListGroup[] = [];
  for (const c of CATEGORIES) {
    if (!cats.includes(c.id)) continue;
    const ids = formulasFor([c.id]).filter((id) => !shown.has(id));
    for (const id of ids) shown.add(id);
    out.push({ id: c.id, label: c.label, formulas: ids.map(formula) });
  }
  for (const id of extra) {
    if (shown.has(id)) continue;
    shown.add(id);
    const f = formula(id);
    let g = out.find((x) => x.id === f.group);
    if (!g) out.push((g = { id: f.group, label: GROUP_LABEL[f.group] ?? SKILL_BY_ID.get(f.group as SkillId)?.label ?? f.group, formulas: [] }));
    g.formulas.push(f);
  }
  return out;
}
