// De vraagstuk-sjablonen. Elk sjabloon trekt telkens nieuwe getallen en kent, via `truth`,
// elke grootheid van de situatie: ook tussengrootheden en een vrij gekozen massa die wegvalt.
// Daarmee herkent de Tip of een regel op het blad klopt, en zoekt hij zelf de kortste weg.

import type { Values } from '../engine/evaluate';
import { categoryOf, formulasFor, type SkillId } from './formulas';

export interface GivenSpec { sym: string; label: string; min: number; max: number; step: number } // min === max: vast
export interface Trap { formula: string; hole?: string; why: string }
export interface Template {
  id: string;
  theme: SkillId | 'drijven'; // de vaardigheid (bewijs); de boot heeft er geen
  level: 1 | 2 | 3 | 4;
  title: string;
  text: string; // met {sym} voor elk gegeven
  givens: GivenSpec[];
  asked: string;
  askedLabel: string;
  truth: (v: Values) => Values; // alle grootheden van de situatie, gegevens ongewijzigd erin
  traps?: Trap[];
}

const range = (sym: string, label: string, min: number, max: number, step: number): GivenSpec => ({ sym, label, min, max, step });
const fixed = (sym: string, label: string, value: number): GivenSpec => ({ sym, label, min: value, max: value, step: 1 });
const g = fixed('g', 'valversnelling', 9.81);
const G = fixed('G', 'gravitatieconstante', 6.67e-11);
const EARTH = fixed('M', 'massa van de aarde', 5.97e24);
const REST = fixed('v0', 'beginsnelheid (vanuit rust)', 0);
const LIGHT = fixed('c', 'lichtsnelheid', 3e8);
const K_C = fixed('kC', 'constante van Coulomb', 8.99e9);
const MU0 = fixed('mu0', 'magnetische permeabiliteit van vacuüm', 1.26e-6);
const R_GAS = fixed('Rgas', 'gasconstante', 8.31);
const C_WATER = fixed('cw', 'soortelijke warmtecapaciteit van water', 4186);
const T_ZERO = fixed('T0', 'temperatuur van 0 °C in kelvin', 273.15);
const WATER = fixed('rho', 'dichtheid van water', 1000);
const NA = fixed('NA', 'getal van Avogadro', 6.02e23);
const E_CHARGE = 1.6e-19; // C, in absolute waarde
const ELECTRON = [fixed('q', 'lading van het elektron', E_CHARGE), fixed('m', 'massa van het elektron', 9.11e-31)];
const PROTON = [fixed('q', 'lading van het proton', E_CHARGE), fixed('m', 'massa van het proton', 1.67e-27)];

const TRAP_ERB: Trap = { formula: 'erb', why: 'v = Δx/Δt geldt enkel bij een constante snelheid. Hier versnelt het voertuig.' };
const TRAP_FZ_RES: Trap = {
  formula: 'fz',
  hole: 'F_res',
  why: 'De zwaartekracht staat loodrecht op de beweging. Ze is hier niet de resulterende kracht.',
};
const TRAP_F_OMEGA: Trap = { formula: 'frequentie', hole: 'omega', why: 'f = 1/T is het aantal toeren per seconde. De hoeksnelheid is ω = 2π/T.' };
const TRAP_FZ_F: Trap = {
  formula: 'fz',
  hole: 'F',
  why: 'Het paard trekt horizontaal. Die kracht is even groot als de wrijvingskracht, niet als de zwaartekracht.',
};

/** Een cirkelbaan rond een hemellichaam, met een vrij gekozen satelliet van 1000 kg. */
function orbit(r: number, M: number, Gc: number): Values {
  const m = 1000;
  const v = Math.sqrt((Gc * M) / r);
  const F = (Gc * m * M) / r ** 2;
  const acc = (Gc * M) / r ** 2;
  const T = (2 * Math.PI * r) / v;
  return { m, r, M, G: Gc, v, F_g: F, F_c: F, F_res: F, a_c: acc, a: acc, g: acc, T, omega: v / r, f: 1 / T };
}

/** Een eenparige cirkelbeweging met kracht F, massa m, straal r en snelheid v: alle grootheden van de cirkelbaan. */
function circle(F: number, m: number, r: number, v: number): Values {
  const T = (2 * Math.PI * r) / v;
  const acc = v ** 2 / r;
  return { F_c: F, F_res: F, a_c: acc, a: acc, T, omega: v / r, f: 1 / T, E_k: (m * v ** 2) / 2 };
}

/** Het atoommodel van Bohr: de elektrische kracht van de kern is de centripetale kracht op het elektron. */
function bohr(v: Values): Values {
  const F_e = (v.kC * v.q1 * v.q2) / v.r ** 2;
  const speed = Math.sqrt((F_e * v.r) / v.m);
  return { F_e, ...circle(F_e, v.m, v.r, speed), v: speed, ...v };
}

/** Een geladen deeltje dat loodrecht een magnetisch veld binnenvliegt: de lorentzkracht is de centripetale kracht. */
function magnetCircle(v: Values): Values {
  const F_L = v.q * v.v * v.B;
  const r = (v.m * v.v) / (v.q * v.B);
  return { F_L, ...circle(F_L, v.m, r, v.v), r, ...v };
}

/** Een voorwerp (massa m, volume V) helemaal onder water: zwaartekracht, archimedeskracht en schijnbaar gewicht. */
function underWater(v: Values): Values {
  const F_z = v.m * v.g;
  const F_A = v.rho * v.V * v.g;
  return { F_z, F_A, F_s: F_z - F_A, ...v };
}

/** Een gas in een fles (massa m, molaire massa Mmol, volume V, temperatuur Tk): de kracht op het ventiel (oppervlakte A). */
function gasForce(v: Values): Values {
  const n = v.m / v.Mmol;
  const p = (n * v.Rgas * v.Tk) / v.V;
  return { n, p, F: p * v.A, ...v };
}

/** Radioactief verval: vervalconstante en activiteit van N_k kernen met halveringstijd T_half. */
function decay(T_half: number, N_k: number, v: Values): Values {
  const lamV = Math.LN2 / T_half;
  return { T_half, N_k, lamV, A_act: lamV * N_k, ...v };
}

/** Een bron met spanning U over een (vervangings)weerstand R: de stroom en het vermogen van de hele kring. */
function circuit(R: number, U: number): Values {
  const I = U / R;
  return { R, I, P: U * I };
}

/** Een harmonische trilling met periode T: frequentie en hoeksnelheid, en met een amplitude ook de maxima. */
function vibration(T: number, Amp?: number): Values {
  const omega = (2 * Math.PI) / T;
  const out: Values = { T, f: 1 / T, omega };
  if (Amp !== undefined) Object.assign(out, { v_max: Amp * omega, a_max: Amp * omega ** 2 });
  return out;
}

/** Een kist of slee die over de vloer schuift, met wrijving. */
function sliding(v: Values): Values {
  const F_z = v.m * v.g;
  const F_w = v.mu * F_z;
  const F_res = v.F_m - F_w;
  return { F_z, F_N: F_z, F_w, F_res, a: F_res / v.m, ...v };
}

