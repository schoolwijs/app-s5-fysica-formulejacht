// De vraagstuk-sjablonen. Elk sjabloon trekt telkens nieuwe getallen en kent, via `truth`,
// elke grootheid van de situatie: ook tussengrootheden en een vrij gekozen massa die wegvalt.
// Daarmee herkent de Tip of een regel op het blad klopt, en zoekt hij zelf de kortste weg.

import type { Values } from '../engine/evaluate';
import { type Theme, categoryOf, formulasFor } from './formulas';

export interface GivenSpec { sym: string; label: string; min: number; max: number; step: number } // min === max: vast
export interface Trap { formula: string; hole?: string; why: string }
export interface Template {
  id: string;
  theme: Theme | 'drijven';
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
  return { m, r, M, G: Gc, v, F_g: F, F_c: F, a_c: acc, g: acc, T, omega: v / r, f: 1 / T };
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
  if (t.theme === 'drijven') return [...formulasFor(['kracht-beweging']), 'archimedes'];
  return formulasFor([categoryOf(t.theme)]);
}
