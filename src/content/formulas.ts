// De vaste formulelijst: bij elk vraagstuk dezelfde, zoals een formularium.
// Er zijn geen situatieformules (F_A = F_z …): een formule mag op elk gat met dezelfde eenheid.
// Of die gelijkstelling hier geldt, is het oordeel van de leerling.

export type Theme = 'beweging' | 'krachten' | 'cirkelbeweging' | 'gravitatie' | 'energie';

export const THEMES: { id: Theme; label: string; code: string }[] = [
  { id: 'beweging', label: 'Beweging', code: '11.01.07' },
  { id: 'krachten', label: 'Krachten', code: '11.01.06' },
  { id: 'cirkelbeweging', label: 'Cirkelbeweging', code: '11.01.08' },
  { id: 'gravitatie', label: 'Gravitatie', code: '11.01.13' },
  { id: 'energie', label: 'Energie', code: '11.01.03' },
];

export interface Formula {
  id: string;
  name: string;
  group: Theme | 'drijven';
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
  f('drijven', 'archimedes', 'Archimedeskracht', 'F_A = rho*V*g'),
];

const BY_ID = new Map(FORMULAS.map((x) => [x.id, x]));

export function formula(id: string): Formula {
  const hit = BY_ID.get(id);
  if (!hit) throw new Error(`onbekende formule: ${id}`);
  return hit;
}