export const TEMPLATES: Template[] = [
  // ---------- Beweging (11.01.07) ----------
  {
    id: 'fietser', theme: 'beweging', level: 1, title: 'De fietser',
    text: 'Een fietser rijdt aan een constante snelheid en legt {Dx} af in {Dt}. Hoe snel rijdt de fietser?',
    givens: [range('Dx', 'afgelegde afstand', 400, 1200, 50), range('Dt', 'tijdsduur', 60, 240, 10)],
    asked: 'v', askedLabel: 'snelheid',
    truth: (v) => ({ v: v.Dx / v.Dt, ...v }),
  },
  {
    id: 'optrekken-v', theme: 'beweging', level: 1, title: 'Optrekken',
    text: 'Een auto rijdt aan {v0} en versnelt dan {Dt} lang met een constante versnelling van {a}. Welke snelheid haalt de auto?',
    givens: [range('v0', 'beginsnelheid', 5, 15, 1), range('a', 'versnelling', 1, 3, 0.1), range('Dt', 'tijdsduur', 3, 10, 1)],
    asked: 'v', askedLabel: 'eindsnelheid',
    truth: (v) => ({ v: v.v0 + v.a * v.Dt, Dx: v.v0 * v.Dt + (v.a * v.Dt ** 2) / 2, ...v }),
    traps: [TRAP_ERB],
  },
  {
    id: 'optrekken-a', theme: 'beweging', level: 1, title: 'Hoe snel versnelt de auto?',
    text: 'Een auto rijdt aan {v0}. Na {Dt} rijdt de auto {v}. Hoe groot is de versnelling, als die constant is?',
    givens: [range('v0', 'beginsnelheid', 2, 10, 1), range('v', 'eindsnelheid', 15, 30, 1), range('Dt', 'tijdsduur', 4, 12, 1)],
    asked: 'a', askedLabel: 'versnelling',
    truth: (v) => ({ a: (v.v - v.v0) / v.Dt, Dx: ((v.v0 + v.v) * v.Dt) / 2, ...v }),
    traps: [TRAP_ERB],
  },
  {
    id: 'startbaan', theme: 'beweging', level: 1, title: 'De startbaan',
    text: 'Een vliegtuig vertrekt vanuit rust ({v0}) en versnelt gelijkmatig over een startbaan van {Dx}, tot het {v} haalt. Hoe groot is de versnelling?',
    givens: [REST, range('v', 'snelheid bij het opstijgen', 60, 80, 1), range('Dx', 'lengte van de startbaan', 1200, 2000, 100)],
    asked: 'a', askedLabel: 'versnelling',
    truth: (v) => {
      const a = (v.v ** 2 - v.v0 ** 2) / (2 * v.Dx);
      return { a, Dt: (v.v - v.v0) / a, ...v };
    },
    traps: [TRAP_ERB],
  },
  {
    id: 'val-tijd', theme: 'beweging', level: 1, title: 'Een steen in het water',
    text: 'Je laat een steen vallen van een brug van {h} hoog. Hoelang duurt de val? Verwaarloos de luchtweerstand.',
    givens: [range('h', 'hoogte van de brug', 5, 45, 5), g],
    asked: 'Dt', askedLabel: 'valtijd',
    truth: (v) => ({ Dt: Math.sqrt((2 * v.h) / v.g), ...v }),
  },
  {
    id: 'worp', theme: 'beweging', level: 2, title: 'De knikker van de tafel',
    text: 'Een knikker rolt met {v0} van een tafel van {h} hoog. Hoe ver van de tafel komt de knikker op de grond?',
    givens: [range('h', 'hoogte van de tafel', 0.8, 1.2, 0.05), range('v0', 'snelheid van de knikker', 1.5, 4, 0.1), g],
    asked: 'Dx', askedLabel: 'horizontale afstand',
    truth: (v) => {
      const Dt = Math.sqrt((2 * v.h) / v.g);
      return { Dt, Dx: v.v0 * Dt, ...v };
    },
  },
  {
    id: 'optrekken-afstand', theme: 'beweging', level: 2, title: 'De invoegstrook',
    text: 'Een auto rijdt aan {v0} en versnelt gelijkmatig tot {v} in {Dt}. Welke afstand legt de auto daarbij af?',
    givens: [range('v0', 'beginsnelheid', 4, 12, 1), range('v', 'eindsnelheid', 20, 30, 1), range('Dt', 'tijdsduur', 5, 12, 1)],
    asked: 'Dx', askedLabel: 'afgelegde afstand',
    truth: (v) => {
      const a = (v.v - v.v0) / v.Dt;
      return { a, Dx: v.v0 * v.Dt + (a * v.Dt ** 2) / 2, ...v };
    },
    traps: [TRAP_ERB],
  },
  {
    id: 'worp-hoogte', theme: 'beweging', level: 2, title: 'Van het terras',
    text: 'Een bal rolt met {v0} over de rand van een terras en komt {Dx} verder op de grond terecht. Hoe hoog is het terras?',
    givens: [range('Dx', 'horizontale afstand', 1, 3, 0.1), range('v0', 'snelheid van de bal', 2, 5, 0.1), g],
    asked: 'h', askedLabel: 'hoogte van het terras',
    truth: (v) => {
      const Dt = v.Dx / v.v0;
      return { Dt, h: (v.g * Dt ** 2) / 2, ...v };
    },
  },
  {
    id: 'trein-optrekken', theme: 'beweging', level: 3, title: 'De trein trekt op',
    text: 'Een trein van {m} vertrekt vanuit rust. De locomotief trekt met {F_m} en de wrijvingskracht is {F_w}. Hoe ver rijdt de trein tot hij {v} haalt?',
    givens: [range('m', 'massa van de trein', 200000, 400000, 10000), range('F_m', 'trekkracht', 150000, 300000, 10000), range('F_w', 'wrijvingskracht', 20000, 60000, 5000), range('v', 'eindsnelheid', 10, 25, 1), REST],
    asked: 'Dx', askedLabel: 'afgelegde afstand',
    truth: (v) => {
      const F_res = v.F_m - v.F_w;
      const a = F_res / v.m;
      return { F_res, a, Dx: (v.v ** 2 - v.v0 ** 2) / (2 * a), Dt: (v.v - v.v0) / a, ...v };
    },
  },
  {
    id: 'fietswiel', theme: 'beweging', level: 3, title: 'Het fietswiel',
    text: 'Een fietser rijdt aan een constante snelheid. Het wiel heeft een straal van {r} en draait {f} keer per seconde rond. Hoe ver rijdt de fietser in {Dt}?',
    givens: [range('r', 'straal van het wiel', 0.3, 0.35, 0.01), range('f', 'toeren per seconde', 2, 4, 0.1), range('Dt', 'tijdsduur', 10, 60, 5)],
    asked: 'Dx', askedLabel: 'afgelegde afstand',
    truth: (v) => {
      const T = 1 / v.f;
      const speed = (2 * Math.PI * v.r) / T;
      return { T, omega: (2 * Math.PI) / T, v: speed, Dx: speed * v.Dt, ...v };
    },
  },
  {
    id: 'fiets-optrekken', theme: 'beweging', level: 4, title: 'De fietser trekt op',
    text: 'Een fietser vertrekt vanuit rust en versnelt gelijkmatig. Na {Dt} draait het wiel, met een straal van {r}, {f} keer per seconde rond. Hoe ver is de fietser dan gereden?',
    givens: [range('Dt', 'tijdsduur', 4, 10, 1), range('r', 'straal van het wiel', 0.3, 0.35, 0.01), range('f', 'toeren per seconde', 2, 4, 0.1), REST],
    asked: 'Dx', askedLabel: 'afgelegde afstand',
    truth: (v) => {
      const T = 1 / v.f;
      const speed = (2 * Math.PI * v.r) / T;
      const a = (speed - v.v0) / v.Dt;
      return { T, omega: (2 * Math.PI) / T, v: speed, a, Dx: v.v0 * v.Dt + (a * v.Dt ** 2) / 2, ...v };
    },
    traps: [TRAP_ERB],
  },
  {
    id: 'steenslinger', theme: 'beweging', level: 4, title: 'De steenslinger',
    text: 'Je laat een steen aan een touw van {r} ronddraaien in een horizontale cirkel, {h} boven de grond. De steen maakt {f} toeren per seconde. Je laat los en de steen vliegt horizontaal weg. Hoe ver vliegt hij voor hij de grond raakt?',
    givens: [range('r', 'lengte van het touw', 0.5, 1.2, 0.05), range('h', 'hoogte', 1.2, 2, 0.1), range('f', 'toeren per seconde', 1.5, 3, 0.1), g],
    asked: 'Dx', askedLabel: 'horizontale afstand',
    truth: (v) => {
      const T = 1 / v.f;
      const speed = (2 * Math.PI * v.r) / T;
      const Dt = Math.sqrt((2 * v.h) / v.g);
      return { T, omega: (2 * Math.PI) / T, v: speed, v0: speed, Dt, Dx: speed * Dt, ...v };
    },
  },

  // ---------- Krachten (11.01.06) ----------
  {
    id: 'kar', theme: 'krachten', level: 1, title: 'De kar',
    text: 'Op een kar van {m} werkt een resulterende kracht van {F_res}. Hoe groot is de versnelling van de kar?',
    givens: [range('m', 'massa van de kar', 20, 60, 5), range('F_res', 'resulterende kracht', 40, 150, 5)],
    asked: 'a', askedLabel: 'versnelling',
    truth: (v) => ({ a: v.F_res / v.m, ...v }),
  },
  {
    id: 'maan', theme: 'krachten', level: 1, title: 'Op de maan',
    text: 'Een astronaut met uitrusting heeft een massa van {m}. Op de maan is de valversnelling {g}. Hoe groot is de zwaartekracht op de astronaut?',
    givens: [range('m', 'massa van de astronaut', 70, 110, 5), fixed('g', 'valversnelling op de maan', 1.62)],
    asked: 'F_z', askedLabel: 'zwaartekracht',
    truth: (v) => ({ F_z: v.m * v.g, ...v }),
  },
  {
    id: 'optrekken-kracht', theme: 'krachten', level: 2, title: 'Vertrekken aan het verkeerslicht',
    text: 'Een auto van {m} vertrekt vanuit rust ({v0}) en rijdt na {Dt} aan {v}, met een constante versnelling. Hoe groot is de resulterende kracht op de auto?',
    givens: [range('m', 'massa van de auto', 900, 1500, 50), REST, range('v', 'eindsnelheid', 20, 30, 1), range('Dt', 'tijdsduur', 8, 14, 1)],
    asked: 'F_res', askedLabel: 'resulterende kracht',
    truth: (v) => {
      const a = (v.v - v.v0) / v.Dt;
      return { a, F_res: v.m * a, Dx: ((v.v0 + v.v) * v.Dt) / 2, ...v };
    },
    traps: [TRAP_ERB],
  },
  {
    id: 'slee', theme: 'krachten', level: 2, title: 'De slee',
    text: 'Je trekt een slee van {m} met een kracht van {F_m} over de sneeuw. De wrijvingskracht is {F_w}. Hoe groot is de versnelling van de slee?',
    givens: [range('m', 'massa van de slee', 10, 40, 5), range('F_m', 'trekkracht', 60, 150, 5), range('F_w', 'wrijvingskracht', 10, 40, 5)],
    asked: 'a', askedLabel: 'versnelling',
    truth: (v) => {
      const F_res = v.F_m - v.F_w;
      return { F_res, a: F_res / v.m, ...v };
    },
  },
  {
    id: 'veer-blok', theme: 'krachten', level: 2, title: 'Het blok aan de veer',
    text: 'Een blok van {m} ligt op een glad oppervlak, vast aan een veer met een veerconstante van {k}. Je trekt het blok {u} opzij en laat los. Hoe groot is de versnelling van het blok net na het loslaten?',
    givens: [range('m', 'massa van het blok', 0.5, 2, 0.1), range('k', 'veerconstante', 50, 200, 10), range('u', 'uitrekking', 0.02, 0.1, 0.01)],
    asked: 'a', askedLabel: 'versnelling',
    truth: (v) => {
      const F_v = v.k * v.u;
      return { F_v, F_res: F_v, a: F_v / v.m, ...v };
    },
  },
  {
    id: 'veer-massa', theme: 'krachten', level: 2, title: 'De veer',
    text: 'Je hangt een massa van {m} aan een veer met een veerconstante van {k}. Hoeveel rekt de veer uit?',
    givens: [range('m', 'massa', 0.2, 1, 0.1), range('k', 'veerconstante', 20, 100, 5), g],
    asked: 'u', askedLabel: 'uitrekking',
    truth: (v) => {
      const F = v.m * v.g;
      return { F_z: F, F_v: F, u: F / v.k, ...v };
    },
  },
  {
    id: 'kist-resultante', theme: 'krachten', level: 3, title: 'De kist',
    text: 'Je duwt een kist van {m} met een horizontale kracht van {F_m} over de vloer. De wrijvingscoëfficiënt is {mu}. Hoe groot is de resulterende kracht op de kist?',
    givens: [range('m', 'massa van de kist', 30, 80, 5), range('mu', 'wrijvingscoëfficiënt', 0.2, 0.5, 0.05), range('F_m', 'duwkracht', 400, 600, 10), g],
    asked: 'F_res', askedLabel: 'resulterende kracht',
    truth: sliding,
    traps: [TRAP_FZ_RES],
  },
  {
    id: 'kist-versnelling', theme: 'krachten', level: 4, title: 'De kist versnelt',
    text: 'Je duwt een kist van {m} met een horizontale kracht van {F_m} over de vloer. De wrijvingscoëfficiënt is {mu}. Hoe groot is de versnelling van de kist?',
    givens: [range('m', 'massa van de kist', 30, 80, 5), range('mu', 'wrijvingscoëfficiënt', 0.2, 0.5, 0.05), range('F_m', 'duwkracht', 400, 600, 10), g],
    asked: 'a', askedLabel: 'versnelling',
    truth: sliding,
    traps: [TRAP_FZ_RES],
  },
  {
    id: 'veerunster', theme: 'krachten', level: 3, title: 'De kist aan de veerunster',
    text: 'Je trekt een kist van {m} over de vloer met een veerunster. De veer heeft een veerconstante van {k} en is {u} uitgerekt. De wrijvingskracht is {F_w}. Hoe groot is de versnelling van de kist?',
    givens: [range('m', 'massa van de kist', 10, 30, 1), range('k', 'veerconstante', 1000, 3000, 100), range('u', 'uitrekking', 0.1, 0.2, 0.01), range('F_w', 'wrijvingskracht', 30, 80, 5)],
    asked: 'a', askedLabel: 'versnelling',
    truth: (v) => {
      const F_v = v.k * v.u;
      const F_res = F_v - v.F_w;
      return { F_v, F_m: F_v, F_res, a: F_res / v.m, ...v };
    },
  },
  {
    id: 'veerunster-wrijving', theme: 'krachten', level: 4, title: 'Veerunster en wrijving',
    text: 'Je trekt een kist van {m} over de vloer met een veerunster. De veer heeft een veerconstante van {k} en is {u} uitgerekt. De wrijvingscoëfficiënt is {mu}. Hoe groot is de resulterende kracht op de kist?',
    givens: [range('m', 'massa van de kist', 10, 25, 1), range('k', 'veerconstante', 1000, 3000, 100), range('u', 'uitrekking', 0.12, 0.2, 0.01), range('mu', 'wrijvingscoëfficiënt', 0.2, 0.4, 0.05), g],
    asked: 'F_res', askedLabel: 'resulterende kracht',
    truth: (v) => {
      const F_v = v.k * v.u;
      return { F_v, ...sliding({ ...v, F_m: F_v }), F_m: F_v, ...v };
    },
  },

  // ---------- Statica (11.01.05) ----------
  {
    id: 'moersleutel', theme: 'statica', level: 1, title: 'De moersleutel',
    text: 'Je draait een moer los met een moersleutel van {r} lang. Je duwt loodrecht op het uiteinde met een kracht van {F}. Hoe groot is het krachtmoment?',
    givens: [range('r', 'lengte van de moersleutel', 0.15, 0.4, 0.01), range('F', 'kracht', 50, 300, 10)],
    asked: 'Mmom', askedLabel: 'krachtmoment',
    truth: (v) => ({ Mmom: v.F * v.r, ...v }),
  },
  {
    id: 'wip', theme: 'statica', level: 1, title: 'De wip',
    text: 'Een kind dat {F_1} weegt, zit op een wip, {r_1} van het draaipunt. Aan de andere kant zit een kind dat {F_2} weegt. Hoe ver van het draaipunt moet dat kind zitten, zodat de wip in evenwicht is?',
    givens: [range('F_1', 'gewicht van het eerste kind', 250, 400, 10), range('r_1', 'afstand van het eerste kind', 1, 2, 0.1), range('F_2', 'gewicht van het tweede kind', 300, 500, 10)],
    asked: 'r_2', askedLabel: 'afstand tot het draaipunt',
    truth: (v) => ({ r_2: (v.F_1 * v.r_1) / v.F_2, ...v }),
  },
  {
    id: 'kruiwagen', theme: 'statica', level: 1, title: 'De kruiwagen',
    text: 'In een kruiwagen ligt een lading die {F_2} weegt, {r_2} van de as van het wiel. Je tilt de handvatten op, {r_1} van de as. Hoe groot is de kracht die je uitoefent?',
    givens: [range('F_2', 'gewicht van de lading', 400, 1000, 20), range('r_2', 'afstand van de lading tot de as', 0.3, 0.6, 0.05), range('r_1', 'afstand van de handvatten tot de as', 1.2, 1.6, 0.05)],
    asked: 'F_1', askedLabel: 'kracht op de handvatten',
    truth: (v) => ({ F_1: (v.F_2 * v.r_2) / v.r_1, ...v }),
  },
  {
    id: 'kruiwagen-zand', theme: 'statica', level: 2, title: 'Zand in de kruiwagen',
    text: 'In een kruiwagen ligt {m} zand, {r_2} van de as van het wiel. Je tilt de handvatten op, {r_1} van de as. Hoe groot is de kracht die je uitoefent?',
    givens: [range('m', 'massa van het zand', 40, 100, 5), range('r_2', 'afstand van het zand tot de as', 0.3, 0.6, 0.05), range('r_1', 'afstand van de handvatten tot de as', 1.2, 1.6, 0.05), g],
    asked: 'F_1', askedLabel: 'kracht op de handvatten',
    truth: (v) => {
      const F = v.m * v.g;
      return { F_z: F, F_2: F, F_1: (F * v.r_2) / v.r_1, ...v };
    },
  },
  {
    id: 'uithangbord', theme: 'statica', level: 2, title: 'Het uithangbord',
    text: 'Een uithangbord van {m} hangt aan het uiteinde van een horizontale arm, {r} van de muur. Hoe groot is het krachtmoment van het gewicht van het bord ten opzichte van de muur?',
    givens: [range('m', 'massa van het bord', 5, 30, 1), range('r', 'lengte van de arm', 0.5, 1.5, 0.1), g],
    asked: 'Mmom', askedLabel: 'krachtmoment',
    truth: (v) => {
      const F = v.m * v.g;
      return { F_z: F, F, Mmom: F * v.r, ...v };
    },
  },
  {
    id: 'steen-onder-water', theme: 'statica', level: 1, title: 'De steen onder water',
    text: 'Een steen met een volume van {V} ligt op de bodem van een vijver. Water heeft een dichtheid van {rho}. Hoe groot is de archimedeskracht op de steen?',
    givens: [range('V', 'volume van de steen', 0.001, 0.01, 0.0005), fixed('rho', 'dichtheid van water', 1000), g],
    asked: 'F_A', askedLabel: 'archimedeskracht',
    truth: (v) => ({ F_A: v.rho * v.V * v.g, ...v }),
  },
  {
    id: 'ponton', theme: 'statica', level: 2, title: 'Het ponton',
    text: 'Een ponton met zijn lading drijft op een rivier en verplaatst {V} water. Water heeft een dichtheid van {rho}. Hoe groot is de massa van het ponton met zijn lading?',
    givens: [range('V', 'verplaatst volume', 2, 8, 0.5), fixed('rho', 'dichtheid van water', 1000), g],
    asked: 'm', askedLabel: 'massa',
    truth: (v) => {
      const F = v.rho * v.V * v.g;
      return { F_A: F, F_z: F, m: v.rho * v.V, ...v };
    },
  },
  {
    id: 'steen-weegt-onder-water', theme: 'statica', level: 3, title: 'Lichter onder water',
    text: 'Een steen van {m} met een volume van {V} hangt helemaal onder water. Water heeft een dichtheid van {rho}. Hoe groot is het schijnbaar gewicht van de steen onder water?',
    givens: [range('m', 'massa van de steen', 2.5, 6, 0.1), range('V', 'volume van de steen', 0.0008, 0.0015, 0.0001), WATER, g],
    asked: 'F_s', askedLabel: 'schijnbaar gewicht',
    truth: (v) => underWater(v),
  },
  {
    id: 'boei-onder-water', theme: 'statica', level: 3, title: 'De boei onder water',
    text: 'Een balk kan draaien rond een scharnier. Onder de balk zit een boei met een volume van {V}, {r_2} van het scharnier. De boei is helemaal onder water en duwt de balk omhoog. Aan dezelfde kant hangt een gewicht aan de balk, {r_1} van het scharnier, dat de balk in evenwicht houdt. Welke massa heeft dat gewicht? Water heeft een dichtheid van {rho}. Verwaarloos de massa van de boei en van de balk.',
    givens: [range('V', 'volume van de boei', 0.01, 0.05, 0.005), range('r_2', 'afstand van de boei', 0.5, 1.5, 0.1), range('r_1', 'afstand van het gewicht', 1.6, 3, 0.1), WATER, g],
    asked: 'm', askedLabel: 'massa van het gewicht',
    truth: (v) => {
      const F_A = v.rho * v.V * v.g;
      const F_1 = (F_A * v.r_2) / v.r_1;
      return { F_A, F_2: F_A, F_1, F_z: F_1, m: F_1 / v.g, ...v };
    },
  },
  {
    id: 'unster-onder-water', theme: 'statica', level: 4, title: 'De unster onder water',
    text: 'Een steen van {m} met een volume van {V} hangt aan een veer met een veerconstante van {k}. De steen zit helemaal onder water. Water heeft een dichtheid van {rho}. Hoeveel is de veer uitgerekt?',
    givens: [range('m', 'massa van de steen', 2.5, 6, 0.1), range('V', 'volume van de steen', 0.0008, 0.0015, 0.0001), range('k', 'veerconstante', 500, 1500, 50), WATER, g],
    asked: 'u', askedLabel: 'uitrekking',
    truth: (v) => {
      const w = underWater(v);
      return { ...w, F_v: w.F_s, u: w.F_s / v.k, ...v };
    },
  },
  {
    id: 'anker-aan-hefboom', theme: 'statica', level: 4, title: 'Het anker aan de hefboom',
    text: 'Een anker van {m} met een volume van {V} hangt onder water aan het uiteinde van een hefboom, {r_2} van het draaipunt. Aan de andere kant duw je, {r_1} van het draaipunt. Met welke kracht houd je het anker in evenwicht? Water heeft een dichtheid van {rho}.',
    givens: [range('m', 'massa van het anker', 20, 60, 1), range('V', 'volume van het anker', 0.003, 0.006, 0.0005), range('r_2', 'afstand van het anker', 0.5, 1, 0.1), range('r_1', 'afstand van je hand', 1.5, 3, 0.1), WATER, g],
    asked: 'F_1', askedLabel: 'kracht van je hand',
    truth: (v) => {
      const w = underWater(v);
      return { ...w, F_2: w.F_s, F_1: (w.F_s * v.r_2) / v.r_1, ...v };
    },
  },

  // ---------- Cirkelbeweging (11.01.08) ----------
  {
    id: 'draaimolen', theme: 'cirkelbeweging', level: 1, title: 'De draaimolen',
    text: 'Een kind zit op een draaimolen, {r} van het midden. Eén toer duurt {T}. Hoe snel beweegt het kind?',
    givens: [range('r', 'afstand tot het midden', 2, 6, 0.5), range('T', 'omlooptijd', 4, 12, 1)],
    asked: 'v', askedLabel: 'baansnelheid',
    truth: (v) => {
      const vel = (2 * Math.PI * v.r) / v.T;
      return { v: vel, omega: (2 * Math.PI) / v.T, f: 1 / v.T, a_c: vel ** 2 / v.r, ...v };
    },
  },
  {
    id: 'ventilator', theme: 'cirkelbeweging', level: 1, title: 'De ventilator',
    text: 'De schoepen van een ventilator draaien één toer in {T}. Hoe groot is hun hoeksnelheid?',
    givens: [range('T', 'omlooptijd', 0.02, 0.1, 0.01)],
    asked: 'omega', askedLabel: 'hoeksnelheid',
    truth: (v) => ({ omega: (2 * Math.PI) / v.T, f: 1 / v.T, ...v }),
    traps: [TRAP_F_OMEGA],
  },
  {
    id: 'centrifuge', theme: 'cirkelbeweging', level: 2, title: 'De centrifuge',
    text: 'In een centrifuge draait een proefbuisje rond op {r} van de as. Eén toer duurt {T}. Hoe groot is de centripetale versnelling van het buisje?',
    givens: [range('r', 'afstand tot de as', 0.1, 0.3, 0.05), range('T', 'omlooptijd', 0.01, 0.05, 0.005)],
    asked: 'a_c', askedLabel: 'centripetale versnelling',
    truth: (v) => {
      const vel = (2 * Math.PI * v.r) / v.T;
      return { v: vel, a_c: vel ** 2 / v.r, omega: (2 * Math.PI) / v.T, f: 1 / v.T, ...v };
    },
  },
  {
    id: 'bocht', theme: 'cirkelbeweging', level: 1, title: 'De bocht',
    text: 'Een auto van {m} neemt aan {v} een bocht met een straal van {r}. Hoe groot is de centripetale kracht op de auto?',
    givens: [range('m', 'massa van de auto', 800, 1400, 50), range('v', 'snelheid', 10, 25, 1), range('r', 'straal van de bocht', 40, 120, 10)],
    asked: 'F_c', askedLabel: 'centripetale kracht',
    truth: (v) => ({ F_c: (v.m * v.v ** 2) / v.r, a_c: v.v ** 2 / v.r, ...v }),
  },
  {
    id: 'slinger', theme: 'cirkelbeweging', level: 3, title: 'De bal aan een touw',
    text: 'Je slingert een bal van {m} aan een touw rond in een horizontale cirkel met een straal van {r}. De bal draait rond met een frequentie van {f}. Hoe groot is de centripetale kracht op de bal?',
    givens: [range('m', 'massa van de bal', 0.5, 2, 0.1), range('r', 'lengte van het touw', 0.8, 1.6, 0.1), range('f', 'frequentie', 0.5, 2, 0.1)],
    asked: 'F_c', askedLabel: 'centripetale kracht',
    truth: (v) => {
      const T = 1 / v.f;
      const vel = (2 * Math.PI * v.r) / T;
      return { T, v: vel, omega: 2 * Math.PI * v.f, a_c: vel ** 2 / v.r, F_c: (v.m * vel ** 2) / v.r, ...v };
    },
    traps: [TRAP_F_OMEGA],
  },
  {
    id: 'wasmachine', theme: 'cirkelbeweging', level: 2, title: 'De wasmachine',
    text: 'Bij het centrifugeren draait de trommel van een wasmachine met een frequentie van {f}. Hoe groot is de hoeksnelheid van de trommel?',
    givens: [range('f', 'frequentie', 10, 20, 1)],
    asked: 'omega', askedLabel: 'hoeksnelheid',
    truth: (v) => {
      const T = 1 / v.f;
      return { T, omega: (2 * Math.PI) / T, ...v };
    },
    traps: [TRAP_F_OMEGA],
  },
  {
    id: 'kettingcarrousel', theme: 'cirkelbeweging', level: 3, title: 'De kettingcarrousel',
    text: 'Een kettingcarrousel draait {f} keer per seconde rond. Een stoeltje beschrijft een cirkel met een straal van {r}. Hoe groot is de centripetale versnelling van het stoeltje?',
    givens: [range('f', 'toeren per seconde', 0.12, 0.2, 0.01), range('r', 'straal van de cirkel', 5, 8, 0.5)],
    asked: 'a_c', askedLabel: 'centripetale versnelling',
    truth: (v) => {
      const T = 1 / v.f;
      const speed = (2 * Math.PI * v.r) / T;
      return { T, omega: (2 * Math.PI) / T, v: speed, a_c: speed ** 2 / v.r, ...v };
    },
  },
  {
    id: 'blokje-aan-veer', theme: 'cirkelbeweging', level: 4, title: 'Het blokje aan de veer',
    text: 'Een blokje van {m} draait op een glad tafelblad in een cirkel met een straal van {r}. Het hangt vast aan een veer met een veerconstante van {k}, die {u} uitgerekt is. Hoeveel toeren per seconde maakt het blokje?',
    givens: [range('m', 'massa van het blokje', 0.1, 0.5, 0.05), range('r', 'straal van de cirkel', 0.2, 0.5, 0.05), range('k', 'veerconstante', 50, 200, 10), range('u', 'uitrekking', 0.02, 0.08, 0.01)],
    asked: 'f', askedLabel: 'toeren per seconde',
    truth: (v) => {
      const F_v = v.k * v.u;
      const speed = Math.sqrt((F_v * v.r) / v.m);
      return { F_v, v: speed, ...circle(F_v, v.m, v.r, speed), ...v };
    },
  },
  {
    id: 'muntstuk', theme: 'cirkelbeweging', level: 4, title: 'Het muntstuk op de draaischijf',
    text: 'Een muntstuk ligt op een draaischijf, {r} van het midden. De wrijvingscoëfficiënt is {mu}. Hoelang moet één omwenteling minstens duren, zodat het muntstuk blijft liggen?',
    givens: [range('r', 'afstand tot het midden', 0.05, 0.15, 0.01), range('mu', 'wrijvingscoëfficiënt', 0.2, 0.6, 0.05), g],
    asked: 'T', askedLabel: 'kortste omlooptijd',
    truth: (v) => {
      const m = 0.005;
      const F_z = m * v.g;
      const F_w = v.mu * F_z;
      const speed = Math.sqrt((F_w * v.r) / m);
      return { m, F_z, F_N: F_z, F_w, v: speed, ...circle(F_w, m, v.r, speed), ...v };
    },
  },

  // ---------- Gravitatie (11.01.13) ----------
  {
    id: 'aarde-maan', theme: 'gravitatie', level: 1, title: 'Aarde en maan',
    text: 'De maan ({m}) draait rond de aarde ({M}) op een afstand van {r}. Hoe groot is de gravitatiekracht tussen de aarde en de maan?',
    givens: [fixed('m', 'massa van de maan', 7.35e22), EARTH, range('r', 'afstand aarde–maan', 3.7e8, 4e8, 1e6), G],
    asked: 'F_g', askedLabel: 'gravitatiekracht',
    truth: (v) => ({ F_g: (v.G * v.m * v.M) / v.r ** 2, ...v }),
  },
  {
    id: 'g-planeet', theme: 'gravitatie', level: 1, title: 'Een vreemde planeet',
    text: 'Een planeet heeft een massa van {M} en een straal van {r}. Hoe groot is de valversnelling aan het oppervlak?',
    givens: [range('M', 'massa van de planeet', 5e23, 7e23, 1e22), range('r', 'straal van de planeet', 3.2e6, 3.6e6, 1e5), G],
    asked: 'g', askedLabel: 'valversnelling',
    truth: (v) => ({ g: (v.G * v.M) / v.r ** 2, ...v }),
  },
  {
    id: 'massa-planeet', theme: 'gravitatie', level: 1, title: 'De planeet wegen',
    text: 'Een planeet heeft een straal van {r}. Aan het oppervlak is de valversnelling {g}. Hoe groot is de massa van de planeet?',
    givens: [range('g', 'valversnelling aan het oppervlak', 3, 12, 0.1), range('r', 'straal van de planeet', 3e6, 7e6, 1e5), G],
    asked: 'M', askedLabel: 'massa van de planeet',
    truth: (v) => ({ M: (v.g * v.r ** 2) / v.G, ...v }),
  },
  {
    id: 'satelliet-v', theme: 'gravitatie', level: 2, title: 'De satelliet: hoe snel?',
    text: 'Een satelliet draait in een cirkelbaan rond de aarde ({M}), op {r} van het middelpunt van de aarde. Hoe snel beweegt de satelliet?',
    givens: [range('r', 'straal van de baan', 6.7e6, 7.5e6, 1e4), EARTH, G],
    asked: 'v', askedLabel: 'baansnelheid',
    truth: (v) => ({ ...orbit(v.r, v.M, v.G), ...v }),
  },
  {
    id: 'satelliet-T', theme: 'gravitatie', level: 3, title: 'De satelliet: één omloop',
    text: 'Een satelliet draait in een cirkelbaan rond de aarde ({M}), op {r} van het middelpunt van de aarde. Hoelang duurt één omloop?',
    givens: [range('r', 'straal van de baan', 6.7e6, 7.5e6, 1e4), EARTH, G],
    asked: 'T', askedLabel: 'omlooptijd',
    truth: (v) => ({ ...orbit(v.r, v.M, v.G), ...v }),
  },
  {
    id: 'geostationair', theme: 'gravitatie', level: 3, title: 'De geostationaire satelliet',
    text: 'Een geostationaire satelliet draait in {T} één keer rond de aarde ({M}), even snel als de aarde zelf draait. Hoe ver van het middelpunt van de aarde draait de satelliet?',
    givens: [fixed('T', 'omlooptijd (één sterrendag)', 86164), EARTH, G],
    asked: 'r', askedLabel: 'straal van de baan',
    truth: (v) => {
      const r = Math.cbrt((v.G * v.M * v.T ** 2) / (4 * Math.PI ** 2));
      return { ...orbit(r, v.M, v.G), ...v };
    },
  },
  {
    id: 'satelliet-f', theme: 'gravitatie', level: 4, title: 'De satelliet: omlopen per seconde',
    text: 'Een satelliet draait in een cirkelbaan rond de aarde ({M}), op {r} van het middelpunt van de aarde. Hoeveel omlopen maakt de satelliet per seconde?',
    givens: [range('r', 'straal van de baan', 6.7e6, 7.5e6, 1e4), EARTH, G],
    asked: 'f', askedLabel: 'frequentie',
    truth: (v) => ({ ...orbit(v.r, v.M, v.G), ...v }),
  },

  {
    id: 'meteoriet', theme: 'gravitatie', level: 1, title: 'De meteoriet',
    text: 'Een meteoriet van {m} ondervindt hoog boven de aarde een gravitatiekracht van {F_g}. Hoe groot is de gravitatieveldsterkte op die plaats?',
    givens: [range('m', 'massa van de meteoriet', 100, 200, 10), range('F_g', 'gravitatiekracht', 200, 900, 10)],
    asked: 'g', askedLabel: 'gravitatieveldsterkte',
    truth: (v) => ({ g: v.F_g / v.m, ...v }),
  },
  {
    id: 'gewicht-op-mars', theme: 'gravitatie', level: 2, title: 'Gewicht op Mars',
    text: 'Een astronaut van {m} staat op Mars. Mars heeft een massa van {M} en een straal van {r}. Hoe groot is de zwaartekracht op de astronaut?',
    givens: [range('m', 'massa van de astronaut', 60, 110, 1), fixed('M', 'massa van Mars', 6.42e23), fixed('r', 'straal van Mars', 3.39e6), G],
    asked: 'F_z', askedLabel: 'zwaartekracht',
    truth: (v) => {
      const gm = (v.G * v.M) / v.r ** 2;
      return { g: gm, F_z: v.m * gm, F_g: v.m * gm, ...v };
    },
  },
  {
    id: 'satelliet-uit-g', theme: 'gravitatie', level: 4, title: 'Omlopen per seconde',
    text: 'Een satelliet draait in een cirkelbaan met een straal van {r}. Op die hoogte is de gravitatieveldsterkte {g}. Hoeveel omlopen maakt de satelliet per seconde?',
    givens: [range('r', 'straal van de baan', 6.7e6, 8e6, 1e4), range('g', 'gravitatieveldsterkte', 6, 9, 0.1)],
    asked: 'f', askedLabel: 'omlopen per seconde',
    truth: (v) => {
      const m = 1000;
      const F = m * v.g;
      const speed = Math.sqrt(v.g * v.r);
      return { m, F_z: F, F_g: F, v: speed, ...circle(F, m, v.r, speed), ...v };
    },
  },

  // ---------- Energie (11.01.03) ----------
  {
    id: 'bal-val', theme: 'energie', level: 2, title: 'De vallende bal',
    text: 'Je laat een bal vallen van een dak van {h} hoog. Met welke snelheid komt de bal beneden aan? Verwaarloos de luchtweerstand.',
    givens: [range('h', 'hoogte van het dak', 5, 30, 1), g],
    asked: 'v', askedLabel: 'snelheid beneden',
    truth: (v) => {
      const m = 0.5;
      const E = m * v.g * v.h;
      return { m, E_p: E, E_k: E, v: Math.sqrt(2 * v.g * v.h), ...v };
    },
  },
  {
    id: 'lift', theme: 'energie', level: 2, title: 'De lift',
    text: 'Een lift van {m} gaat in {Dt} aan een constante snelheid {h} omhoog. Welk vermogen levert de motor?',
    givens: [range('m', 'massa van de lift', 500, 1200, 50), range('h', 'hoogte', 10, 40, 5), range('Dt', 'tijdsduur', 10, 40, 5), g],
    asked: 'P', askedLabel: 'vermogen',
    truth: (v) => {
      const W = v.m * v.g * v.h;
      return { W, E_p: W, P: W / v.Dt, ...v };
    },
  },
  {
    id: 'veerkanon', theme: 'energie', level: 2, title: 'Het veerkanon',
    text: 'Een speelgoedkanon schiet een balletje van {m} weg met een veer. De veerconstante is {k} en de veer was {u} ingedrukt. Met welke snelheid vertrekt het balletje?',
    givens: [range('k', 'veerconstante', 200, 600, 20), range('u', 'indrukking van de veer', 0.05, 0.15, 0.01), range('m', 'massa van het balletje', 0.02, 0.1, 0.01)],
    asked: 'v', askedLabel: 'snelheid',
    truth: (v) => {
      const E = (v.k * v.u ** 2) / 2;
      return { E_el: E, E_k: E, v: v.u * Math.sqrt(v.k / v.m), ...v };
    },
  },
  {
    id: 'arbeid', theme: 'energie', level: 1, title: 'De kast verschuiven',
    text: 'Je duwt een kast met een kracht van {F} over een afstand van {Dx}. Hoeveel arbeid lever je?',
    givens: [range('F', 'kracht', 50, 300, 10), range('Dx', 'verplaatsing', 2, 20, 1)],
    asked: 'W', askedLabel: 'arbeid',
    truth: (v) => ({ W: v.F * v.Dx, ...v }),
  },
  {
    id: 'achtbaan', theme: 'energie', level: 2, title: 'De achtbaan',
    text: 'Een karretje van een achtbaan rijdt onderaan een helling aan {v}. Hoe hoog kan het karretje de helling oprijden? Verwaarloos de wrijving.',
    givens: [range('v', 'snelheid onderaan', 10, 30, 1), g],
    asked: 'h', askedLabel: 'hoogte',
    truth: (v) => {
      const m = 500;
      const E = (m * v.v ** 2) / 2;
      return { m, E_k: E, E_p: E, h: v.v ** 2 / (2 * v.g), ...v };
    },
  },
  {
    id: 'paard-slee', theme: 'energie', level: 3, title: 'Het paard en de slee',
    text: 'Een paard trekt een slee van {m} aan een constante snelheid van {v} over de sneeuw. De wrijvingscoëfficiënt is {mu}. Welk vermogen levert het paard?',
    givens: [range('m', 'massa van de slee', 100, 300, 10), range('mu', 'wrijvingscoëfficiënt', 0.05, 0.2, 0.01), range('v', 'snelheid', 1, 3, 0.1), g],
    asked: 'P', askedLabel: 'vermogen',
    truth: (v) => {
      const F_z = v.m * v.g;
      const F = v.mu * F_z;
      return { F_z, F_N: F_z, F_w: F, F, F_m: F, P: F * v.v, ...v };
    },
    traps: [TRAP_FZ_F],
  },
  {
    id: 'veer-indrukken', theme: 'energie', level: 2, title: 'De veer indrukken',
    text: 'Je drukt een veer {u} in. Op het einde is daar een kracht van {F_v} voor nodig. Hoeveel elastische energie zit er dan in de veer?',
    givens: [range('u', 'indrukking', 0.02, 0.1, 0.01), range('F_v', 'veerkracht', 20, 200, 5)],
    asked: 'E_el', askedLabel: 'elastische energie',
    truth: (v) => ({ k: v.F_v / v.u, E_el: (v.F_v * v.u) / 2, ...v }),
  },
  // ---------- Energie: rendement ----------
  {
    id: 'ledlamp', theme: 'energie', level: 1, title: 'De ledlamp',
    text: 'Een ledlamp krijgt {E_tot} elektrische energie en zet daarvan {E_nut} om in licht. Hoe groot is het rendement van de lamp?',
    givens: [range('E_tot', 'toegevoerde energie', 900, 1500, 50), range('E_nut', 'nuttige energie (licht)', 200, 450, 10)],
    asked: 'eta', askedLabel: 'rendement',
    truth: (v) => ({ eta: v.E_nut / v.E_tot, ...v }),
  },
  {
    id: 'bouwkraan', theme: 'energie', level: 2, title: 'De bouwkraan',
    text: 'Een bouwkraan tilt een betonblok van {m} {h} hoog. Het rendement van de kraan is {eta}. Hoeveel elektrische energie verbruikt de kraan?',
    givens: [range('m', 'massa van het blok', 500, 2000, 100), range('h', 'hoogte', 10, 40, 1), range('eta', 'rendement', 0.5, 0.8, 0.05), g],
    asked: 'E_tot', askedLabel: 'verbruikte energie',
    truth: (v) => {
      const E = v.m * v.g * v.h;
      return { E_p: E, E_nut: E, W: E, E_tot: E / v.eta, ...v };
    },
  },
  {
    id: 'waterkrachtcentrale', theme: 'energie', level: 3, title: 'De waterkrachtcentrale',
    text: 'In een waterkrachtcentrale valt per seconde ({Dt}) {m} water {h} naar beneden, door de turbines. Het rendement is {eta}. Welk elektrisch vermogen levert de centrale?',
    givens: [fixed('Dt', 'tijdsduur', 1), range('m', 'massa van het water', 1000, 5000, 100), range('h', 'valhoogte', 20, 100, 5), range('eta', 'rendement', 0.7, 0.9, 0.05), g],
    asked: 'P', askedLabel: 'elektrisch vermogen',
    truth: (v) => {
      const E = v.m * v.g * v.h;
      const nut = v.eta * E;
      return { E_p: E, E_tot: E, E_nut: nut, W: nut, P: nut / v.Dt, ...v };
    },
  },
  // ---------- Energie: E = m·c² ----------
  {
    id: 'kernsplijting', theme: 'energie', level: 1, title: 'Kernsplijting',
    text: 'Bij de splijting van één uraniumkern verdwijnt {m} massa. Hoeveel energie komt daarbij vrij? De lichtsnelheid is {c}.',
    givens: [range('m', 'massadefect', 2e-28, 4e-28, 1e-29), LIGHT],
    asked: 'E', askedLabel: 'vrijgekomen energie',
    truth: (v) => ({ E: v.m * v.c ** 2, ...v }),
  },
  {
    id: 'rustenergie', theme: 'energie', level: 1, title: 'Massa uit energie',
    text: 'Een deeltje heeft een rustenergie van {E}. Hoe groot is de massa van het deeltje? De lichtsnelheid is {c}.',
    givens: [range('E', 'rustenergie', 1e-11, 9e-11, 1e-12), LIGHT],
    asked: 'm', askedLabel: 'massa',
    truth: (v) => ({ m: v.E / v.c ** 2, ...v }),
  },
  {
    id: 'zon', theme: 'energie', level: 2, title: 'De zon verliest massa',
    text: 'De zon straalt een vermogen van {P} uit. Die energie komt uit kernfusie, waarbij massa verdwijnt. Hoeveel massa verliest de zon in {Dt}? De lichtsnelheid is {c}.',
    givens: [range('P', 'vermogen van de zon', 3.7e26, 3.9e26, 1e24), range('Dt', 'tijdsduur', 1, 60, 1), LIGHT],
    asked: 'm', askedLabel: 'massaverlies',
    truth: (v) => {
      const W = v.P * v.Dt;
      return { W, E: W, m: W / v.c ** 2, ...v };
    },
  },
  {
    id: 'kerncentrale', theme: 'energie', level: 2, title: 'De kerncentrale',
    text: 'In een kerncentrale wordt in één jaar ({Dt}) {m} massa omgezet in energie. Hoe groot is het gemiddelde vermogen? De lichtsnelheid is {c}.',
    givens: [range('m', 'omgezette massa', 0.5, 1.5, 0.1), fixed('Dt', 'één jaar', 3.15e7), LIGHT],
    asked: 'P', askedLabel: 'vermogen',
    truth: (v) => {
      const E = v.m * v.c ** 2;
      return { E, W: E, P: E / v.Dt, ...v };
    },
  },
  {
    id: 'lier-met-rendement', theme: 'energie', level: 4, title: 'De lier op het strand',
    text: 'Een elektrische lier trekt een boot van {m} aan een constante snelheid {Dx} ver over het strand. De wrijvingscoëfficiënt is {mu} en de lier heeft een rendement van {eta}. Hoeveel elektrische energie verbruikt de lier?',
    givens: [range('m', 'massa van de boot', 200, 800, 50), range('Dx', 'afstand', 5, 20, 1), range('mu', 'wrijvingscoëfficiënt', 0.3, 0.6, 0.05), range('eta', 'rendement', 0.5, 0.8, 0.05), g],
    asked: 'E_tot', askedLabel: 'verbruikte energie',
    truth: (v) => {
      const F_z = v.m * v.g;
      const F_w = v.mu * F_z;
      const W = F_w * v.Dx;
      return { F_z, F_N: F_z, F_w, F: F_w, W, E_nut: W, E_tot: W / v.eta, ...v };
    },
  },
  {
    id: 'remweg', theme: 'energie', level: 4, title: 'De remweg',
    text: 'Een auto van {m} rijdt {v} en remt tot stilstand. De wrijvingscoëfficiënt tussen de banden en de weg is {mu}. Hoe lang is de remweg?',
    givens: [range('m', 'massa van de auto', 800, 1600, 50), range('v', 'snelheid', 10, 30, 1), range('mu', 'wrijvingscoëfficiënt', 0.5, 0.9, 0.05), g],
    asked: 'Dx', askedLabel: 'remweg',
    truth: (v) => {
      const F_z = v.m * v.g;
      const F_w = v.mu * F_z;
      const E = (v.m * v.v ** 2) / 2;
      return { F_z, F_N: F_z, F_w, F: F_w, E_k: E, W: E, Dx: E / F_w, ...v };
    },
  },

  // ---------- Gassen (11.01.01) ----------
  {
    id: 'gasfles', theme: 'gassen', level: 1, title: 'De gasfles',
    text: 'Een gasfles van {V} bevat {n} gas bij een temperatuur van {Tk}. Hoe groot is de druk in de fles? De gasconstante is {Rgas}.',
    givens: [range('V', 'volume van de fles', 0.01, 0.05, 0.005), range('n', 'stofhoeveelheid', 5, 50, 1), range('Tk', 'temperatuur', 280, 310, 1), R_GAS],
    asked: 'p', askedLabel: 'druk',
    truth: (v) => ({ p: (v.n * v.Rgas * v.Tk) / v.V, ...v }),
  },
  {
    id: 'weerballon', theme: 'gassen', level: 1, title: 'De weerballon',
    text: 'Een weerballon bevat {n} helium bij een druk van {p} en een temperatuur van {Tk}. Hoe groot is het volume van de ballon? De gasconstante is {Rgas}.',
    givens: [range('n', 'stofhoeveelheid', 50, 200, 10), range('p', 'druk', 50000, 100000, 5000), range('Tk', 'temperatuur', 220, 290, 5), R_GAS],
    asked: 'V', askedLabel: 'volume',
    truth: (v) => ({ V: (v.n * v.Rgas * v.Tk) / v.p, ...v }),
  },
  {
    id: 'fietspomp', theme: 'gassen', level: 1, title: 'De fietspomp',
    text: 'Een fietspomp bevat {V_1} lucht bij een druk van {p_1} en een temperatuur van {T_1}. Je drukt de lucht samen tot {V_2}, en ze warmt op tot {T_2}. Hoe groot is de druk nu?',
    givens: [
      range('V_1', 'beginvolume', 0.0002, 0.0005, 0.00005), fixed('p_1', 'begindruk', 100000), range('T_1', 'begintemperatuur', 285, 295, 1),
      range('V_2', 'eindvolume', 0.00005, 0.0001, 0.00001), range('T_2', 'eindtemperatuur', 300, 330, 1),
    ],
    asked: 'p_2', askedLabel: 'einddruk',
    truth: (v) => ({ p_2: (v.p_1 * v.V_1 * v.T_2) / (v.T_1 * v.V_2), ...v }),
  },
  {
    id: 'duikfles', theme: 'gassen', level: 2, title: 'De duikfles',
    text: 'Een duikfles van {V} bevat {m} zuurstof bij {Tk}. Zuurstof heeft een molaire massa van {Mmol}. Hoe groot is de druk in de fles? De gasconstante is {Rgas}.',
    givens: [range('V', 'volume van de fles', 0.01, 0.015, 0.001), range('m', 'massa van de zuurstof', 1, 3, 0.1), range('Tk', 'temperatuur', 285, 300, 1), fixed('Mmol', 'molaire massa van zuurstof', 0.032), R_GAS],
    asked: 'p', askedLabel: 'druk',
    truth: (v) => {
      const n = v.m / v.Mmol;
      return { n, p: (n * v.Rgas * v.Tk) / v.V, ...v };
    },
  },
  {
    id: 'zuiger', theme: 'gassen', level: 2, title: 'De zuiger',
    text: 'Een cilinder bevat {n} gas bij {Tk} in een volume van {V}. De zuiger heeft een oppervlakte van {A}. Met welke kracht duwt het gas op de zuiger? De gasconstante is {Rgas}.',
    givens: [range('n', 'stofhoeveelheid', 0.05, 0.5, 0.01), range('Tk', 'temperatuur', 290, 400, 5), range('V', 'volume', 0.001, 0.005, 0.0005), range('A', 'oppervlakte van de zuiger', 0.005, 0.02, 0.001), R_GAS],
    asked: 'F', askedLabel: 'kracht op de zuiger',
    truth: (v) => {
      const p = (v.n * v.Rgas * v.Tk) / v.V;
      return { p, F: p * v.A, ...v };
    },
  },
  {
    id: 'naaldhak', theme: 'gassen', level: 2, title: 'De naaldhak',
    text: 'Iemand van {m} staat even op één naaldhak, met een oppervlakte van {A}. Hoe groot is de druk op de vloer?',
    givens: [range('m', 'massa', 50, 90, 1), range('A', 'oppervlakte van de hak', 0.00005, 0.0002, 0.00001), g],
    asked: 'p', askedLabel: 'druk',
    truth: (v) => {
      const F = v.m * v.g;
      return { F_z: F, F, p: F / v.A, ...v };
    },
  },
  {
    id: 'zuiger-op-gas', theme: 'gassen', level: 3, title: 'De zuiger op het gas',
    text: 'Een zuiger van {m} met een oppervlakte van {A} rust op het gas in een verticale cilinder. Het gas heeft een volume van {V} en een temperatuur van {Tk}. Hoeveel gas zit er in de cilinder? Verwaarloos de luchtdruk. De gasconstante is {Rgas}.',
    givens: [range('m', 'massa van de zuiger', 5, 20, 1), range('A', 'oppervlakte van de zuiger', 0.005, 0.02, 0.001), range('V', 'volume van het gas', 0.001, 0.005, 0.0005), range('Tk', 'temperatuur', 280, 320, 1), R_GAS, g],
    asked: 'n', askedLabel: 'stofhoeveelheid',
    truth: (v) => {
      const F = v.m * v.g;
      const p = F / v.A;
      return { F_z: F, F, p, n: (p * v.V) / (v.Rgas * v.Tk), ...v };
    },
  },
  {
    id: 'ventiel', theme: 'gassen', level: 3, title: 'Het ventiel',
    text: 'Een gasfles van {V} bevat {m} stikstof bij {Tk}. Stikstof heeft een molaire massa van {Mmol}. Met welke kracht duwt het gas op het ventiel, dat een oppervlakte van {A} heeft? De gasconstante is {Rgas}.',
    givens: [range('V', 'volume van de fles', 0.01, 0.05, 0.005), range('m', 'massa van de stikstof', 0.5, 2, 0.1), range('Tk', 'temperatuur', 280, 300, 1), fixed('Mmol', 'molaire massa van stikstof', 0.028), range('A', 'oppervlakte van het ventiel', 0.0001, 0.0005, 0.00005), R_GAS],
    asked: 'F', askedLabel: 'kracht op het ventiel',
    truth: (v) => gasForce(v),
  },
  {
    id: 'zuurstoffles', theme: 'gassen', level: 4, title: 'De zuurstoffles',
    text: 'Een zuurstoffles van {V} bevat {m} zuurstof bij {th}. Zuurstof heeft een molaire massa van {Mmol}. Met welke kracht duwt het gas op het ventiel, dat een oppervlakte van {A} heeft? De gasconstante is {Rgas}, en 0 °C is {T0}.',
    givens: [range('V', 'volume van de fles', 0.01, 0.015, 0.001), range('m', 'massa van de zuurstof', 1, 3, 0.1), range('th', 'temperatuur', 10, 30, 1), fixed('Mmol', 'molaire massa van zuurstof', 0.032), range('A', 'oppervlakte van het ventiel', 0.0001, 0.0003, 0.00005), R_GAS, T_ZERO],
    asked: 'F', askedLabel: 'kracht op het ventiel',
    truth: (v) => gasForce({ ...v, Tk: v.th + v.T0 }),
  },
  {
    id: 'zuiger-in-graden', theme: 'gassen', level: 4, title: 'De zuiger in graden Celsius',
    text: 'Een zuiger van {m} met een oppervlakte van {A} rust op {n} gas in een verticale cilinder. Het gas is {th}. Hoe groot is het volume van het gas? Verwaarloos de luchtdruk. De gasconstante is {Rgas}, en 0 °C is {T0}.',
    givens: [range('m', 'massa van de zuiger', 5, 20, 1), range('A', 'oppervlakte van de zuiger', 0.005, 0.02, 0.001), range('n', 'stofhoeveelheid', 0.01, 0.1, 0.005), range('th', 'temperatuur', 10, 40, 1), R_GAS, T_ZERO, g],
    asked: 'V', askedLabel: 'volume',
    truth: (v) => {
      const F = v.m * v.g;
      const p = F / v.A;
      const Tk = v.th + v.T0;
      return { F_z: F, F, p, Tk, V: (v.n * v.Rgas * Tk) / p, ...v };
    },
  },

  // ---------- Warmte (11.01.02) ----------
  {
    id: 'water-opwarmen', theme: 'warmte', level: 1, title: 'Water opwarmen',
    text: 'Je warmt {m} water {DT} op. Water heeft een soortelijke warmtecapaciteit van {cw}. Hoeveel warmte is daarvoor nodig?',
    givens: [range('m', 'massa van het water', 0.5, 3, 0.1), range('DT', 'temperatuursverandering', 10, 80, 5), C_WATER],
    asked: 'Qw', askedLabel: 'warmte',
    truth: (v) => ({ Qw: v.m * v.cw * v.DT, ...v }),
  },
  {
    id: 'ijs-smelten', theme: 'warmte', level: 1, title: 'IJs smelten',
    text: 'Je laat {m} ijs van 0 °C smelten. De smeltwarmte van ijs is {L}. Hoeveel warmte is daarvoor nodig?',
    givens: [range('m', 'massa van het ijs', 0.1, 2, 0.1), fixed('L', 'smeltwarmte van ijs', 334000)],
    asked: 'Qw', askedLabel: 'warmte',
    truth: (v) => ({ Qw: v.m * v.L, ...v }),
  },
  {
    id: 'welk-metaal', theme: 'warmte', level: 1, title: 'Welk metaal?',
    text: 'Een blokje metaal van {m_1} en {th_1} valt in {m_2} water van {th_2}. Daarna zijn ze allebei {th_e}. Water heeft een soortelijke warmtecapaciteit van {c_2}. Hoe groot is die van het metaal?',
    givens: [
      range('m_1', 'massa van het metaal', 0.2, 0.5, 0.05), fixed('th_1', 'temperatuur van het metaal', 100), range('m_2', 'massa van het water', 0.2, 0.4, 0.05),
      fixed('th_2', 'temperatuur van het water', 20), fixed('c_2', 'soortelijke warmtecapaciteit van water', 4186), range('th_e', 'eindtemperatuur', 24, 30, 1),
    ],
    asked: 'c_1', askedLabel: 'soortelijke warmtecapaciteit',
    truth: (v) => ({ c_1: (v.m_2 * v.c_2 * (v.th_e - v.th_2)) / (v.m_1 * (v.th_1 - v.th_e)), ...v }),
  },
  {
    id: 'koud-water-bijgieten', theme: 'warmte', level: 1, title: 'Koud water bijgieten',
    text: 'Je hebt {m_1} thee van {th_1}. Hoeveel koud water van {th_2} giet je erbij om {th_e} te krijgen? De soortelijke warmtecapaciteit is {c_1} voor de thee en {c_2} voor het water.',
    givens: [
      range('m_1', 'massa van de thee', 0.2, 0.4, 0.02), range('th_1', 'temperatuur van de thee', 80, 95, 1), range('th_2', 'temperatuur van het koude water', 10, 20, 1),
      range('th_e', 'eindtemperatuur', 50, 65, 1), fixed('c_1', 'soortelijke warmtecapaciteit van thee', 4186), fixed('c_2', 'soortelijke warmtecapaciteit van water', 4186),
    ],
    asked: 'm_2', askedLabel: 'massa van het koude water',
    truth: (v) => ({ m_2: (v.m_1 * v.c_1 * (v.th_1 - v.th_e)) / (v.c_2 * (v.th_e - v.th_2)), ...v }),
  },
  {
    id: 'kop-thee', theme: 'warmte', level: 2, title: 'Een kop thee',
    text: 'Je warmt {m} water op van {th_b} tot {th_e}. Water heeft een soortelijke warmtecapaciteit van {cw}. Hoeveel warmte is daarvoor nodig?',
    givens: [range('m', 'massa van het water', 0.2, 0.5, 0.05), range('th_b', 'begintemperatuur', 10, 20, 1), range('th_e', 'eindtemperatuur', 70, 95, 1), C_WATER],
    asked: 'Qw', askedLabel: 'warmte',
    truth: (v) => {
      const DT = v.th_e - v.th_b;
      return { DT, Qw: v.m * v.cw * DT, ...v };
    },
  },
  {
    id: 'ijs-met-verwarming', theme: 'warmte', level: 2, title: 'IJs smelten met een verwarming',
    text: 'Een verwarmingstoestel van {P} smelt {m} ijs van 0 °C. De smeltwarmte van ijs is {L}. Hoelang duurt dat, als alle warmte naar het ijs gaat?',
    givens: [range('P', 'vermogen', 500, 2000, 100), range('m', 'massa van het ijs', 0.5, 3, 0.1), fixed('L', 'smeltwarmte van ijs', 334000)],
    asked: 'Dt', askedLabel: 'tijdsduur',
    truth: (v) => {
      const Q = v.m * v.L;
      return { Qw: Q, W: Q, Dt: Q / v.P, ...v };
    },
  },
  {
    id: 'waterkoker-tijd', theme: 'warmte', level: 3, title: 'Hoelang kookt het water?',
    text: 'Een waterkoker van {P} warmt {m} water op van {th_b} tot {th_e}. Water heeft een soortelijke warmtecapaciteit van {cw}. Hoelang duurt dat, als alle energie naar het water gaat?',
    givens: [range('P', 'vermogen', 1500, 2500, 100), range('m', 'massa van het water', 0.5, 1.5, 0.1), range('th_b', 'begintemperatuur', 10, 20, 1), fixed('th_e', 'eindtemperatuur', 100), C_WATER],
    asked: 'Dt', askedLabel: 'tijdsduur',
    truth: (v) => {
      const DT = v.th_e - v.th_b;
      const Q = v.m * v.cw * DT;
      return { DT, Qw: Q, W: Q, Dt: Q / v.P, ...v };
    },
  },
  {
    id: 'dompelaar', theme: 'warmte', level: 3, title: 'De dompelaar',
    text: 'Een dompelaar van {P} warmt {m} water van {th_b} gedurende {Dt}. Water heeft een soortelijke warmtecapaciteit van {cw}. Hoe warm is het water daarna, als alle energie naar het water gaat?',
    givens: [range('P', 'vermogen', 300, 800, 50), range('m', 'massa van het water', 1, 2, 0.1), range('th_b', 'begintemperatuur', 10, 20, 1), range('Dt', 'tijdsduur', 60, 180, 10), C_WATER],
    asked: 'th_e', askedLabel: 'eindtemperatuur',
    truth: (v) => {
      const W = v.P * v.Dt;
      const DT = W / (v.m * v.cw);
      return { W, Qw: W, DT, th_e: v.th_b + DT, ...v };
    },
  },
  {
    id: 'waterkoker-met-verlies', theme: 'warmte', level: 4, title: 'De waterkoker met verlies',
    text: 'Een waterkoker van {P} met een rendement van {eta} warmt {m} water van {th_b} gedurende {Dt}. Water heeft een soortelijke warmtecapaciteit van {cw}. Hoe warm is het water daarna?',
    givens: [range('P', 'vermogen', 1500, 2500, 100), range('eta', 'rendement', 0.7, 0.95, 0.05), range('m', 'massa van het water', 1, 1.5, 0.1), range('th_b', 'begintemperatuur', 10, 20, 1), range('Dt', 'tijdsduur', 60, 120, 10), C_WATER],
    asked: 'th_e', askedLabel: 'eindtemperatuur',
    truth: (v) => {
      const W = v.P * v.Dt;
      const Q = v.eta * W;
      const DT = Q / (v.m * v.cw);
      return { W, E_tot: W, E_nut: Q, Qw: Q, DT, th_e: v.th_b + DT, ...v };
    },
  },
  {
    id: 'koken-met-verlies', theme: 'warmte', level: 4, title: 'Koken met verlies',
    text: 'Een waterkoker van {P} met een rendement van {eta} warmt {m} water op van {th_b} tot {th_e}. Water heeft een soortelijke warmtecapaciteit van {cw}. Hoelang duurt dat?',
    givens: [range('P', 'vermogen', 1500, 2500, 100), range('eta', 'rendement', 0.7, 0.95, 0.05), range('m', 'massa van het water', 0.5, 1.5, 0.1), range('th_b', 'begintemperatuur', 10, 20, 1), fixed('th_e', 'eindtemperatuur', 100), C_WATER],
    asked: 'Dt', askedLabel: 'tijdsduur',
    truth: (v) => {
      const DT = v.th_e - v.th_b;
      const Q = v.m * v.cw * DT;
      const W = Q / v.eta;
      return { DT, Qw: Q, E_nut: Q, E_tot: W, W, Dt: W / v.P, ...v };
    },
  },

  // ---------- Coulomb ----------
  {
    id: 'twee-ladingen', theme: 'coulomb', level: 1, title: 'Twee geladen bolletjes',
    text: 'Twee kleine bolletjes dragen een lading van {q1} en {q2}. Ze liggen {r} van elkaar. Hoe groot is de elektrische kracht tussen de bolletjes?',
    givens: [
      range('q1', 'lading van het eerste bolletje', 1e-6, 9e-6, 1e-7), range('q2', 'lading van het tweede bolletje', 1e-6, 9e-6, 1e-7),
      range('r', 'afstand tussen de bolletjes', 0.05, 0.5, 0.01), K_C,
    ],
    asked: 'F_e', askedLabel: 'elektrische kracht',
    truth: (v) => ({ F_e: (v.kC * v.q1 * v.q2) / v.r ** 2, ...v }),
  },
  {
    id: 'afstand-ladingen', theme: 'coulomb', level: 1, title: 'Hoe ver uit elkaar?',
    text: 'Twee kleine bolletjes dragen een lading van {q1} en {q2}. Ze stoten elkaar af met een kracht van {F_e}. Hoe ver liggen de bolletjes van elkaar?',
    givens: [
      range('q1', 'lading van het eerste bolletje', 1e-6, 5e-6, 1e-7), range('q2', 'lading van het tweede bolletje', 1e-6, 5e-6, 1e-7),
      range('F_e', 'elektrische kracht', 0.5, 5, 0.1), K_C,
    ],
    asked: 'r', askedLabel: 'afstand',
    truth: (v) => ({ r: Math.sqrt((v.kC * v.q1 * v.q2) / v.F_e), ...v }),
  },
  {
    id: 'veld-puntlading', theme: 'coulomb', level: 1, title: 'Het veld van een puntlading',
    text: 'Een puntlading van {Q} bevindt zich in de lucht. Hoe groot is de elektrische veldsterkte op {r} van de lading?',
    givens: [range('Q', 'lading', 1e-9, 9e-9, 1e-10), range('r', 'afstand tot de lading', 0.05, 0.5, 0.01), K_C],
    asked: 'Eveld', askedLabel: 'elektrische veldsterkte',
    truth: (v) => ({ Eveld: (v.kC * v.Q) / v.r ** 2, ...v }),
  },
  {
    id: 'kracht-in-veld', theme: 'coulomb', level: 1, title: 'Een stofdeeltje in een veld',
    text: 'Een stofdeeltje met een lading van {q} zit in een elektrisch veld met een veldsterkte van {Eveld}. Hoe groot is de elektrische kracht op het deeltje?',
    givens: [range('q', 'lading van het deeltje', 1e-9, 9e-9, 1e-10), range('Eveld', 'elektrische veldsterkte', 1000, 9000, 100)],
    asked: 'F_e', askedLabel: 'elektrische kracht',
    truth: (v) => ({ F_e: v.Eveld * v.q, ...v }),
  },
  {
    id: 'elektronenkanon', theme: 'coulomb', level: 2, title: 'Het elektronenkanon',
    text: 'In een elektronenkanon versnelt een spanning van {U} een elektron vanuit rust. Het elektron heeft een lading van {q} (in absolute waarde) en een massa van {m}. Hoe snel vliegt het elektron uit het kanon?',
    givens: [range('U', 'versnelspanning', 100, 2000, 50), ...ELECTRON],
    asked: 'v', askedLabel: 'snelheid',
    truth: (v) => {
      const W = v.q * v.U;
      return { W, E_k: W, v: Math.sqrt((2 * W) / v.m), ...v };
    },
  },
  {
    id: 'waterstof', theme: 'coulomb', level: 2, title: 'Het waterstofatoom',
    text: 'In het atoommodel van Bohr draait het elektron ({m}) op {r} van de kern. Het elektron heeft een lading van {q1}, de kern (een proton) {q2}, in absolute waarde. Hoe snel draait het elektron?',
    givens: [
      range('r', 'straal van de baan', 5.3e-11, 4.8e-10, 1e-12), fixed('q1', 'lading van het elektron', E_CHARGE),
      fixed('q2', 'lading van het proton', E_CHARGE), fixed('m', 'massa van het elektron', 9.11e-31), K_C,
    ],
    asked: 'v', askedLabel: 'baansnelheid',
    truth: bohr,
  },
  {
    id: 'waterstof-T', theme: 'coulomb', level: 3, title: 'Het waterstofatoom: één omloop',
    text: 'In het atoommodel van Bohr draait het elektron ({m}) op {r} van de kern. Het elektron heeft een lading van {q1}, de kern (een proton) {q2}, in absolute waarde. Hoelang duurt één omloop?',
    givens: [
      range('r', 'straal van de baan', 5.3e-11, 4.8e-10, 1e-12), fixed('q1', 'lading van het elektron', E_CHARGE),
      fixed('q2', 'lading van het proton', E_CHARGE), fixed('m', 'massa van het elektron', 9.11e-31), K_C,
    ],
    asked: 'T', askedLabel: 'periode',
    truth: bohr,
  },
  {
    id: 'platen', theme: 'coulomb', level: 3, title: 'Tussen twee platen',
    text: 'Tussen twee evenwijdige platen op {d} van elkaar staat een spanning van {U}. Een elektron (lading {q} in absolute waarde, massa {m}) zit in het veld tussen de platen. Hoe groot is de versnelling van het elektron? Verwaarloos de zwaartekracht.',
    givens: [range('d', 'afstand tussen de platen', 0.01, 0.05, 0.001), range('U', 'spanning', 100, 500, 10), ...ELECTRON],
    asked: 'a', askedLabel: 'versnelling',
    truth: (v) => {
      const Eveld = v.U / v.d;
      const F_e = Eveld * v.q;
      return { Eveld, F_e, F_res: F_e, a: F_e / v.m, ...v };
    },
  },

  {
    id: 'potentiaal', theme: 'coulomb', level: 1, title: 'De potentiaal rond een lading',
    text: 'Een puntlading van {Q} bevindt zich in de lucht. Hoe groot is de potentiaal op {r} van de lading?',
    givens: [range('Q', 'lading', 1e-9, 9e-9, 1e-10), range('r', 'afstand tot de lading', 0.05, 0.5, 0.01), K_C],
    asked: 'Vpot', askedLabel: 'potentiaal',
    truth: (v) => ({ Vpot: (v.kC * v.Q) / v.r, Eveld: (v.kC * v.Q) / v.r ** 2, ...v }),
  },
  {
    id: 'spanning-ab', theme: 'coulomb', level: 1, title: 'Van A naar B',
    text: 'In een elektrisch veld is de potentiaal in punt A {V_A} en in punt B {V_B}. Hoe groot is de spanning tussen A en B?',
    givens: [range('V_A', 'potentiaal in punt A', 200, 500, 10), range('V_B', 'potentiaal in punt B', 20, 150, 10)],
    asked: 'U', askedLabel: 'spanning',
    truth: (v) => ({ U: v.V_A - v.V_B, ...v }),
  },
  {
    id: 'proton-ab', theme: 'coulomb', level: 2, title: 'Een proton van A naar B',
    text: 'Een proton (lading {q}) beweegt in een elektrisch veld van punt A, met een potentiaal van {V_A}, naar punt B, met een potentiaal van {V_B}. Hoeveel arbeid verricht het veld op het proton?',
    givens: [fixed('q', 'lading van het proton', E_CHARGE), range('V_A', 'potentiaal in punt A', 200, 500, 10), range('V_B', 'potentiaal in punt B', 20, 150, 10)],
    asked: 'W', askedLabel: 'arbeid',
    truth: (v) => {
      const U = v.V_A - v.V_B;
      return { U, W: v.q * U, ...v };
    },
  },
  {
    id: 'proton-ab-snelheid', theme: 'coulomb', level: 3, title: 'Een proton versnelt van A naar B',
    text: 'Een proton (lading {q}, massa {m}) vertrekt vanuit rust in punt A, met een potentiaal van {V_A}, en vliegt naar punt B, met een potentiaal van {V_B}. Hoe snel is het proton in B?',
    givens: [...PROTON, range('V_A', 'potentiaal in punt A', 2000, 5000, 100), range('V_B', 'potentiaal in punt B', 100, 1000, 50)],
    asked: 'v', askedLabel: 'snelheid in B',
    truth: (v) => {
      const U = v.V_A - v.V_B;
      const W = v.q * U;
      return { U, W, E_k: W, v: Math.sqrt((2 * W) / v.m), ...v };
    },
  },
  {
    id: 'elektron-tussen-platen', theme: 'coulomb', level: 4, title: 'Het elektron tussen de platen',
    text: 'Tussen twee evenwijdige platen, {d} van elkaar, ondervindt een elektron (lading {q}, massa {m}) een kracht van {F_e}. Het elektron vertrekt vanuit rust aan de ene plaat. Hoe snel komt het aan bij de andere plaat?',
    givens: [range('d', 'afstand tussen de platen', 0.005, 0.02, 0.001), range('F_e', 'elektrische kracht', 1e-15, 9e-15, 1e-16), ...ELECTRON],
    asked: 'v', askedLabel: 'snelheid',
    truth: (v) => {
      const Eveld = v.F_e / v.q;
      const U = Eveld * v.d;
      const W = v.q * U;
      return { Eveld, U, W, E_k: W, F_res: v.F_e, a: v.F_e / v.m, v: Math.sqrt((2 * W) / v.m), ...v };
    },
  },
  {
    id: 'proton-weg-van-lading', theme: 'coulomb', level: 4, title: 'Weg van de lading',
    text: 'Een proton (lading {q}, massa {m}) vertrekt vanuit rust in punt A, op {r} van een vaste puntlading van {Q}. Het proton vliegt weg naar punt B, waar de potentiaal {V_B} is. Hoe snel is het proton in B?',
    givens: [range('r', 'afstand tot de lading', 0.01, 0.05, 0.005), range('Q', 'lading', 1e-9, 9e-9, 1e-10), range('V_B', 'potentiaal in punt B', 20, 150, 10), K_C, ...PROTON],
    asked: 'v', askedLabel: 'snelheid in B',
    truth: (v) => {
      const V_A = (v.kC * v.Q) / v.r;
      const U = V_A - v.V_B;
      const W = v.q * U;
      return { Vpot: V_A, V_A, Eveld: (v.kC * v.Q) / v.r ** 2, U, W, E_k: W, v: Math.sqrt((2 * W) / v.m), ...v };
    },
  },

  // ---------- Elektrische kringen (11.01.10) ----------
  {
    id: 'lampje', theme: 'kringen', level: 1, title: 'Het lampje',
    text: 'Over een lampje staat een spanning van {U}. Er loopt een stroom van {I} door het lampje. Hoe groot is de weerstand van het lampje?',
    givens: [range('U', 'spanning', 3, 12, 0.5), range('I', 'stroomsterkte', 0.1, 0.5, 0.05)],
    asked: 'R', askedLabel: 'weerstand',
    truth: (v) => ({ R: v.U / v.I, P: v.U * v.I, ...v }),
  },
  {
    id: 'waterkoker-vermogen', theme: 'kringen', level: 1, title: 'De waterkoker',
    text: 'Een waterkoker staat op een spanning van {U} en neemt een stroom van {I} op. Welk vermogen heeft de waterkoker?',
    givens: [fixed('U', 'netspanning', 230), range('I', 'stroomsterkte', 5, 10, 0.5)],
    asked: 'P', askedLabel: 'vermogen',
    truth: (v) => ({ P: v.U * v.I, R: v.U / v.I, ...v }),
  },
  {
    id: 'strijkijzer', theme: 'kringen', level: 2, title: 'Het strijkijzer',
    text: 'Een strijkijzer heeft een weerstand van {R} en staat op een spanning van {U}. Welk vermogen neemt het strijkijzer op?',
    givens: [range('R', 'weerstand', 25, 60, 1), fixed('U', 'netspanning', 230)],
    asked: 'P', askedLabel: 'vermogen',
    truth: (v) => ({ I: v.U / v.R, P: v.U ** 2 / v.R, ...v }),
  },
  {
    id: 'weerstanden-serie', theme: 'kringen', level: 2, title: 'Twee weerstanden in serie',
    text: 'Twee weerstanden van {R_1} en {R_2} staan in serie op een batterij van {U}. Hoe groot is de stroom door de kring?',
    givens: [range('R_1', 'eerste weerstand', 10, 100, 5), range('R_2', 'tweede weerstand', 10, 100, 5), range('U', 'spanning van de batterij', 4.5, 12, 1.5)],
    asked: 'I', askedLabel: 'stroomsterkte',
    truth: (v) => ({ ...circuit(v.R_1 + v.R_2, v.U), R_s: v.R_1 + v.R_2, ...v }),
  },
  {
    id: 'weerstanden-parallel', theme: 'kringen', level: 2, title: 'Twee weerstanden in parallel',
    text: 'Twee weerstanden van {R_1} en {R_2} staan in parallel op een batterij van {U}. Hoe groot is de stroom die de batterij levert?',
    givens: [range('R_1', 'eerste weerstand', 10, 100, 5), range('R_2', 'tweede weerstand', 10, 100, 5), range('U', 'spanning van de batterij', 4.5, 12, 1.5)],
    asked: 'I', askedLabel: 'stroomsterkte',
    truth: (v) => {
      const R_p = (v.R_1 * v.R_2) / (v.R_1 + v.R_2);
      return { ...circuit(R_p, v.U), R_p, ...v };
    },
  },
  {
    id: 'verwarmingselement', theme: 'kringen', level: 2, title: 'Het verwarmingselement',
    text: 'Door een verwarmingselement met een weerstand van {R} loopt een stroom van {I}. Hoeveel energie zet het element om in {Dt}?',
    givens: [range('R', 'weerstand', 20, 60, 1), range('I', 'stroomsterkte', 2, 8, 0.5), range('Dt', 'tijdsduur', 60, 600, 30)],
    asked: 'W', askedLabel: 'omgezette energie',
    truth: (v) => {
      const P = v.R * v.I ** 2;
      return { P, U: v.R * v.I, W: P * v.Dt, ...v };
    },
  },
  {
    id: 'serie-vermogen', theme: 'kringen', level: 3, title: 'Het vermogen van een serieschakeling',
    text: 'Twee weerstanden van {R_1} en {R_2} staan in serie op een spanning van {U}. Welk vermogen levert de bron?',
    givens: [range('R_1', 'eerste weerstand', 10, 100, 5), range('R_2', 'tweede weerstand', 10, 100, 5), range('U', 'spanning', 6, 24, 1)],
    asked: 'P', askedLabel: 'vermogen',
    truth: (v) => ({ ...circuit(v.R_1 + v.R_2, v.U), R_s: v.R_1 + v.R_2, ...v }),
  },
  {
    id: 'parallel-vermogen', theme: 'kringen', level: 3, title: 'Het vermogen van een parallelschakeling',
    text: 'Twee weerstanden van {R_1} en {R_2} staan in parallel op een spanning van {U}. Welk vermogen levert de bron?',
    givens: [range('R_1', 'eerste weerstand', 10, 100, 5), range('R_2', 'tweede weerstand', 10, 100, 5), range('U', 'spanning', 6, 24, 1)],
    asked: 'P', askedLabel: 'vermogen',
    truth: (v) => {
      const R_p = (v.R_1 * v.R_2) / (v.R_1 + v.R_2);
      return { ...circuit(R_p, v.U), R_p, ...v };
    },
  },
  {
    id: 'serie-energie', theme: 'kringen', level: 4, title: 'De energie van een serieschakeling',
    text: 'Twee weerstanden van {R_1} en {R_2} staan in serie op een batterij van {U}. Hoeveel energie zetten ze samen om in {Dt}?',
    givens: [range('R_1', 'eerste weerstand', 10, 100, 5), range('R_2', 'tweede weerstand', 10, 100, 5), range('U', 'spanning van de batterij', 4.5, 12, 1.5), range('Dt', 'tijdsduur', 60, 600, 30)],
    asked: 'W', askedLabel: 'omgezette energie',
    truth: (v) => {
      const c = circuit(v.R_1 + v.R_2, v.U);
      return { ...c, R_s: v.R_1 + v.R_2, W: c.P * v.Dt, ...v };
    },
  },
  {
    id: 'lampjes-op-batterij', theme: 'kringen', level: 4, title: 'Lampjes op een batterij',
    text: 'Twee lampjes met een weerstand van {R_1} en {R_2} staan in parallel op een batterij van {U}. De batterij bevat {W} energie. Hoelang kunnen de lampjes branden?',
    givens: [range('R_1', 'weerstand van het eerste lampje', 10, 100, 5), range('R_2', 'weerstand van het tweede lampje', 10, 100, 5), range('U', 'spanning van de batterij', 3, 12, 1.5), range('W', 'energie in de batterij', 10000, 50000, 1000)],
    asked: 'Dt', askedLabel: 'brandtijd',
    truth: (v) => {
      const R_p = (v.R_1 * v.R_2) / (v.R_1 + v.R_2);
      const c = circuit(R_p, v.U);
      return { ...c, R_p, Dt: v.W / c.P, ...v };
    },
  },

  // ---------- Elektromagnetisme ----------
  {
    id: 'stroomdraad', theme: 'elektromagnetisme', level: 1, title: 'Een stroomdraad in een magneetveld',
    text: 'Een rechte draad van {l} lang voert een stroom van {I}. De draad staat loodrecht op een magnetisch veld met een inductie van {B}. Hoe groot is de lorentzkracht op de draad?',
    givens: [range('l', 'lengte van de draad', 0.1, 0.5, 0.01), range('I', 'stroomsterkte', 1, 10, 0.5), range('B', 'magnetische inductie', 0.05, 0.5, 0.01)],
    asked: 'F_L', askedLabel: 'lorentzkracht',
    truth: (v) => ({ F_L: v.B * v.I * v.l, ...v }),
  },
  {
    id: 'draad-veld', theme: 'elektromagnetisme', level: 1, title: 'Het veld rond een draad',
    text: 'Door een lange rechte draad loopt een stroom van {I}. Hoe groot is de magnetische inductie op {r} van de draad?',
    givens: [range('I', 'stroomsterkte', 1, 20, 0.5), range('r', 'afstand tot de draad', 0.01, 0.1, 0.005), MU0],
    asked: 'B', askedLabel: 'magnetische inductie',
    truth: (v) => ({ B: (v.mu0 * v.I) / (2 * Math.PI * v.r), ...v }),
  },
  {
    id: 'spoel-veld', theme: 'elektromagnetisme', level: 1, title: 'Het veld in een spoel',
    text: 'Een spoel van {l} lang heeft {N} windingen. Er loopt een stroom van {I} door de spoel. Hoe groot is de magnetische inductie in de spoel?',
    givens: [range('l', 'lengte van de spoel', 0.1, 0.5, 0.01), range('N', 'aantal windingen', 100, 1000, 50), range('I', 'stroomsterkte', 0.5, 5, 0.1), MU0],
    asked: 'B', askedLabel: 'magnetische inductie',
    truth: (v) => ({ B: (v.mu0 * v.N * v.I) / v.l, ...v }),
  },
  {
    id: 'transformator', theme: 'elektromagnetisme', level: 1, title: 'De transformator',
    text: 'Een transformator zet de netspanning van {U_p} om naar een lagere spanning. De primaire spoel heeft {N_p} windingen en de secundaire spoel {N_s} windingen. Hoe groot is de secundaire spanning?',
    givens: [fixed('U_p', 'primaire spanning', 230), range('N_p', 'windingen van de primaire spoel', 500, 2000, 50), range('N_s', 'windingen van de secundaire spoel', 20, 200, 5)],
    asked: 'U_s', askedLabel: 'secundaire spanning',
    truth: (v) => ({ U_s: (v.U_p * v.N_s) / v.N_p, ...v }),
  },
  {
    id: 'inductie', theme: 'elektromagnetisme', level: 2, title: 'Inductie in een spoel',
    text: 'Een spoel heeft {N} windingen met elk een oppervlakte van {A}. De veldlijnen van een magnetisch veld staan loodrecht op de windingen. De magnetische inductie stijgt in {Dt} gelijkmatig van 0 tot {B}. Hoe groot is de inductiespanning over de spoel?',
    givens: [
      range('N', 'aantal windingen', 50, 500, 10), range('A', 'oppervlakte van een winding', 0.002, 0.02, 0.001),
      range('Dt', 'tijdsduur', 0.05, 0.5, 0.05), range('B', 'magnetische inductie op het einde', 0.1, 1, 0.05),
    ],
    asked: 'eps', askedLabel: 'inductiespanning',
    truth: (v) => {
      const Phi = v.B * v.A;
      return { Phi, DPhi: Phi, eps: (v.N * Phi) / v.Dt, ...v };
    },
  },
  {
    id: 'proton-cirkel', theme: 'elektromagnetisme', level: 2, title: 'Een proton in een magneetveld',
    text: 'Een proton (lading {q}, massa {m}) vliegt met een snelheid van {v} loodrecht een magnetisch veld van {B} binnen. Het proton beschrijft een cirkelbaan. Hoe groot is de straal van die baan?',
    givens: [range('v', 'snelheid', 1e5, 1e6, 1e4), range('B', 'magnetische inductie', 0.1, 1, 0.05), ...PROTON],
    asked: 'r', askedLabel: 'straal van de baan',
    truth: magnetCircle,
  },
  {
    id: 'massaspectrometer', theme: 'elektromagnetisme', level: 4, title: 'De massaspectrometer',
    text: 'In een massaspectrometer versnelt een spanning van {U} een proton (lading {q}, massa {m}) vanuit rust. Daarna vliegt het proton loodrecht een magnetisch veld van {B} binnen. Hoe groot is de straal van de cirkelbaan?',
    givens: [range('U', 'versnelspanning', 500, 5000, 100), range('B', 'magnetische inductie', 0.1, 1, 0.05), ...PROTON],
    asked: 'r', askedLabel: 'straal van de baan',
    truth: (v) => {
      const W = v.q * v.U;
      return { W, ...magnetCircle({ ...v, v: Math.sqrt((2 * W) / v.m) }) };
    },
  },

  {
    id: 'draaiende-spoel', theme: 'elektromagnetisme', level: 1, title: 'De draaiende spoel',
    text: 'Een spoel met {N} windingen, elk met een oppervlakte van {A}, draait met een hoeksnelheid van {omega} in een homogeen magnetisch veld van {B}. Hoe groot is de topwaarde van de wisselspanning?',
    givens: [
      range('N', 'aantal windingen', 50, 500, 10), range('A', 'oppervlakte van een winding', 0.005, 0.05, 0.001),
      range('omega', 'hoeksnelheid', 10, 100, 1), range('B', 'magnetische inductie', 0.05, 0.5, 0.01),
    ],
    asked: 'eps_max', askedLabel: 'topwaarde van de spanning',
    truth: (v) => ({ eps_max: v.N * v.B * v.A * v.omega, ...v }),
  },
  {
    id: 'dynamo-veld', theme: 'elektromagnetisme', level: 1, title: 'De fietsdynamo',
    text: 'In een fietsdynamo draait een spoel met {N} windingen, elk met een oppervlakte van {A}, met een hoeksnelheid van {omega}. De topwaarde van de spanning is {eps_max}. Hoe sterk is het magnetisch veld?',
    givens: [
      range('N', 'aantal windingen', 200, 800, 10), range('A', 'oppervlakte van een winding', 0.0002, 0.001, 0.0001),
      range('omega', 'hoeksnelheid', 100, 300, 10), range('eps_max', 'topwaarde van de spanning', 4, 12, 0.5),
    ],
    asked: 'B', askedLabel: 'magnetische inductie',
    truth: (v) => ({ B: v.eps_max / (v.N * v.A * v.omega), ...v }),
  },
  {
    id: 'generator', theme: 'elektromagnetisme', level: 3, title: 'De generator',
    text: 'In een generator draait een spoel met {N} windingen, elk met een oppervlakte van {A}, met een frequentie van {f} rond in een magnetisch veld van {B}. Hoe groot is de topwaarde van de opgewekte wisselspanning?',
    givens: [
      range('N', 'aantal windingen', 100, 400, 10), range('A', 'oppervlakte van een winding', 0.01, 0.05, 0.005),
      range('f', 'frequentie', 10, 60, 5), range('B', 'magnetische inductie', 0.1, 0.5, 0.05),
    ],
    asked: 'eps_max', askedLabel: 'topwaarde van de spanning',
    truth: (v) => {
      const omega = 2 * Math.PI * v.f;
      return { T: 1 / v.f, omega, eps_max: v.N * v.B * v.A * omega, ...v };
    },
  },
  {
    id: 'generator-frequentie', theme: 'elektromagnetisme', level: 3, title: 'Hoe snel draaien?',
    text: 'Een generator heeft een spoel met {N} windingen, elk met een oppervlakte van {A}, in een magnetisch veld van {B}. Met welke frequentie moet de spoel draaien om een topwaarde van {eps_max} te halen?',
    givens: [range('N', 'aantal windingen', 100, 300, 10), range('A', 'oppervlakte van een winding', 0.02, 0.05, 0.005), range('B', 'magnetische inductie', 0.2, 0.5, 0.05), range('eps_max', 'topwaarde van de spanning', 100, 300, 10)],
    asked: 'f', askedLabel: 'frequentie',
    truth: (v) => {
      const omega = v.eps_max / (v.N * v.B * v.A);
      const T = (2 * Math.PI) / omega;
      return { omega, T, f: 1 / T, ...v };
    },
  },
  {
    id: 'ionenbundel', theme: 'elektromagnetisme', level: 4, title: 'De ionenbundel',
    text: 'In een massaspectrometer versnelt een spanning van {U} een proton (lading {q}, massa {m}) vanuit rust. Daarna vliegt het proton loodrecht een magnetisch veld binnen en beschrijft het een cirkel met een straal van {r}. Hoe sterk is het magnetisch veld?',
    givens: [range('U', 'versnelspanning', 500, 5000, 100), range('r', 'straal van de cirkel', 0.05, 0.3, 0.01), ...PROTON],
    asked: 'B', askedLabel: 'magnetische inductie',
    truth: (v) => {
      const W = v.q * v.U;
      const speed = Math.sqrt((2 * W) / v.m);
      return { W, ...magnetCircle({ ...v, v: speed, B: (v.m * speed) / (v.q * v.r) }) };
    },
  },

  // ---------- Trillingen (11.01.16) ----------
  {
    id: 'trillende-veer', theme: 'trillingen', level: 1, title: 'De trillende veer',
    text: 'Een massa van {m} hangt aan een veer met een veerconstante van {k}. Je trekt de massa een beetje naar beneden en laat los. Hoelang duurt één trilling?',
    givens: [range('m', 'massa', 0.1, 1, 0.05), range('k', 'veerconstante', 10, 100, 5)],
    asked: 'T', askedLabel: 'periode',
    truth: (v) => ({ ...vibration(2 * Math.PI * Math.sqrt(v.m / v.k)), ...v }),
  },
  {
    id: 'slingerklok', theme: 'trillingen', level: 1, title: 'De slingerklok',
    text: 'De slinger van een klok is {l} lang. Hoelang duurt één slingering, heen en terug?',
    givens: [range('l', 'lengte van de slinger', 0.2, 1.5, 0.05), g],
    asked: 'T', askedLabel: 'periode',
    truth: (v) => ({ ...vibration(2 * Math.PI * Math.sqrt(v.l / v.g)), ...v }),
  },
  {
    id: 'slinger-lengte', theme: 'trillingen', level: 1, title: 'Een slinger op maat',
    text: 'Je wilt een slinger maken die voor één slingering, heen en terug, {T} nodig heeft. Hoe lang moet de slinger zijn?',
    givens: [range('T', 'periode', 1, 3, 0.1), g],
    asked: 'l', askedLabel: 'lengte van de slinger',
    truth: (v) => ({ ...vibration(v.T), l: (v.g * v.T ** 2) / (4 * Math.PI ** 2), ...v }),
  },
  {
    id: 'auto-op-veren', theme: 'trillingen', level: 2, title: 'De auto op zijn veren',
    text: 'Een auto van {m} rust op zijn vier veren, samen met een veerconstante van {k}. Met welke frequentie veert de auto op en neer?',
    givens: [range('m', 'massa van de auto', 800, 1500, 50), range('k', 'veerconstante van de vier veren samen', 40000, 120000, 5000)],
    asked: 'f', askedLabel: 'frequentie',
    truth: (v) => ({ ...vibration(2 * Math.PI * Math.sqrt(v.m / v.k)), ...v }),
  },
  {
    id: 'massa-uit-frequentie', theme: 'trillingen', level: 2, title: 'De massa bepalen',
    text: 'Een massa aan een veer met een veerconstante van {k} trilt met een frequentie van {f}. Hoe groot is de massa?',
    givens: [range('k', 'veerconstante', 10, 100, 5), range('f', 'frequentie', 0.5, 3, 0.1)],
    asked: 'm', askedLabel: 'massa',
    truth: (v) => ({ ...vibration(1 / v.f), m: v.k / (2 * Math.PI * v.f) ** 2, ...v }),
  },
  {
    id: 'snelste-punt', theme: 'trillingen', level: 2, title: 'Het snelste punt',
    text: 'Een voorwerp voert een harmonische trilling uit met een amplitude van {Amp}. Eén trilling duurt {T}. Hoe groot is de maximale snelheid van het voorwerp?',
    givens: [range('Amp', 'amplitude', 0.02, 0.2, 0.01), range('T', 'periode', 0.5, 3, 0.1)],
    asked: 'v_max', askedLabel: 'maximale snelheid',
    truth: (v) => ({ ...vibration(v.T, v.Amp), ...v }),
  },
  {
    id: 'grootste-versnelling', theme: 'trillingen', level: 3, title: 'De grootste versnelling',
    text: 'Een massa van {m} trilt aan een veer met een veerconstante van {k}, met een amplitude van {Amp}. Hoe groot is de maximale versnelling van de massa?',
    givens: [range('m', 'massa', 0.2, 1, 0.05), range('k', 'veerconstante', 20, 100, 5), range('Amp', 'amplitude', 0.02, 0.1, 0.01)],
    asked: 'a_max', askedLabel: 'maximale versnelling',
    truth: (v) => ({ ...vibration(2 * Math.PI * Math.sqrt(v.m / v.k), v.Amp), ...v }),
  },
  {
    id: 'uitrekken-en-trillen', theme: 'trillingen', level: 3, title: 'Uitrekken en trillen',
    text: 'Je hangt een massa van {m} aan een veer. De veer rekt daardoor {u} uit. Daarna laat je de massa op en neer trillen. Hoelang duurt één trilling?',
    givens: [range('m', 'massa', 0.1, 0.5, 0.05), range('u', 'uitrekking', 0.05, 0.2, 0.01), g],
    asked: 'T', askedLabel: 'periode',
    truth: (v) => {
      const F = v.m * v.g;
      const k = F / v.u;
      return { F_z: F, F_v: F, k, ...vibration(2 * Math.PI * Math.sqrt(v.m / k)), ...v };
    },
  },
  {
    id: 'uitrekken-frequentie', theme: 'trillingen', level: 4, title: 'Hoe snel trilt de veer?',
    text: 'Je hangt een massa van {m} aan een veer. De veer rekt daardoor {u} uit. Daarna laat je de massa op en neer trillen. Met welke frequentie trilt ze?',
    givens: [range('m', 'massa', 0.1, 0.5, 0.05), range('u', 'uitrekking', 0.05, 0.2, 0.01), g],
    asked: 'f', askedLabel: 'frequentie',
    truth: (v) => {
      const F = v.m * v.g;
      const k = F / v.u;
      return { F_z: F, F_v: F, k, ...vibration(2 * Math.PI * Math.sqrt(v.m / k)), ...v };
    },
  },
  {
    id: 'versnelling-uit-veer', theme: 'trillingen', level: 4, title: 'Eerst de veer meten',
    text: 'Een veer rekt {u} uit onder een kracht van {F_v}. Je hangt er een massa van {m} aan en laat die trillen met een amplitude van {Amp}. Hoe groot is de maximale versnelling?',
    givens: [range('u', 'uitrekking', 0.05, 0.2, 0.01), range('F_v', 'kracht', 2, 10, 1), range('m', 'massa', 0.2, 1, 0.05), range('Amp', 'amplitude', 0.02, 0.08, 0.01)],
    asked: 'a_max', askedLabel: 'maximale versnelling',
    truth: (v) => {
      const k = v.F_v / v.u;
      return { k, ...vibration(2 * Math.PI * Math.sqrt(v.m / k), v.Amp), ...v };
    },
  },

  // ---------- Golven ----------
  {
    id: 'stemvork', theme: 'golven', level: 1, title: 'De stemvork',
    text: 'Een stemvork trilt met een frequentie van {f}. Het geluid plant zich in de lucht voort met {v}. Hoe groot is de golflengte van het geluid?',
    givens: [range('f', 'frequentie', 200, 1000, 10), range('v', 'geluidssnelheid', 330, 350, 1)],
    asked: 'lambda', askedLabel: 'golflengte',
    truth: (v) => ({ lambda: v.v / v.f, T: 1 / v.f, ...v }),
  },
  {
    id: 'radiozender', theme: 'golven', level: 1, title: 'De radiozender',
    text: 'Een radiozender zendt golven uit met een golflengte van {lambda}. Radiogolven planten zich voort met de lichtsnelheid, {v}. Op welke frequentie zendt de zender uit?',
    givens: [range('lambda', 'golflengte', 2.8, 3.4, 0.01), fixed('v', 'lichtsnelheid', 3e8)],
    asked: 'f', askedLabel: 'frequentie',
    truth: (v) => ({ f: v.v / v.lambda, T: v.lambda / v.v, ...v }),
  },
  {
    id: 'vijver', theme: 'golven', level: 2, title: 'Golven in een vijver',
    text: 'Watergolven in een vijver hebben een golflengte van {lambda} en planten zich voort met {v}. Hoelang duurt één trilling?',
    givens: [range('lambda', 'golflengte', 0.2, 1.5, 0.1), range('v', 'snelheid van de golven', 0.3, 1.5, 0.1)],
    asked: 'T', askedLabel: 'periode',
    truth: (v) => {
      const f = v.v / v.lambda;
      return { f, T: 1 / f, ...v };
    },
  },
  {
    id: 'boei', theme: 'golven', level: 2, title: 'De boei',
    text: 'Een golf op zee heeft {Dt} nodig om {Dx} af te leggen tot aan een boei. De boei dobbert op en neer met een frequentie van {f}. Hoe groot is de golflengte?',
    givens: [range('Dt', 'tijdsduur', 5, 20, 1), range('Dx', 'afgelegde afstand', 20, 60, 1), range('f', 'frequentie', 0.1, 0.5, 0.05)],
    asked: 'lambda', askedLabel: 'golflengte',
    truth: (v) => {
      const speed = v.Dx / v.Dt;
      return { v: speed, lambda: speed / v.f, T: 1 / v.f, ...v };
    },
  },
  {
    id: 'touwgolf', theme: 'golven', level: 3, title: 'De touwgolf',
    text: 'Je beweegt het uiteinde van een lang touw op en neer. Eén trilling duurt {T}. De golf legt {Dx} af in {Dt}. Hoe groot is de golflengte?',
    givens: [range('T', 'periode', 0.2, 1, 0.1), range('Dx', 'afgelegde afstand', 2, 8, 0.5), range('Dt', 'tijdsduur', 0.5, 2, 0.1)],
    asked: 'lambda', askedLabel: 'golflengte',
    truth: (v) => {
      const speed = v.Dx / v.Dt;
      const f = 1 / v.T;
      return { v: speed, f, lambda: speed / f, ...v };
    },
  },
  {
    id: 'golfgetal', theme: 'golven', level: 1, title: 'Het golfgetal',
    text: 'Een golf op een touw heeft een golflengte van {lambda}. Hoe groot is het golfgetal?',
    givens: [range('lambda', 'golflengte', 0.5, 3, 0.1)],
    asked: 'kgolf', askedLabel: 'golfgetal',
    truth: (v) => ({ kgolf: (2 * Math.PI) / v.lambda, ...v }),
  },
  {
    id: 'golfgetal-toon', theme: 'golven', level: 2, title: 'Het golfgetal van een toon',
    text: 'Een toon heeft een frequentie van {f}. Het geluid plant zich in de lucht voort met {v}. Hoe groot is het golfgetal?',
    givens: [range('f', 'frequentie', 200, 1000, 10), range('v', 'geluidssnelheid', 330, 350, 1)],
    asked: 'kgolf', askedLabel: 'golfgetal',
    truth: (v) => {
      const lambda = v.v / v.f;
      return { lambda, T: 1 / v.f, kgolf: (2 * Math.PI) / lambda, ...v };
    },
  },
  {
    id: 'luidspreker', theme: 'golven', level: 1, title: 'De luidspreker',
    text: 'Een luidspreker zendt een geluidsvermogen van {P} gelijkmatig in alle richtingen uit. Hoe groot is de geluidsintensiteit op {r} van de luidspreker?',
    givens: [range('P', 'geluidsvermogen', 0.1, 2, 0.1), range('r', 'afstand tot de luidspreker', 2, 20, 1)],
    asked: 'Igolf', askedLabel: 'intensiteit',
    truth: (v) => {
      const A = 4 * Math.PI * v.r ** 2;
      return { A, Igolf: v.P / A, ...v };
    },
  },
  {
    id: 'sirene', theme: 'golven', level: 1, title: 'De sirene',
    text: 'Op {r} van een sirene is de geluidsintensiteit {Igolf}. De sirene zendt gelijkmatig in alle richtingen uit. Hoe groot is het geluidsvermogen van de sirene?',
    givens: [range('r', 'afstand tot de sirene', 10, 50, 1), range('Igolf', 'intensiteit', 0.001, 0.01, 0.0005)],
    asked: 'P', askedLabel: 'geluidsvermogen',
    truth: (v) => {
      const A = 4 * Math.PI * v.r ** 2;
      return { A, P: v.Igolf * A, ...v };
    },
  },
  {
    id: 'zonnepaneel', theme: 'golven', level: 1, title: 'Het zonnepaneel',
    text: 'Zonlicht valt loodrecht op een zonnepaneel met een oppervlakte van {A}. De intensiteit van het zonlicht is {Igolf}. Hoeveel stralingsvermogen valt er op het paneel?',
    givens: [range('A', 'oppervlakte van het paneel', 1, 3, 0.1), range('Igolf', 'intensiteit van het zonlicht', 600, 1000, 50)],
    asked: 'P', askedLabel: 'stralingsvermogen',
    truth: (v) => ({ P: v.Igolf * v.A, ...v }),
  },
  {
    id: 'golfgetal-uit-periode', theme: 'golven', level: 3, title: 'Golven in de haven',
    text: 'Een watergolf in de haven heeft een periode van {T} en plant zich voort met {v}. Hoe groot is het golfgetal?',
    givens: [range('T', 'periode', 0.5, 3, 0.1), range('v', 'golfsnelheid', 0.5, 3, 0.1)],
    asked: 'kgolf', askedLabel: 'golfgetal',
    truth: (v) => {
      const lambda = v.v * v.T;
      return { f: 1 / v.T, omega: (2 * Math.PI) / v.T, lambda, kgolf: (2 * Math.PI) / lambda, ...v };
    },
  },
  {
    id: 'boei-golfgetal', theme: 'golven', level: 4, title: 'De boei en het golfgetal',
    text: 'Een golf legt {Dx} af in {Dt}. Een boei op het water gaat op en neer: één keer per {T}. Hoe groot is het golfgetal?',
    givens: [range('Dx', 'afstand', 5, 30, 1), range('Dt', 'tijdsduur', 2, 10, 1), range('T', 'periode', 1, 4, 0.5)],
    asked: 'kgolf', askedLabel: 'golfgetal',
    truth: (v) => {
      const speed = v.Dx / v.Dt;
      const lambda = speed * v.T;
      return { v: speed, f: 1 / v.T, omega: (2 * Math.PI) / v.T, lambda, kgolf: (2 * Math.PI) / lambda, ...v };
    },
  },
  {
    id: 'golfmachine', theme: 'golven', level: 4, title: 'De golfmachine',
    text: 'Een golfmachine in een zwembad werkt met een slinger van {l}: bij elke slingering ontstaat één golf. De golven planten zich voort met {v}. Hoe groot is het golfgetal?',
    givens: [range('l', 'lengte van de slinger', 0.5, 2, 0.1), range('v', 'golfsnelheid', 1, 3, 0.1), g],
    asked: 'kgolf', askedLabel: 'golfgetal',
    truth: (v) => {
      const vib = vibration(2 * Math.PI * Math.sqrt(v.l / v.g));
      const lambda = v.v * vib.T;
      return { ...vib, lambda, kgolf: (2 * Math.PI) / lambda, ...v };
    },
  },

  // ---------- Radioactiviteit (11.01.20) ----------
  {
    id: 'activiteit', theme: 'radioactiviteit', level: 1, title: 'De activiteit van een bron',
    text: 'Een radioactieve bron bevat {N_k} instabiele kernen. De vervalconstante is {lamV}. Hoe groot is de activiteit van de bron?',
    givens: [range('N_k', 'aantal kernen', 1e15, 9e15, 1e14), range('lamV', 'vervalconstante', 1e-6, 9e-6, 1e-7)],
    asked: 'A_act', askedLabel: 'activiteit',
    truth: (v) => ({ A_act: v.lamV * v.N_k, ...v }),
  },
  {
    id: 'vervalconstante', theme: 'radioactiviteit', level: 1, title: 'De vervalconstante',
    text: 'Een radioactieve stof heeft een halveringstijd van {T_half}. Hoe groot is de vervalconstante?',
    givens: [range('T_half', 'halveringstijd', 10000, 900000, 10000)],
    asked: 'lamV', askedLabel: 'vervalconstante',
    truth: (v) => ({ lamV: Math.LN2 / v.T_half, ...v }),
  },
  {
    id: 'stralingsdosis', theme: 'radioactiviteit', level: 1, title: 'De bestraling',
    text: 'Bij een bestraling absorbeert een tumor van {m} {E_abs} stralingsenergie. Hoe groot is de geabsorbeerde dosis?',
    givens: [range('m', 'massa van de tumor', 0.05, 0.5, 0.01), range('E_abs', 'geabsorbeerde energie', 0.05, 1, 0.05)],
    asked: 'D', askedLabel: 'geabsorbeerde dosis',
    truth: (v) => ({ D: v.E_abs / v.m, ...v }),
  },
  {
    id: 'jodiumbron', theme: 'radioactiviteit', level: 2, title: 'De jodiumbron',
    text: 'Een bron met jodium-131 bevat {N_k} kernen. De halveringstijd van jodium-131 is {T_half}. Hoe groot is de activiteit van de bron?',
    givens: [range('N_k', 'aantal kernen', 1e12, 9e12, 1e11), fixed('T_half', 'halveringstijd van jodium-131', 693000)],
    asked: 'A_act', askedLabel: 'activiteit',
    truth: (v) => decay(v.T_half, v.N_k, v),
  },
  {
    id: 'cesiumbron', theme: 'radioactiviteit', level: 2, title: 'De cesiumbron',
    text: 'Een bron met cesium-137 heeft een activiteit van {A_act}. De halveringstijd van cesium-137 is {T_half}. Hoeveel cesiumkernen bevat de bron?',
    givens: [range('A_act', 'activiteit', 10000, 900000, 10000), fixed('T_half', 'halveringstijd van cesium-137', 9.5e8)],
    asked: 'N_k', askedLabel: 'aantal kernen',
    truth: (v) => decay(v.T_half, (v.A_act * v.T_half) / Math.LN2, v),
  },
  {
    id: 'halveringstijd', theme: 'radioactiviteit', level: 2, title: 'De halveringstijd bepalen',
    text: 'Een radioactief preparaat bevat {N_k} instabiele kernen en heeft een activiteit van {A_act}. Hoe groot is de halveringstijd?',
    givens: [range('N_k', 'aantal kernen', 1e10, 9e10, 1e9), range('A_act', 'activiteit', 1000, 90000, 1000)],
    asked: 'T_half', askedLabel: 'halveringstijd',
    truth: (v) => decay((Math.LN2 * v.N_k) / v.A_act, v.N_k, v),
  },
  {
    id: 'alfastraling', theme: 'radioactiviteit', level: 2, title: 'Alfastraling',
    text: 'Iemand van {m} absorbeert {E_abs} energie van alfastraling. De stralingsweegfactor van alfastraling is {wR}. Hoe groot is de equivalente dosis?',
    givens: [range('m', 'massa', 50, 90, 1), range('E_abs', 'geabsorbeerde energie', 0.001, 0.01, 0.0005), fixed('wR', 'stralingsweegfactor van alfastraling', 20)],
    asked: 'H', askedLabel: 'equivalente dosis',
    truth: (v) => {
      const D = v.E_abs / v.m;
      return { D, H: v.wR * D, ...v };
    },
  },
  {
    id: 'een-nanogram-jodium', theme: 'radioactiviteit', level: 4, title: 'Een nanogram jodium',
    text: 'Een bron bevat {m} jodium-131. De molaire massa van jodium-131 is {Mmol} en de halveringstijd {T_half}. Hoe groot is de activiteit van de bron? Het getal van Avogadro is {NA}.',
    givens: [
      range('m', 'massa van het jodium', 1e-9, 9e-9, 1e-10), fixed('Mmol', 'molaire massa van jodium-131', 0.131),
      fixed('T_half', 'halveringstijd van jodium-131', 693000), fixed('NA', 'getal van Avogadro', 6.02e23),
    ],
    asked: 'A_act', askedLabel: 'activiteit',
    truth: (v) => {
      const n = v.m / v.Mmol;
      return { n, ...decay(v.T_half, n * v.NA, v) };
    },
  },
  {
    id: 'jodium-uit-massa', theme: 'radioactiviteit', level: 3, title: 'Jodium in de schildklier',
    text: 'Een patiënt krijgt {m} jodium-131 toegediend. Jodium-131 heeft een molaire massa van {Mmol} en een vervalconstante van {lamV}. Hoe groot is de activiteit? Het getal van Avogadro is {NA}.',
    givens: [range('m', 'massa van het jodium', 1e-9, 9e-9, 1e-10), fixed('Mmol', 'molaire massa van jodium-131', 0.131), fixed('lamV', 'vervalconstante van jodium-131', 1e-6), NA],
    asked: 'A_act', askedLabel: 'activiteit',
    truth: (v) => {
      const n = v.m / v.Mmol;
      const N_k = n * v.NA;
      return { n, N_k, T_half: Math.LN2 / v.lamV, A_act: v.lamV * N_k, ...v };
    },
  },
  {
    id: 'radon-in-de-kelder', theme: 'radioactiviteit', level: 3, title: 'Radon in de kelder',
    text: 'De lucht in een kelder bevat {n} radon-222. De halveringstijd van radon-222 is {T_half}. Hoe groot is de activiteit? Het getal van Avogadro is {NA}.',
    givens: [range('n', 'stofhoeveelheid radon', 1e-15, 9e-15, 1e-16), fixed('T_half', 'halveringstijd van radon-222', 330000), NA],
    asked: 'A_act', askedLabel: 'activiteit',
    truth: (v) => decay(v.T_half, v.n * v.NA, v),
  },
  {
    id: 'cesium-massa', theme: 'radioactiviteit', level: 4, title: 'Hoeveel cesium?',
    text: 'Een bron met cesium-137 heeft een activiteit van {A_act}. Cesium-137 heeft een halveringstijd van {T_half} en een molaire massa van {Mmol}. Welke massa cesium bevat de bron? Het getal van Avogadro is {NA}.',
    givens: [range('A_act', 'activiteit', 100000, 900000, 10000), fixed('T_half', 'halveringstijd van cesium-137', 9.5e8), fixed('Mmol', 'molaire massa van cesium-137', 0.137), NA],
    asked: 'm', askedLabel: 'massa van het cesium',
    truth: (v) => {
      const N_k = (v.A_act * v.T_half) / Math.LN2;
      const n = N_k / v.NA;
      return { ...decay(v.T_half, N_k, v), n, m: n * v.Mmol };
    },
  },
];

