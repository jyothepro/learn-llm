// Puts the parts in src/ together into the pages that people open, and makes the small model files for them.   node build.js
//   lesson.html + nets/   the lesson. It loads the models from the folder nets
//   chess_lab.html        the lab. One file with everything inside
const fs = require('fs'), path = require('path'), { C, loadNet, loadCards, openings, at } = require('./files.js');
const part = name => fs.readFileSync(at('src', name), 'utf8'), b64 = a => Buffer.from(a.buffer, a.byteOffset, a.byteLength).toString('base64');
const engine = () => ['rules', 'model', 'data', 'search', 'practice', 'small', 'worker'].map(n => part(n + '.js')).join('\n');
const small = new Function(part('rules.js') + part('model.js') + part('small.js') + ';return { shrink, grow }')();

// 40 quick games in a row for looking at, 60,000 quick cards for training on the page, and 1,000 or 2,000 of the others
function sampleCards() {
  const quick = loadCards('quick'), careful = loadCards('careful'), exam = loadCards('exam'), dice = C.rng(5), cut = (c, a, n) => c.slice(a * C.CARD, (a + n) * C.CARD);
  const some = (c, n) => { const out = new Uint8Array(n * C.CARD), all = c.length / C.CARD; for (let i = 0; i < n; i++) out.set(cut(c, dice() * all | 0, 1), i * C.CARD); return out; };
  return { quick: b64(cut(quick, quick.length / C.CARD - 60000, 1000)), careful: b64(some(careful, 1000)), exam: b64(some(exam, 2000)), live: b64(C.packGames(Uint8Array.from(cut(quick, quick.length / C.CARD - 60000, 60000)))) };
}
const HEAD = title => `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><title>${title}</title>
<meta name="viewport" content="width=device-width, initial-scale=1">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Fredoka:wght@500;600&family=Nunito+Sans:wght@400;600;700&display=swap" rel="stylesheet">
<style>
${part('style.css')}</style></head><body>
<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs><marker id="ar" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0L10 5L0 10z" fill="currentColor"/></marker></defs></svg>
`;
function build() {
  const out = {}, nets = [0, 1, 2, 3].map(s => b64(small.shrink(loadNet(s)))), cards = sampleCards(), file = (name, value) => `(window.CHESS_FILES=window.CHESS_FILES||{})[${JSON.stringify(name)}]=${JSON.stringify(value)};\n`;
  nets.forEach((n, i) => out[`nets/stage-${i}.js`] = file('stage-' + i, n)); out['nets/cards.js'] = file('cards', cards);
  const { html, data } = require('./src/lesson_page.js')();
  const script = (...names) => `<script id="engine">\n${engine()}</script>\n<script>\n${names.map(part).join('\n')}</script>`;
  out['lesson.html'] = HEAD('How a chess AI learns') + html + `<script>window.LESSON=${JSON.stringify(data.page)}</script>\n` + script('board.js', 'ui.js', 'lesson.js') + '\n</body></html>\n';
  out['chess_lab.html'] = HEAD('Chess AI lab') + part('lab.html') + `<script>${nets.map((n, i) => file('stage-' + i, n)).join('')}${file('cards', cards)}window.CHESS_STARTS=${JSON.stringify(openings())}</script>\n` + script('board.js', 'ui.js', 'lab.js') + '\n</body></html>\n';
  return out;
}
if (require.main === module) for (const [name, text] of Object.entries(build())) { fs.mkdirSync(path.dirname(at(name)), { recursive: true }); fs.writeFileSync(at(name), text); console.log(`Wrote ${name}, ${Math.round(text.length / 1024)} KB`); }
module.exports = build;
