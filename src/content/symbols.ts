// Alle grootheden van de app: hoe ze er uitzien, hun naam, eenheid en dimensie.

import { isConst } from '../engine/expr';

/** Dimensie als exponenten van [kg, m, s, A, K, mol]. */
export type Dim = [number, number, number, number, number, number];

export interface SymbolInfo {
  base: string;
  sub?: string;
  label: string;
  unit: string;
  dim: Dim;
}

const N: Dim = [1, 1, -2, 0, 0, 0];
const J: Dim = [1, 2, -2, 0, 0, 0];
const ACC: Dim = [0, 1, -2, 0, 0, 0];
const VEL: Dim = [0, 1, -1, 0, 0, 0];
const LEN: Dim = [0, 1, 0, 0, 0, 0];
const TIME: Dim = [0, 0, 1, 0, 0, 0];
const NONE: Dim = [0, 0, 0, 0, 0, 0];
const CHARGE: Dim = [0, 0, 1, 1, 0, 0]; // C = A·s
const VOLT: Dim = [1, 2, -3, -1, 0, 0]; // V = J/C
const TESLA: Dim = [1, 0, -2, -1, 0, 0]; // T = N/(A·m)
const WEBER: Dim = [1, 2, -2, -1, 0, 0]; // Wb = T·m²
const OHM: Dim = [1, 2, -3, -2, 0, 0]; // Ω = V/A
const KELVIN: Dim = [0, 0, 0, 0, 1, 0];
const SPEC_HEAT: Dim = [0, 2, -2, 0, -1, 0]; // J/(kg·K)

const force = (sub: string, label: string): SymbolInfo => ({ base: 'F', sub, label, unit: 'N', dim: N });
const energy = (sub: string, label: string): SymbolInfo => ({ base: 'E', sub, label, unit: 'J', dim: J });

