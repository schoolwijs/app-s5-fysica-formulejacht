// Inhoud van de mockup: symbolen, de statische formulelijst en drie vraagstukken.

/** Dimensie als exponenten van [kg, m, s]. */
export type Dim = [number, number, number];

export interface SymbolInfo {
  base: string;
  sub?: string;
  label: string;
  dim: Dim;
}

const N: Dim = [1, 1, -2];
const J: Dim = [1, 2, -2];

export const SYMBOLS: Record<string, SymbolInfo> = {
  m: { base: 'm', label: 'massa', dim: [1, 0, 0] },
  M: { base: 'M', label: 'massa van de aarde', dim: [1, 0, 0] },
  g: { base: 'g', label: 'valversnelling', dim: [0, 1, -2] },
  G: { base: 'G', label: 'gravitatieconstante', dim: [-1, 3, -2] },
  rho: { base: 'ρ', label: 'dichtheid', dim: [1, -3, 0] },
  V: { base: 'V', label: 'volume', dim: [0, 3, 0] },
  F_A: { base: 'F', sub: 'A', label: 'archimedeskracht', dim: N },
  F_z: { base: 'F', sub: 'z', label: 'zwaartekracht', dim: N },
  F_res: { base: 'F', sub: 'res', label: 'resulterende kracht', dim: N },
  F_c: { base: 'F', sub: 'c', label: 'centripetale kracht', dim: N },
  F_g: { base: 'F', sub: 'g', label: 'gravitatiekracht', dim: N },
  a: { base: 'a', label: 'versnelling', dim: [0, 1, -2] },
  a_c: { base: 'a', sub: 'c', label: 'centripetale versnelling', dim: [0, 1, -2] },
  v: { base: 'v', label: 'snelheid', dim: [0, 1, -1] },
  Dx: { base: 'Δx', label: 'verplaatsing', dim: [0, 1, 0] },
  Dt: { base: 'Δt', label: 'tijdsduur', dim: [0, 0, 1] },
  r: { base: 'r', label: 'straal', dim: [0, 1, 0] },
  T: { base: 'T', label: 'omlooptijd', dim: [0, 0, 1] },
  E_k: { base: 'E', sub: 'k', label: 'kinetische energie', dim: J },
  E_p: { base: 'E', sub: 'p', label: 'potentiële energie', dim: J },
  W: { base: 'W', label: 'arbeid', dim: J },
  P: { base: 'P', label: 'vermogen', dim: [1, 2, -3] },
  h: { base: 'h', label: 'hoogte', dim: [0, 1, 0] },
  pi: { base: 'π', label: 'pi', dim: [0, 0, 0] },
};

export interface Formula {
  id: string;
  name: string;
  theme: string;
  src: string;
}

/** De statische lijst: bij elk vraagstuk dezelfde, zoals een formularium. */
export const FORMULAS: Formula[] = [
  { id: 'erb', name: 'Eenparige beweging', theme: 'Beweging', src: 'v = Dx/Dt' },
  { id: 'newton2', name: 'Tweede wet van Newton', theme: 'Krachten', src: 'F_res = m*a' },
  { id: 'fz', name: 'Zwaartekracht', theme: 'Krachten', src: 'F_z = m*g' },
  { id: 'oppervlak', name: 'Aan het aardoppervlak', theme: 'Krachten', src: 'F_g = F_z' },
  { id: 'archimedes', name: 'Archimedeskracht', theme: 'Drijven', src: 'F_A = rho*V*g' },
  { id: 'drijven', name: 'Drijven', theme: 'Drijven', src: 'F_A = F_z' },
  { id: 'baansnelheid', name: 'Baansnelheid', theme: 'Cirkelbeweging', src: 'v = 2*pi*r/T' },
  { id: 'ac', name: 'Centripetale versnelling', theme: 'Cirkelbeweging', src: 'a_c = v^2/r' },
  { id: 'fc', name: 'Centripetale kracht', theme: 'Cirkelbeweging', src: 'F_c = m*v^2/r' },
  { id: 'cirkelgrav', name: 'Cirkelbaan door gravitatie', theme: 'Cirkelbeweging', src: 'F_c = F_g' },
  { id: 'gravitatiewet', name: 'Gravitatiewet', theme: 'Gravitatie', src: 'F_g = G*m*M/r^2' },
  { id: 'ek', name: 'Kinetische energie', theme: 'Energie', src: 'E_k = m*v^2/2' },
  { id: 'ep', name: 'Potentiële energie', theme: 'Energie', src: 'E_p = m*g*h' },
  { id: 'behoud', name: 'Energiebehoud (vanuit rust)', theme: 'Energie', src: 'E_k = E_p' },
  { id: 'vermogen', name: 'Vermogen', theme: 'Energie', src: 'P = W/Dt' },
];

export interface Given {
  sym: string;
  value: number;
  unit: string;
  /** Hoe de waarde in de tegel staat, als die afwijkt van de standaardnotatie. */
  text?: string;
  label: string;
}

export interface Problem {
  id: string;
  title: string;
  text: string;
  givens: Given[];
  asked: string;
  askedLabel: string;
  /** Met de hand berekend, onafhankelijk van de rekenmotor. */
  answer: (v: Record<string, number>) => number;
}

const g: Given = { sym: 'g', value: 9.81, unit: 'm/s²', label: 'valversnelling' };

export const PROBLEMS: Problem[] = [
  {
    id: 'boot',
    title: 'De boot',
    text: 'Een roeiboot met een massa van 100 kg drijft op een meer. Hoeveel water verplaatst de boot? Bereken het ondergedompelde volume.',
    givens: [
      { sym: 'm', value: 100, unit: 'kg', label: 'massa van de boot' },
      { sym: 'rho', value: 1000, unit: 'kg/m³', text: '1000', label: 'dichtheid van water' },
      g,
    ],
    asked: 'V',
    askedLabel: 'ondergedompeld volume',
    answer: ({ m, rho }) => m / rho,
  },
  {
    id: 'bal',
    title: 'De vallende bal',
    text: 'Een bal valt vanuit rust van een dak van 12 m hoog. Met welke snelheid komt hij beneden aan? Verwaarloos de luchtweerstand.',
    givens: [{ sym: 'h', value: 12, unit: 'm', text: '12', label: 'hoogte van het dak' }, g],
    asked: 'v',
    askedLabel: 'snelheid beneden',
    answer: ({ g, h }) => Math.sqrt(2 * g * h),
  },
  {
    id: 'satelliet',
    title: 'De satelliet',
    text: 'Een satelliet draait in een cirkelbaan rond de aarde, op 6,77 × 10⁶ m van het middelpunt van de aarde (zo’n 400 km boven het oppervlak). Hoelang duurt één omloop?',
    givens: [
      { sym: 'r', value: 6.77e6, unit: 'm', label: 'straal van de baan' },
      { sym: 'M', value: 5.97e24, unit: 'kg', label: 'massa van de aarde' },
      { sym: 'G', value: 6.67e-11, unit: 'N·m²/kg²', label: 'gravitatieconstante' },
      { ...g, label: 'valversnelling aan het aardoppervlak' },
    ],
    asked: 'T',
    askedLabel: 'omlooptijd',
    answer: ({ r, M, G }) => 2 * Math.PI * Math.sqrt(r ** 3 / (G * M)),
  },
];
