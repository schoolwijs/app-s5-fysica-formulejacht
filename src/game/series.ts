// De reeks: welke sjablonen in welke volgorde, en een fout vraagstuk dat terugkomt.

import { type CategoryId, categoryOf, SKILLS, type SkillId } from '../content/formulas';
import { type Template, TEMPLATES } from '../content/problems';

export interface QueueItem { id: string; again: boolean }

/**
 * De vaardigheid op elke plaats: de onderwerpen om beurten, en binnen een onderwerp de vaardigheden om beurten.
 * Beide beginnen op een willekeurige plaats: anders zit een onderwerp altijd op hetzelfde niveau, en komen bij
 * een korte reeks dezelfde onderwerpen en vaardigheden (bv. altijd beweging, nooit krachten) aan bod.
 */
function slots(cats: readonly CategoryId[], count: number, rnd: () => number): SkillId[] {
  const first = Math.floor(rnd() * cats.length);
  const skillsOf = (c: CategoryId) => SKILLS.filter((s) => s.category === c);
  const turns = new Map<CategoryId, number>(cats.map((c) => [c, Math.floor(rnd() * skillsOf(c).length)]));
  const out: SkillId[] = [];
  for (let i = 0; i < count; i++) {
    const c = cats[(first + i) % cats.length];
    const skills = skillsOf(c);
    const k = turns.get(c)!;
    turns.set(c, k + 1);
    out.push(skills[k % skills.length].id);
  }
  return out;
}

/**
 * `count` vraagstukken uit de gekozen onderwerpen: de onderwerpen om beurten (en daarbinnen de vaardigheden),
 * van makkelijk naar moeilijker, eerst nog niet gebruikte sjablonen, nooit twee keer hetzelfde na elkaar.
 * Bewaarde sjablonen (fout of met hulp de vorige keer) komen terug op een plaats met dezelfde vaardigheid.
 */
export function planSeries(cats: readonly CategoryId[], count: number, stored: string[], rnd: () => number): QueueItem[] {
  const pool = TEMPLATES.filter((t) => t.theme !== 'drijven' && cats.includes(categoryOf(t.theme)));
  if (!pool.length || !cats.length) return [];
  const themes = slots(cats, count, rnd);
  const maxLevel = Math.max(...pool.map((t) => t.level));
  const used = new Set<string>();
  const out: Template[] = [];
  for (let i = 0; i < count; i++) {
    const theme = themes[i];
    const goal = 1 + Math.floor((i * maxLevel) / count);
    const inTheme = pool.filter((t) => t.theme === theme);
    const fresh = inTheme.filter((t) => !used.has(t.id));
    let cands = fresh.length ? fresh : inTheme;
    const prev = out[i - 1]?.id;
    if (cands.some((t) => t.id !== prev)) cands = cands.filter((t) => t.id !== prev);
    else if (inTheme.some((t) => t.id !== prev)) cands = inTheme.filter((t) => t.id !== prev);
    const best = Math.min(...cands.map((t) => Math.abs(t.level - goal)));
    let pick = cands.filter((t) => Math.abs(t.level - goal) === best);
    const low = Math.min(...pick.map((t) => t.level));
    pick = pick.filter((t) => t.level === low);
    const t = pick[Math.floor(rnd() * pick.length)];
    out.push(t);
    used.add(t.id);
  }

  const queue: QueueItem[] = out.map((t) => ({ id: t.id, again: false }));
  const back = stored
    .map((id) => pool.find((t) => t.id === id))
    .filter((t): t is Template => !!t)
    .slice(0, Math.floor(count / 3));
  for (const t of back) {
    let bestPos = -1;
    let bestDiff = Infinity;
    for (let i = 1; i < queue.length; i++) {
      if (queue[i].again || themes[i] !== t.theme) continue;
      if (queue[i - 1]?.id === t.id || queue[i + 1]?.id === t.id) continue;
      const diff = Math.abs(out[i].level - t.level);
      if (diff < bestDiff) {
        bestDiff = diff;
        bestPos = i;
      }
    }
    if (bestPos >= 0) queue[bestPos] = { id: t.id, again: true };
  }
  return queue;
}

/** Het onderwerp van een sjabloon in de reeks (undefined voor een onbekend id). */
function topicOf(id: string): CategoryId | undefined {
  const t = TEMPLATES.find((x) => x.id === id);
  return t && t.theme !== 'drijven' ? categoryOf(t.theme) : undefined;
}

/**
 * Een vraagstuk dat met hulp of na een fout opgelost werd, komt na 3 andere terug (binnen de reeks), of zo laat
 * als nog kan, maar nooit vlak na zichzelf of naast hetzelfde sjabloon, en nooit in de plaats van het enige
 * vraagstuk van een gekozen onderwerp. Is er geen plaats, dan niet in deze reeks (het is wel bewaard voor de
 * volgende keer).
 */
export function requeue(queue: QueueItem[], pos: number, id: string): QueueItem[] {
  const j = Math.min(pos + 4, queue.length - 1);
  const only = (i: number) => {
    const c = topicOf(queue[i].id);
    return c !== undefined && !queue.some((x, k) => k !== i && topicOf(x.id) === c);
  };
  for (let i = j; i >= pos + 2; i--) {
    if (queue[i].again || queue[i - 1].id === id || queue[i + 1]?.id === id || only(i)) continue;
    const out = queue.slice();
    out[i] = { id, again: true };
    return out;
  }
  return queue;
}
