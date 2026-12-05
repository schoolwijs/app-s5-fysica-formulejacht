// Controleert de build voor Schoolwijs (zie llms.txt): precies drie bestanden, de SDK-tags, niets van buiten.
import { readdirSync, readFileSync } from 'node:fs';

const fail = (msg) => {
  console.error(`check-dist: ${msg}`);
  process.exit(1);
};

const files = readdirSync('dist').sort();
const want = ['cover.svg', 'index.html', 'schoolwijs.json'];
if (files.join() !== want.join()) fail(`dist bevat ${files.join(', ')}; verwacht precies ${want.join(', ')}`);

const html = readFileSync('dist/index.html', 'utf8');
for (const tag of ['src="/_sdk/v1.js"', 'href="/_sdk/v1/theme.css"']) if (!html.includes(tag)) fail(`index.html mist ${tag}`);

const urls = (html.match(/https?:\/\/[^\s"'<>)]*/g) ?? []).filter((u) => !u.startsWith('http://www.w3.org/'));
if (urls.length) fail(`index.html verwijst naar buiten: ${[...new Set(urls)].slice(0, 5).join(', ')}`);

// Een regex-lookbehind is op Safari vóór 16.4 (oudere iPads) een syntaxfout: dan start de hele app niet.
if (/\(\?<[=!]/.test(html)) fail('index.html bevat een regex-lookbehind ((?<= of (?<!), die oudere iPads niet kennen');

for (const bad of ['eval(', 'new Function', 'alert(', 'confirm(', 'prompt(', 'localStorage', 'indexedDB', 'document.cookie'])
  if (html.includes(bad)) fail(`index.html bevat ${bad}`);

JSON.parse(readFileSync('dist/schoolwijs.json', 'utf8'));
console.log('check-dist: ok');