export const SYMBOLS: Record<string, SymbolInfo> = {
  m: { base: 'm', label: 'massa', unit: 'kg', dim: [1, 0, 0, 0, 0, 0] },
  M: { base: 'M', label: 'massa van het hemellichaam', unit: 'kg', dim: [1, 0, 0, 0, 0, 0] },
  g: { base: 'g', label: 'valversnelling', unit: 'm/s²', dim: ACC },
  G: { base: 'G', label: 'gravitatieconstante', unit: 'N·m²/kg²', dim: [-1, 3, -2, 0, 0, 0] },
  rho: { base: 'ρ', label: 'dichtheid', unit: 'kg/m³', dim: [1, -3, 0, 0, 0, 0] },
  V: { base: 'V', label: 'volume', unit: 'm³', dim: [0, 3, 0, 0, 0, 0] },
  F_A: force('A', 'archimedeskracht'),
  F_z: force('z', 'zwaartekracht'),
  F_res: force('res', 'resulterende kracht'),
  F_c: force('c', 'centripetale kracht'),
  F_g: force('g', 'gravitatiekracht'),
  F_w: force('w', 'wrijvingskracht'),
  F_m: force('m', 'motor- of trekkracht'),
  F_N: force('N', 'normaalkracht'),
  F_v: force('v', 'veerkracht'),
  F_s: force('s', 'schijnbaar gewicht'),
  F: { base: 'F', label: 'kracht', unit: 'N', dim: N },
  mu: { base: 'μ', label: 'wrijvingscoëfficiënt', unit: '', dim: [0, 0, 0, 0, 0, 0] },
  k: { base: 'k', label: 'veerconstante', unit: 'N/m', dim: [1, 0, -2, 0, 0, 0] },
  u: { base: 'u', label: 'uitrekking', unit: 'm', dim: LEN },
  a: { base: 'a', label: 'versnelling', unit: 'm/s²', dim: ACC },
  a_c: { base: 'a', sub: 'c', label: 'centripetale versnelling', unit: 'm/s²', dim: ACC },
  v: { base: 'v', label: 'snelheid', unit: 'm/s', dim: VEL },
  v0: { base: 'v', sub: '0', label: 'beginsnelheid', unit: 'm/s', dim: VEL },
  Dx: { base: 'Δx', label: 'verplaatsing', unit: 'm', dim: LEN },
  Dt: { base: 'Δt', label: 'tijdsduur', unit: 's', dim: TIME },
  h: { base: 'h', label: 'hoogte', unit: 'm', dim: LEN },
  r: { base: 'r', label: 'straal of afstand', unit: 'm', dim: LEN },
  T: { base: 'T', label: 'periode', unit: 's', dim: TIME },
  omega: { base: 'ω', label: 'hoeksnelheid', unit: 'rad/s', dim: [0, 0, -1, 0, 0, 0] },
  f: { base: 'f', label: 'frequentie', unit: 'Hz', dim: [0, 0, -1, 0, 0, 0] },
  E_k: energy('k', 'kinetische energie'),
  E_p: energy('p', 'potentiële energie'),
  E_el: energy('el', 'elastische energie'),
  W: { base: 'W', label: 'arbeid', unit: 'J', dim: J },
  P: { base: 'P', label: 'vermogen', unit: 'W', dim: [1, 2, -3, 0, 0, 0] },
  E: { base: 'E', label: 'energie', unit: 'J', dim: J },
  c: { base: 'c', label: 'lichtsnelheid', unit: 'm/s', dim: VEL },
  // Coulomb. k en E staan in de boeken ook voor de veerconstante en de energie: intern zijn het andere grootheden.
  kC: { base: 'k', label: 'constante van Coulomb', unit: 'N·m²/C²', dim: [1, 3, -4, -2, 0, 0] },
  q: { base: 'q', label: 'lading', unit: 'C', dim: CHARGE },
  q1: { base: 'q', sub: '1', label: 'eerste lading', unit: 'C', dim: CHARGE },
  q2: { base: 'q', sub: '2', label: 'tweede lading', unit: 'C', dim: CHARGE },
  Q: { base: 'Q', label: 'bronlading', unit: 'C', dim: CHARGE },
  F_e: force('e', 'elektrische kracht'),
  Eveld: { base: 'E', label: 'elektrische veldsterkte', unit: 'N/C', dim: [1, 1, -3, -1, 0, 0] },
  U: { base: 'U', label: 'spanning', unit: 'V', dim: VOLT },
  d: { base: 'd', label: 'afstand tussen de platen', unit: 'm', dim: LEN },
  // Gassen. T staat ook voor de periode, R voor een weerstand, M voor een massa: intern andere grootheden.
  p: { base: 'p', label: 'druk', unit: 'Pa', dim: [1, -1, -2, 0, 0, 0] },
  n: { base: 'n', label: 'stofhoeveelheid', unit: 'mol', dim: [0, 0, 0, 0, 0, 1] },
  Rgas: { base: 'R', label: 'gasconstante', unit: 'J/(mol·K)', dim: [1, 2, -2, 0, -1, -1] },
  Tk: { base: 'T', label: 'temperatuur', unit: 'K', dim: KELVIN },
  Mmol: { base: 'M', label: 'molaire massa', unit: 'kg/mol', dim: [1, 0, 0, 0, 0, -1] },
  p_1: { base: 'p', sub: '1', label: 'begindruk', unit: 'Pa', dim: [1, -1, -2, 0, 0, 0] },
  p_2: { base: 'p', sub: '2', label: 'einddruk', unit: 'Pa', dim: [1, -1, -2, 0, 0, 0] },
  V_1: { base: 'V', sub: '1', label: 'beginvolume', unit: 'm³', dim: [0, 3, 0, 0, 0, 0] },
  V_2: { base: 'V', sub: '2', label: 'eindvolume', unit: 'm³', dim: [0, 3, 0, 0, 0, 0] },
  T_1: { base: 'T', sub: '1', label: 'begintemperatuur', unit: 'K', dim: KELVIN },
  T_2: { base: 'T', sub: '2', label: 'eindtemperatuur', unit: 'K', dim: KELVIN },
  // Warmte: temperaturen in °C heten θ, zoals in het formularium. Q staat ook voor een lading.
  Qw: { base: 'Q', label: 'warmte', unit: 'J', dim: J },
  cw: { base: 'c', label: 'soortelijke warmtecapaciteit', unit: 'J/(kg·K)', dim: SPEC_HEAT },
  DT: { base: 'ΔT', label: 'temperatuursverandering', unit: 'K', dim: KELVIN },
  L: { base: 'L', label: 'smelt- of verdampingswarmte', unit: 'J/kg', dim: [0, 2, -2, 0, 0, 0] },
  th: { base: 'θ', label: 'temperatuur in graden Celsius', unit: '°C', dim: KELVIN },
  T0: { base: 'T', sub: '0', label: 'temperatuur van 0 °C in kelvin', unit: 'K', dim: KELVIN },
  th_b: { base: 'θ', sub: 'b', label: 'begintemperatuur', unit: '°C', dim: KELVIN },
  th_e: { base: 'θ', sub: 'e', label: 'eindtemperatuur', unit: '°C', dim: KELVIN },
  th_1: { base: 'θ', sub: '1', label: 'temperatuur van het eerste voorwerp', unit: '°C', dim: KELVIN },
  th_2: { base: 'θ', sub: '2', label: 'temperatuur van het tweede voorwerp', unit: '°C', dim: KELVIN },
  m_1: { base: 'm', sub: '1', label: 'massa van het eerste voorwerp', unit: 'kg', dim: [1, 0, 0, 0, 0, 0] },
  m_2: { base: 'm', sub: '2', label: 'massa van het tweede voorwerp', unit: 'kg', dim: [1, 0, 0, 0, 0, 0] },
  c_1: { base: 'c', sub: '1', label: 'soortelijke warmtecapaciteit van het eerste voorwerp', unit: 'J/(kg·K)', dim: SPEC_HEAT },
  c_2: { base: 'c', sub: '2', label: 'soortelijke warmtecapaciteit van het tweede voorwerp', unit: 'J/(kg·K)', dim: SPEC_HEAT },
  // Elektrische kringen
  R: { base: 'R', label: 'weerstand', unit: 'Ω', dim: OHM },
  R_1: { base: 'R', sub: '1', label: 'eerste weerstand', unit: 'Ω', dim: OHM },
  R_2: { base: 'R', sub: '2', label: 'tweede weerstand', unit: 'Ω', dim: OHM },
  R_s: { base: 'R', sub: 's', label: 'vervangingsweerstand in serie', unit: 'Ω', dim: OHM },
  R_p: { base: 'R', sub: 'p', label: 'vervangingsweerstand in parallel', unit: 'Ω', dim: OHM },
  // Elektromagnetisme
  B: { base: 'B', label: 'magnetische inductie', unit: 'T', dim: TESLA },
  I: { base: 'I', label: 'stroomsterkte', unit: 'A', dim: [0, 0, 0, 1, 0, 0] },
  l: { base: 'ℓ', label: 'lengte', unit: 'm', dim: LEN },
  mu0: { base: 'μ', sub: '0', label: 'magnetische permeabiliteit van vacuüm', unit: 'T·m/A', dim: [1, 1, -2, -2, 0, 0] },
  N: { base: 'N', label: 'aantal windingen', unit: '', dim: NONE },
  F_L: force('L', 'lorentzkracht'),
  A: { base: 'A', label: 'oppervlakte', unit: 'm²', dim: [0, 2, 0, 0, 0, 0] },
  Phi: { base: 'Φ', label: 'magnetische flux', unit: 'Wb', dim: WEBER },
  DPhi: { base: 'ΔΦ', label: 'fluxverandering', unit: 'Wb', dim: WEBER },
  eps: { base: 'ε', label: 'inductiespanning', unit: 'V', dim: VOLT },
  U_p: { base: 'U', sub: 'p', label: 'primaire spanning', unit: 'V', dim: VOLT },
  U_s: { base: 'U', sub: 's', label: 'secundaire spanning', unit: 'V', dim: VOLT },
  N_p: { base: 'N', sub: 'p', label: 'windingen van de primaire spoel', unit: '', dim: NONE },
  N_s: { base: 'N', sub: 's', label: 'windingen van de secundaire spoel', unit: '', dim: NONE },
  // Trillingen: A staat ook voor een oppervlakte, intern zijn het andere grootheden.
  Amp: { base: 'A', label: 'amplitude', unit: 'm', dim: LEN },
  v_max: { base: 'v', sub: 'max', label: 'maximale snelheid', unit: 'm/s', dim: VEL },
  a_max: { base: 'a', sub: 'max', label: 'maximale versnelling', unit: 'm/s²', dim: ACC },
  // Golven
  lambda: { base: 'λ', label: 'golflengte', unit: 'm', dim: LEN },
  kgolf: { base: 'k', label: 'golfgetal', unit: 'rad/m', dim: [0, -1, 0, 0, 0, 0] },
  Igolf: { base: 'I', label: 'intensiteit', unit: 'W/m²', dim: [1, 0, -3, 0, 0, 0] },
  // Statica: M staat ook voor de massa van een hemellichaam, intern zijn het andere grootheden.
  Mmom: { base: 'M', label: 'krachtmoment', unit: 'N·m', dim: J },
  F_1: force('1', 'eerste kracht'),
  F_2: force('2', 'tweede kracht'),
  r_1: { base: 'r', sub: '1', label: 'arm van de eerste kracht', unit: 'm', dim: LEN },
  r_2: { base: 'r', sub: '2', label: 'arm van de tweede kracht', unit: 'm', dim: LEN },
  // Rendement
  eta: { base: 'η', label: 'rendement', unit: '', dim: NONE },
  E_nut: energy('nuttig', 'nuttige energie'),
  E_tot: energy('totaal', 'toegevoerde energie'),
  // Potentiaal: V staat ook voor het volume, intern zijn het andere grootheden.
  Vpot: { base: 'V', label: 'potentiaal', unit: 'V', dim: VOLT },
  V_A: { base: 'V', sub: 'A', label: 'potentiaal in punt A', unit: 'V', dim: VOLT },
  V_B: { base: 'V', sub: 'B', label: 'potentiaal in punt B', unit: 'V', dim: VOLT },
  eps_max: { base: 'ε', sub: 'max', label: 'topwaarde van de inductiespanning', unit: 'V', dim: VOLT },
  // Radioactiviteit: A, λ, N en T hebben elders een andere betekenis, intern zijn het andere grootheden.
  A_act: { base: 'A', label: 'activiteit', unit: 'Bq', dim: [0, 0, -1, 0, 0, 0] },
  lamV: { base: 'λ', label: 'vervalconstante', unit: '1/s', dim: [0, 0, -1, 0, 0, 0] },
  N_k: { base: 'N', label: 'aantal kernen', unit: '', dim: NONE },
  T_half: { base: 'T', sub: '½', label: 'halveringstijd', unit: 's', dim: TIME },
  NA: { base: 'N', sub: 'A', label: 'getal van Avogadro', unit: '1/mol', dim: [0, 0, 0, 0, 0, -1] },
  D: { base: 'D', label: 'geabsorbeerde dosis', unit: 'Gy', dim: [0, 2, -2, 0, 0, 0] },
  H: { base: 'H', label: 'equivalente dosis', unit: 'Sv', dim: [0, 2, -2, 0, 0, 0] },
  wR: { base: 'w', sub: 'R', label: 'stralingsweegfactor', unit: '', dim: NONE },
  E_abs: energy('abs', 'geabsorbeerde energie'),
};

export function dimOf(atom: string): Dim {
  if (isConst(atom)) return NONE;
  const s = SYMBOLS[atom];
  if (!s) throw new Error(`onbekend symbool: ${atom}`);
  return s.dim;
}

const SUB_DIGITS: Record<string, string> = { '0': '₀', '1': '₁', '2': '₂', '3': '₃', '4': '₄', '5': '₅', '6': '₆', '7': '₇', '8': '₈', '9': '₉' };

/** Het symbool als gewone tekst: 'Dt' → 'Δt', 'v0' → 'v₀', 'F_res' → 'F_res', 'rho' → 'ρ'. */
export function plainSymbol(atom: string): string {
  if (atom === 'pi') return 'π';
  if (atom === 'ln2') return 'ln 2';
  if (atom.startsWith('#')) return atom.slice(1).replace('.', ',');
  const s = SYMBOLS[atom];
  if (!s) return atom;
  if (!s.sub) return s.base;
  if (/^\d+$/.test(s.sub)) return s.base + s.sub.replace(/\d/g, (d) => SUB_DIGITS[d]);
  return `${s.base}_${s.sub}`;
}
