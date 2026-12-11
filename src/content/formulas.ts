// De vaste formulelijst: bij elk vraagstuk dezelfde, zoals een formularium.
// Er zijn geen situatieformules (F_A = F_z …): een formule mag op elk gat met dezelfde eenheid.
// Of die gelijkstelling hier geldt, is het oordeel van de leerling.

/** Een vaardigheid: waarvoor bewijs gaat (`evidence.skills`). */
export type SkillId = 'beweging' | 'krachten' | 'cirkelbeweging' | 'statica' | 'gravitatie' | 'energie' | 'gassen' | 'warmte' | 'coulomb' | 'kringen' | 'elektromagnetisme' | 'trillingen' | 'golven' | 'radioactiviteit';

/** Een onderwerp: wat de leerling of de leerkracht kiest. */
export type CategoryId = 'kracht-beweging' | 'gravitatie' | 'energie' | 'warmte' | 'coulomb' | 'kringen' | 'elektromagnetisme' | 'golven' | 'kernfysica';

export interface Skill { id: SkillId; label: string; category: CategoryId; goals: string[] }

/** Lost fysische problemen op met en zonder formularium: wat de hele app oefent. */
const FORMULARIUM = 'so3:doorstroom-06-36';
/** Een specifieke eindterm van Uitgebreide fysica (3de graad), uit de doelencatalogus (https://www.schoolwijs.be/doelen/llms.txt). */
const et = (nr: string) => [`so3:11-01-${nr}`, FORMULARIUM];

// De doelen staan ook in public/schoolwijs.json (de test vergelijkt ze). Verzin geen codes: de upload weigert ze.
export const SKILLS: Skill[] = [
  { id: 'beweging', label: 'Beweging', category: 'kracht-beweging', goals: et('07') },
  { id: 'krachten', label: 'Krachten', category: 'kracht-beweging', goals: et('06') },
  { id: 'cirkelbeweging', label: 'Cirkelbeweging', category: 'kracht-beweging', goals: et('08') },
  { id: 'statica', label: 'Statica', category: 'kracht-beweging', goals: et('05') },
  { id: 'gravitatie', label: 'Gravitatie', category: 'gravitatie', goals: et('13') },
  { id: 'energie', label: 'Energie', category: 'energie', goals: et('03') },
  { id: 'gassen', label: 'Gassen', category: 'warmte', goals: et('01') },
  { id: 'warmte', label: 'Warmte', category: 'warmte', goals: et('02') },
  { id: 'coulomb', label: 'Coulomb', category: 'coulomb', goals: et('09') },
  { id: 'kringen', label: 'Elektrische kringen', category: 'kringen', goals: et('10') },
  { id: 'elektromagnetisme', label: 'Elektromagnetisme', category: 'elektromagnetisme', goals: ['so3:11-01-11', 'so3:11-01-12', FORMULARIUM] },
  { id: 'trillingen', label: 'Trillingen', category: 'golven', goals: et('16') },
  { id: 'golven', label: 'Golven', category: 'golven', goals: et('17') },
  { id: 'radioactiviteit', label: 'Radioactiviteit', category: 'kernfysica', goals: et('20') },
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
  { id: 'kracht-beweging', label: 'Kracht en beweging', about: 'EVRB, worp, Newton, ECB, evenwicht', borrow: [] },
  { id: 'gravitatie', label: 'Gravitatie', about: 'gravitatiewet, satellieten', borrow: ['baansnelheid', 'hoeksnelheid', 'v-omega', 'ac', 'fc', 'frequentie', 'fz'] },
  { id: 'energie', label: 'Energie', about: 'arbeid, energie, vermogen, E\u00a0=\u00a0m·c²', borrow: ['fz', 'wrijving', 'hooke'] },
  { id: 'warmte', label: 'Warmte en gassen', about: 'gaswet, druk, opwarmen, mengen', borrow: ['vermogen', 'fz', 'rendement'] },
  { id: 'coulomb', label: 'Coulomb', about: 'ladingen, elektrisch veld, potentiaal', borrow: ['newton2', 'ek', 'fc', 'baansnelheid'] },
  { id: 'kringen', label: 'Elektrische kringen', about: 'wet van Ohm, serie en parallel, vermogen', borrow: ['vermogen'] },
  { id: 'elektromagnetisme', label: 'Elektromagnetisme', about: 'magneetveld, lorentzkracht, inductie', borrow: ['fc', 'ek', 'wqu', 'hoeksnelheid', 'frequentie'] },
  { id: 'golven', label: 'Trillingen en golven', about: 'harmonische trilling, golflengte, intensiteit', borrow: ['frequentie', 'erb', 'hoeksnelheid', 'hooke', 'fz'] },
  { id: 'kernfysica', label: 'Kernfysica', about: 'activiteit, halveringstijd, dosis', borrow: ['stofhoeveelheid'] },
];

