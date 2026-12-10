// Opstart en de reeks: de onderwerpen kiezen (vrij oefenen), het uitgewerkte voorbeeld (de eerste keer),
// dan `count` vraagstukken met bewijs voor Schoolwijs.
//
// Onderwerpen: bij een opdracht die van de leerkracht (settings), anders kiest de leerling op het keuzescherm.
// ?t=<sjabloon> geeft één vraagstuk (standalone en preview), zonder keuzescherm.
// ?seed=<n> maakt de getallen vast; ?gids=0 slaat het voorbeeld over.

import './ui/style.css';
import { drawProblem, mulberry32 } from './content/draw';
import { CATEGORIES, type CategoryId, categoryOf, SKILLS, type SkillId } from './content/formulas';
import { GUIDE, type Template, template } from './content/problems';
import { planSeries, type QueueItem, requeue } from './game/series';
import { outcome, type ProblemRecord, type Progress, updateAgain } from './game/session';
import { connect, type Saved } from './sw';
import { UI } from './texts';
import { hideSkip, type Shelf, setNextLabel, setVersion, showChoose, showEnd, showProblem } from './ui/app';
import type { SheetView } from './ui/sheet';

const isSkill = (x: string): x is SkillId => SKILLS.some((t) => t.id === x);

/** De formules bij het voorbeeld: Kracht en beweging, en de Archimedeskracht. */
const BOOT_SHELF: Shelf = { cats: ['kracht-beweging'], extra: ['archimedes'] };

/** De formules bij één los vraagstuk (?t=): die van zijn onderwerp. */
const shelfOf = (t: Template): Shelf => (isSkill(t.theme) ? { cats: [categoryOf(t.theme)] } : BOOT_SHELF);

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
  let queue: QueueItem[] = [];
  let total = 0;
  let shelf: Shelf = { cats: [] };
  const prog: Progress = { categories: [], correctCategories: [], reached: [] };
  let pos = 0;
  let done = 0;
  let score = 0;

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
  }

  function problem() {
    const t = template(queue[pos].id);
    const d = drawProblem(t, rnd);
    const rec: ProblemRecord = {
      id: t.id,
      skill: t.theme as SkillId,
      level: t.level,
      hints: 0,
      wrong: false,
      startedAt: Date.now(),
    };
    let answered = false;
    showProblem(
      d,
      {
        onChange() {},
        onHint() {
          if (!answered) rec.hints++;
        },
        onComputed(r, verdict) {
          if (answered) return;
          if (verdict === 'wrong') rec.wrong = true;
          if (verdict !== 'ok' || !r.asked) return;
          answered = true;
          solved(t, rec, r.asked.value, d.truth[t.asked]);
        },
      },
      shelf,
      { count: UI.count(pos + 1, total) },
    );
    setNextLabel(pos === total - 1);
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
    armNext(() => {
      pos++;
      if (pos < total) problem();
      else finish();
    });
  }

  let completed = false;
  async function finish() {
    if (completed) return;
    completed = true;
    showEnd(score, total);
    await sw.complete(score, total);
  }

  /** De reeks klaarzetten met deze onderwerpen, en beginnen (met het voorbeeld als het de eerste keer is). */
  function begin(cats: CategoryId[]) {
    queue = only ? [{ id: only.id, again: false }] : planSeries(cats, sw.count, saved.again, rnd);
    total = queue.length;
    shelf = only ? shelfOf(only) : { cats };
    // De mijlpaal "elk gekozen onderwerp" telt enkel de onderwerpen die echt in de reeks zitten.
    const inQueue = new Set<CategoryId>();
    for (const x of queue) {
      const sk = template(x.id).theme;
      if (isSkill(sk)) inQueue.add(categoryOf(sk));
    }
    prog.categories = CATEGORIES.map((c) => c.id).filter((c) => inQueue.has(c));
    const withGuide = !only && !saved.guideDone && sw.mode !== 'classroom' && p.gids !== false;
    if (withGuide) guide();
    else problem();
  }

  if (only || sw.assigned) begin(sw.categories);
  else showChoose(begin);
  ready();
}

main().catch((e) => console.error(e));