/** Het uitgewerkte voorbeeld: de boot (telt niet mee in de reeks). */
export const GUIDE: Template = {
  id: 'boot', theme: 'drijven', level: 2, title: 'De boot',
  text: 'Een roeiboot met een massa van {m} drijft op een meer. Water heeft een dichtheid van {rho}. Hoeveel water verplaatst de boot? Bereken het ondergedompelde volume.',
  givens: [fixed('m', 'massa van de boot', 100), fixed('rho', 'dichtheid van water', 1000), g],
  asked: 'V', askedLabel: 'ondergedompeld volume',
  truth: (v) => {
    const F = v.m * v.g;
    return { F_z: F, F_A: F, V: v.m / v.rho, ...v };
  },
};

const BY_ID = new Map([...TEMPLATES, GUIDE].map((t) => [t.id, t]));

export function template(id: string): Template {
  const t = BY_ID.get(id);
  if (!t) throw new Error(`onbekend sjabloon: ${id}`);
  return t;
}

/** De formules die de leerling bij dit sjabloon minstens ziet: die van zijn onderwerp. De boot krijgt de Archimedeskracht erbij. */
export function formulasOf(t: Template): string[] {
  if (t.theme === 'drijven') return formulasFor(['kracht-beweging'], ['archimedes']);
  return formulasFor([categoryOf(t.theme)]);
}