export interface Formula {
  id: string;
  name: string;
  group: SkillId;
  src: string;
}

const f = (group: Formula['group'], id: string, name: string, src: string): Formula => ({ id, name, group, src });

export const FORMULAS: Formula[] = [
  f('beweging', 'erb', 'Snelheid bij een eenparige beweging', 'v = Dx/Dt'),
  f('beweging', 'evrb-v', 'Snelheid bij EVRB', 'v = v0 + a*Dt'),
  f('beweging', 'evrb-x', 'Verplaatsing bij EVRB', 'Dx = v0*Dt + a*Dt^2/2'),
  f('beweging', 'evrb-tijdloos', 'Snelheid bij EVRB (tijdloze formule)', 'v^2 = v0^2 + 2*a*Dx'),
  f('beweging', 'worp-x', 'Verplaatsing bij een horizontale worp', 'Dx = v0*Dt'),
  f('beweging', 'val', 'Valhoogte bij een vrije val', 'h = g*Dt^2/2'),
  f('krachten', 'newton2', 'Resulterende kracht (tweede wet van Newton)', 'F_res = m*a'),
  f('krachten', 'fz', 'Zwaartekracht', 'F_z = m*g'),
  f('krachten', 'wrijving', 'Wrijvingskracht', 'F_w = mu*F_N'),
  f('krachten', 'resultante', 'Resulterende kracht met wrijving', 'F_res = F_m - F_w'),
  f('krachten', 'hooke', 'Veerkracht (wet van Hooke)', 'F_v = k*u'),
  f('cirkelbeweging', 'baansnelheid', 'Baansnelheid uit de omlooptijd', 'v = 2*pi*r/T'),
  f('cirkelbeweging', 'hoeksnelheid', 'Hoeksnelheid', 'omega = 2*pi/T'),
  f('cirkelbeweging', 'v-omega', 'Baansnelheid uit de hoeksnelheid', 'v = omega*r'),
  f('cirkelbeweging', 'ac', 'Centripetale versnelling', 'a_c = v^2/r'),
  f('cirkelbeweging', 'fc', 'Centripetale kracht', 'F_c = m*v^2/r'),
  f('cirkelbeweging', 'frequentie', 'Frequentie', 'f = 1/T'),
  f('statica', 'moment', 'Krachtmoment', 'Mmom = F*r'),
  f('statica', 'hefboom', 'Hefboomwet', 'F_1*r_1 = F_2*r_2'),
  f('statica', 'archimedes', 'Archimedeskracht', 'F_A = rho*V*g'),
  f('statica', 'schijnbaar-gewicht', 'Schijnbaar gewicht onder water', 'F_s = F_z - F_A'),
  f('gravitatie', 'gravitatiewet', 'Gravitatiekracht (gravitatiewet van Newton)', 'F_g = G*m*M/r^2'),
  f('gravitatie', 'gveld-def', 'Gravitatieveldsterkte', 'g = F_g/m'),
  f('gravitatie', 'gveld', 'Gravitatieveld van een hemellichaam', 'g = G*M/r^2'),
  f('energie', 'ek', 'Kinetische energie', 'E_k = m*v^2/2'),
  f('energie', 'ep', 'Potentiële energie', 'E_p = m*g*h'),
  f('energie', 'eel', 'Elastische energie', 'E_el = k*u^2/2'),
  f('energie', 'arbeid', 'Arbeid', 'W = F*Dx'),
  f('energie', 'vermogen', 'Vermogen', 'P = W/Dt'),
  f('energie', 'vermogen-v', 'Vermogen uit kracht en snelheid', 'P = F*v'),
  f('energie', 'einstein', 'Energie van een massa (formule van Einstein)', 'E = m*c^2'),
  f('energie', 'rendement', 'Rendement', 'eta = E_nut/E_tot'),
  f('gassen', 'gaswet', 'Ideale gaswet', 'p*V = n*Rgas*Tk'),
  f('gassen', 'algemene-gaswet', 'Algemene gaswet', 'p_1*V_1/T_1 = p_2*V_2/T_2'),
  f('gassen', 'druk', 'Druk', 'p = F/A'),
  f('gassen', 'stofhoeveelheid', 'Stofhoeveelheid', 'n = m/Mmol'),
  f('gassen', 'absolute-temperatuur', 'Absolute temperatuur', 'Tk = th + T0'),
  f('warmte', 'warmte', 'Warmte bij een temperatuursverandering', 'Qw = m*cw*DT'),
  f('warmte', 'temperatuursverandering', 'Temperatuursverandering', 'DT = th_e - th_b'),
  f('warmte', 'faseovergang', 'Warmte bij een faseovergang', 'Qw = m*L'),
  f('warmte', 'warmtebalans', 'Warmtebalans bij mengen', 'm_1*c_1*(th_1 - th_e) = m_2*c_2*(th_e - th_2)'),
  f('coulomb', 'coulomb', 'Elektrische kracht (wet van Coulomb)', 'F_e = kC*q1*q2/r^2'),
  f('coulomb', 'eveld', 'Elektrische veldsterkte', 'Eveld = F_e/q'),
  f('coulomb', 'epunt', 'Elektrisch veld van een puntlading', 'Eveld = kC*Q/r^2'),
  f('coulomb', 'ud', 'Spanning in een homogeen veld', 'U = Eveld*d'),
  f('coulomb', 'wqu', 'Arbeid van het elektrisch veld', 'W = q*U'),
  f('coulomb', 'potentiaal', 'Potentiaal van een puntlading', 'Vpot = kC*Q/r'),
  f('coulomb', 'spanning-ab', 'Spanning tussen twee punten', 'U = V_A - V_B'),
  f('kringen', 'ohm', 'Spanning over een weerstand (wet van Ohm)', 'U = R*I'),
  f('kringen', 'vermogen-ui', 'Elektrisch vermogen', 'P = U*I'),
  f('kringen', 'joule', 'Vermogen van een weerstand (joule-effect)', 'P = R*I^2'),
  f('kringen', 'serie', 'Vervangingsweerstand in serie', 'R_s = R_1 + R_2'),
  f('kringen', 'parallel', 'Vervangingsweerstand in parallel', '1/R_p = 1/R_1 + 1/R_2'),
  f('elektromagnetisme', 'lorentz-draad', 'Lorentzkracht op een stroomdraad', 'F_L = B*I*l'),
  f('elektromagnetisme', 'lorentz-lading', 'Lorentzkracht op een lading', 'F_L = q*v*B'),
  f('elektromagnetisme', 'bdraad', 'Magneetveld van een rechte stroomdraad', 'B = mu0*I/(2*pi*r)'),
  f('elektromagnetisme', 'bspoel', 'Magneetveld in een spoel', 'B = mu0*N*I/l'),
  f('elektromagnetisme', 'flux', 'Magnetische flux', 'Phi = B*A'),
  f('elektromagnetisme', 'inductie', 'Inductiespanning (wet van Faraday)', 'eps = N*DPhi/Dt'),
  f('elektromagnetisme', 'transfo', 'Transformator', 'U_p/U_s = N_p/N_s'),
  f('elektromagnetisme', 'wisselspanning', 'Topwaarde van de wisselspanning', 'eps_max = N*B*A*omega'),
  f('trillingen', 'periode-veer', 'Periode van een massa-veersysteem', 'T = 2*pi*(m/k)^0.5'),
  f('trillingen', 'periode-slinger', 'Periode van een slinger', 'T = 2*pi*(l/g)^0.5'),
  f('trillingen', 'vmax', 'Maximale snelheid bij een harmonische trilling', 'v_max = Amp*omega'),
  f('trillingen', 'amax', 'Maximale versnelling bij een harmonische trilling', 'a_max = Amp*omega^2'),
  f('golven', 'golf', 'Golfsnelheid', 'v = lambda*f'),
  f('golven', 'golfgetal', 'Golfgetal', 'kgolf = 2*pi/lambda'),
  f('golven', 'intensiteit', 'Intensiteit', 'Igolf = P/A'),
  f('golven', 'intensiteit-bol', 'Intensiteit van een puntbron', 'Igolf = P/(4*pi*r^2)'),
  f('radioactiviteit', 'activiteit', 'Activiteit', 'A_act = lamV*N_k'),
  f('radioactiviteit', 'vervalconstante', 'Vervalconstante', 'lamV = ln2/T_half'),
  f('radioactiviteit', 'aantal-kernen', 'Aantal kernen uit de stofhoeveelheid', 'N_k = n*NA'),
  f('radioactiviteit', 'dosis', 'Geabsorbeerde dosis', 'D = E_abs/m'),
  f('radioactiviteit', 'equivalente-dosis', 'Equivalente dosis', 'H = wR*D'),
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
const own = (c: CategoryId) => FORMULAS.filter((x) => categoryOf(x.group) === c).map((x) => x.id);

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
    if (!g) out.push((g = { id: f.group, label: SKILL_BY_ID.get(f.group)?.label ?? f.group, formulas: [] }));
    g.formulas.push(f);
  }
  return out;
}
