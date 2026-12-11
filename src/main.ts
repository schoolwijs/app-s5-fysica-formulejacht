// Opstart en de reeks: de onderwerpen kiezen (vrij oefenen), het uitgewerkte voorbeeld (de eerste keer),
// dan `count` vraagstukken met bewijs voor Schoolwijs.
//
// Onderwerpen: bij een opdracht die van de leerkracht (settings), anders kiest de leerling op het keuzescherm.
// ?t=<sjabloon> geeft één vraagstuk (standalone en preview), zonder keuzescherm.
// ?seed=<n> maakt de getallen vast; ?gids=0 slaat het voorbeeld over.
// Verkennen (enkel in preview) springt naar een vaardigheid, een niveau en wat de app toont; de reeks loopt daarna verder.

import './ui/style.css';
import { type Drawn, drawProblem, mulberry32 } from './content/draw';
import { CATEGORIES, type CategoryId, categoryOf, SKILLS, type SkillId } from './content/formulas';
import { GUIDE, type Template, template } from './content/problems';
import { exploreOffer, levelFor, type Now, readChoice, templateFor, type Toon } from './game/explore';
import { planSeries, type QueueItem, requeue } from './game/series';
import { outcome, type ProblemRecord, type Progress, updateAgain } from './game/session';
import { connect, type ExploreChoice, type Saved } from './sw';
import { UI } from './texts';
import { hideSkip, type Shelf, setNextLabel, setVersion, showApp, showChoose, showEnd, showProblem } from './ui/app';
import type { SheetView } from './ui/sheet';

const isSkill = (x: string): x is SkillId => SKILLS.some((t) => t.id === x);

/** De formules bij het voorbeeld: Kracht en beweging, en de Archimedeskracht. */
const BOOT_SHELF: Shelf = { cats: ['kracht-beweging'], extra: ['archimedes'] };

/** De formules bij één los vraagstuk (?t=): die van zijn onderwerp. */
const shelfOf = (t: Template): Shelf => (isSkill(t.theme) ? { cats: [categoryOf(t.theme)] } : BOOT_SHELF);

/** De formules van de reeks, plus het onderwerp van dit vraagstuk: Verkennen kan een vraagstuk van elders tonen. */
function shelfWith(shelf: Shelf, t: Template): Shelf {
  if (!isSkill(t.theme)) return shelf;
  const c = categoryOf(t.theme);
  if (shelf.cats.includes(c)) return shelf;
  return { ...shelf, cats: CATEGORIES.map((x) => x.id).filter((x) => x === c || shelf.cats.includes(x)) };
}

function knownTemplate(id: string | undefined): Template | null {
  if (!id) return null;
  try {
    return template(id);
  } catch {
    return null;
  }
}

