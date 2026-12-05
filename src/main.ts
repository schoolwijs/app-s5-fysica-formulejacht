// Opstart (voorlopig): één vraagstuk via ?t=<sjabloon> (standaard de boot) en ?seed=<n>.
// De echte reeks met de Schoolwijs-koppeling komt in Taak 10.

import './ui/style.css';
import { drawProblem, mulberry32 } from './content/draw';
import { GUIDE, type Template, template } from './content/problems';
import { showProblem } from './ui/app';

const q = new URLSearchParams(location.search);
let t: Template;
try {
  t = template(q.get('t') ?? GUIDE.id);
} catch {
  t = GUIDE;
}
const seed = q.get('seed');
const rnd = mulberry32(seed && /^\d+$/.test(seed) ? Number(seed) : Date.now() >>> 0);

const start = () => showProblem(drawProblem(t, rnd), { onChange() {}, onComputed() {} });
document.getElementById('next')!.addEventListener('click', start);
start();