async function main() {
  const sw = await connect();
  setVersion(sw.version);
  const saved: Saved = await sw.load();
  const p = sw.params;
  const rnd = mulberry32(p.seed ?? Date.now() >>> 0);

  const only = knownTemplate(p.t);
  let cats: CategoryId[] = sw.categories;
  let queue: QueueItem[] = [];
  let total = 0;
  let shelf: Shelf = { cats: [] };
  const prog: Progress = { categories: [], correctCategories: [], reached: [] };
  let pos = 0;
  let done = 0;
  let score = 0;
  let completed = false;
  /** Het vraagstuk dat het laatst op het blad stond: Verkennen toont het opnieuw met de Tip of opgelost. */
  let current: Drawn | null = null;

  // Verkennen: wat de app nu toont. Elk aanbod vervangt het vorige; hetzelfde aanbod gaat niet opnieuw.
  const now: Now = {};
  let offered = '';
  function offer() {
    const o = exploreOffer(now);
    const key = JSON.stringify(o);
    if (key === offered) return;
    offered = key;
    sw.offer(o);
  }
  function showing(toon: Toon) {
    now.toon = toon;
    offer();
  }

  // "Volgende" doet enkel iets als er een volgende stap klaarstaat; een tweede klik vindt niets meer.
  // Volgende verschijnt waar Reken uit stond: de tweede klik van een dubbelklik mag "Juist" niet overslaan.
  let onNext: (() => void) | null = null;
  let nextFrom = 0;
  const armNext = (go: () => void) => {
    onNext = go;
    nextFrom = performance.now() + 400;
  };
  document.getElementById('next')!.addEventListener('click', () => {
    if (performance.now() < nextFrom) return;
    const go = onNext;
    onNext = null;
    go?.();
  });

  let isReady = false;
  const ready = () => {
    if (isReady) return;
    isReady = true;
    sw.ready();
  };

  /** Het voorbeeld is gedaan (opgelost of overgeslagen): de volgende keer niet meer. */
  function guideDone() {
    if (saved.guideDone) return;
    saved.guideDone = true;
    sw.save(saved);
  }

  function guide() {
    const d = drawProblem(GUIDE, rnd);
    let view: SheetView | null = null;
    const autoTip = () => view?.showTip();
    view = showProblem(
      d,
      {
        onChange: autoTip,
        onComputed(_r, verdict) {
          if (verdict !== 'ok') return autoTip();
          guideDone();
          hideSkip();
          armNext(() => problem());
        },
      },
      BOOT_SHELF,
      {
        pill: UI.example,
        skip() {
          onNext = null;
          guideDone();
          problem();
        },
      },
    );
    setNextLabel(false);
    autoTip();
    showing('voorbeeld');
  }

  /**
   * Toont het vraagstuk op plaats `pos`, met nieuwe getallen. Verkennen geeft het vraagstuk zelf mee, en wat er
   * te zien moet zijn: dan klikt de app zelf op Tip, of zet ze de oplossing op het blad en rekent ze uit.
   */
  function problem(d: Drawn = drawProblem(template(queue[pos].id), rnd), toon: Toon = 'vraagstuk') {
    const t = d.t;
    const rec: ProblemRecord = {
      id: t.id,
      skill: t.theme as SkillId,
      level: t.level,
      hints: 0,
      wrong: false,
      startedAt: Date.now(),
    };
    let answered = false;
    const view = showProblem(
      d,
      {
        onChange() {},
        onHint() {
          if (!answered) rec.hints++;
          showing('tip');
        },
        onComputed(r, verdict) {
          if (answered) return;
          if (verdict === 'wrong') rec.wrong = true;
          if (verdict !== 'ok' || !r.asked) return;
          answered = true;
          solved(t, rec, r.asked.value, d.truth[t.asked]);
        },
      },
      shelfWith(shelf, t),
      { count: UI.count(pos + 1, total) },
    );
    setNextLabel(pos === total - 1);
    current = d;
    // Een nieuw vraagstuk kan een andere vaardigheid of een ander niveau zijn: Verkennen volgt.
    if (isSkill(t.theme)) {
      now.skill = t.theme;
      now.level = t.level;
    }
    now.toon = 'vraagstuk';
    if (toon === 'tip') view.hint();
    else if (toon === 'opgelost') view.solve();
    offer();
  }

  function solved(t: Template, rec: ProblemRecord, value: number, truth: number) {
    const o = outcome(rec, value, truth, t.asked, Date.now(), prog);
    // Bewijs enkel voor een echte vaardigheid (?t=boot is het voorbeeld, zonder vaardigheid in het manifest).
    if (isSkill(rec.skill)) {
      sw.answer(o.answer);
      for (const m of o.milestones) sw.milestone(m);
    }
    prog.reached.push(...o.milestones);
    if (o.correct) {
      score++;
      if (isSkill(rec.skill)) prog.correctCategories.push(categoryOf(rec.skill));
    }
    done++;
    sw.progress(done, total);
    if (isSkill(rec.skill)) {
      saved.again = updateAgain(saved.again, t.id, o.correct);
      sw.save(saved);
    }
    if (!o.correct) queue = requeue(queue, pos, t.id);
    showing('opgelost');
    armNext(() => {
      pos++;
      if (pos < total) problem();
      else finish();
    });
  }

  async function finish() {
    if (completed) return;
    completed = true;
    showEnd(score, total);
    await sw.complete(score, total);
  }

  /** De reeks klaarzetten met deze onderwerpen. Alles begint opnieuw: na het eindscherm kan Verkennen een nieuwe reeks nodig hebben. */
  function plan(chosen: CategoryId[]) {
    cats = chosen;
    queue = only ? [{ id: only.id, again: false }] : planSeries(chosen, sw.count, saved.again, rnd);
    total = queue.length;
    shelf = only ? shelfOf(only) : { cats: chosen };
    // De mijlpaal "elk gekozen onderwerp" telt enkel de onderwerpen die echt in de reeks zitten.
    const inQueue = new Set<CategoryId>();
    for (const x of queue) {
      const sk = template(x.id).theme;
      if (isSkill(sk)) inQueue.add(categoryOf(sk));
    }
    prog.categories = CATEGORIES.map((c) => c.id).filter((c) => inQueue.has(c));
    prog.correctCategories = [];
    prog.reached = [];
    pos = 0;
    done = 0;
    score = 0;
    completed = false;
  }

  /** De reeks klaarzetten en beginnen (met het voorbeeld als het de eerste keer is). */
  function begin(chosen: CategoryId[]) {
    plan(chosen);
    const withGuide = !only && !saved.guideDone && sw.mode !== 'classroom' && p.gids !== false;
    if (withGuide) guide();
    else problem();
  }

  /**
   * Verkennen: meteen naar de keuze, zonder te herladen. Het gekozen vraagstuk komt op de huidige plaats in de reeks
   * (zonder reeks, op het keuzescherm of na het eindscherm, eerst een nieuwe reeks), en Volgende gaat daarna gewoon
   * verder. Zonder "Ander vraagstuk" blijft het vraagstuk dat er al stond als het bij de keuze past: zo toont
   * "Tip" of "Opgelost" hetzelfde vraagstuk.
   */
  function explore(c: ExploreChoice) {
    const pick = readChoice(c, now);
    onNext = null;
    showApp();
    if (pos >= total) plan(cats);
    now.skill = pick.skill;
    now.level = levelFor(pick.skill, pick.level);
    if (pick.toon === 'voorbeeld') return guide();
    const keep = !c.again && current?.t.theme === pick.skill && current.t.level === now.level;
    const d = keep && current ? current : drawProblem(templateFor(pick.skill, pick.level, rnd, c.again ? current?.t.id : undefined), rnd);
    queue = queue.slice();
    queue[pos] = { id: d.t.id, again: false };
    total = queue.length;
    problem(d, pick.toon);
  }

  sw.onExplore(explore);
  if (only || sw.assigned) begin(sw.categories);
  else showChoose(begin);
  offer(); // ook op het keuzescherm, zonder waarden: er staat nog niets
  ready();
}

main().catch((e) => console.error(e));

