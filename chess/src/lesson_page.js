// Fills the lesson with the measured results (results.json) and with one worked example from the real model
const fs = require('fs'), { C, loadNet, openings, at } = require('../files.js');
const N = v => Number(v).toLocaleString('en-US');
const EXAMPLE = 'r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4';

function helpers(R) {
  const words = [], word = (w, t) => { words.push([w, t]); return `<div><dt>${w}</dt><dd>${t}</dd></div>`; };
  word.all = () => words.slice().sort((a, b) => a[0].toLowerCase() < b[0].toLowerCase() ? -1 : 1);
  const bars = key => { const b = R.bars[key]; if (!b) return ''; const top = Math.max(...b.rows.map(r => r[1])); return `<div class="wb">${b.rows.map(([n, v, us]) => `<div${us ? ' class="us"' : ''}><p style="margin:0">${n}</p><span><i style="width:${(100 * v / top).toFixed(1)}%"></i></span><b>${v.toFixed(1)}%</b></div>`).join('')}</div>`; };
  const why = (title, kind, text, chart = '', caption = '') => `<div class="why"><h3>${title}</h3><p><span class="k ${kind === 'choice' ? 'p' : 'm'}">${kind === 'choice' ? 'Our choice' : 'Measured'}</span> ${text}</p>${caption && chart ? `<p class="wc">${caption}</p>` : ''}${chart}</div>`;
  const sum = rows => `<div class="sum">${rows.map(([a, b]) => `<div><span>${a}</span><span>${b}</span></div>`).join('')}</div>`;
  const quiz = (q, answers, because) => `<div data-quiz="${because}" style="margin-bottom:20px"><p><b>${q}</b></p><div class="row" style="margin-top:0">${answers.map(([a, ok]) => `<button type="button"${ok ? ' data-ok' : ''}>${a}</button>`).join('')}</div><output></output></div>`;
  return { word, why, bars, sum, N, quiz };
}

// One card, worked through with the untrained model: every number in the section "One move, all the math"
function worked() {
  const net = loadNet(0), pos = new C.Position(EXAMPLE), on = C.encode(pos), moves = C.playable(pos.legalMoves()), ids = moves.map(m => C.moveId(m, 1)), right = moves.findIndex(m => C.uci(m) === 'h5f7');
  const H = net.hidden[0], queen = on.find(i => i === 4 * 64 + 39), x = Array.from(C.look(net, on)), id = ids[right], RATE = 0.02;
  const totals = Array.from({ length: H }, (_, j) => net.biases1[j] + on.reduce((s, i) => s + net.weights1[i * H + j], 0));
  let n = 0; for (let j = 0; j < H; j++) if (Math.abs(x[j] * net.move_weights[id * H + j]) > Math.abs(x[n] * net.move_weights[id * H + n])) n = j;
  const f = (v, d = 3) => { const t = v.toFixed(d); return (+t === 0 ? (0).toFixed(d) : t).replace('-', '−'); }, wq = net.weights1[queen * H + n], out = net.move_weights[id * H + n];
  const z = ids.map(i => C.moveScore(net, C.look(net, on), i)), t = C.think(net, pos, moves), p = t.chances[right], sum = z.reduce((s, v) => s + Math.exp(v), 0), rest = z[right] - net.move_biases[id] - x[n] * out;
  const after = C.makeNet(net.hidden, null, net.numbers.slice()), g = C.makeNet(net.hidden); C.learn(after, g, on, ids, right, 1, 1, 1);
  const grad = g.move_weights[id * H + n]; for (let i = 0; i < after.numbers.length; i++) after.numbers[i] -= RATE * g.numbers[i];
  const q = C.think(after, pos, moves).chances[right];
  return { on: on.length, neuron: n + 1, queenInput: queen + 1, bias: f(net.biases1[n]), queenWeight: f(wq), restWeights: f(totals[n] - wq - net.biases1[n]), total: f(totals[n]), awake: x.filter(v => v > 0).length, moveId: id + 1, moveBias: f(net.move_biases[id]), outWeight: f(out, 4), restScore: f(rest), logit: f(z[right]), legal: moves.length, exp: f(Math.exp(z[right])), sumExp: f(sum, 2), p: f(p, 4), pp: f(100 * p, 1), even: f(100 / moves.length, 1), loss: f(-Math.log(p), 2), score: f(t.score, 2), target: 1, scoreLoss: f((t.score - 1) ** 2, 2), push: f(p - 1, 4), grad: f(grad, 3), rate: RATE, newWeight: f(out - RATE * grad, 3), after: f(100 * q, 1), lossAfter: f(-Math.log(q), 2), before: 100 * p };
}
// A position where a piece was just taken, after each stage: does the AI take back?
const TAKE = 'r1bqkbnr/1ppp1ppp/p1B5/4p3/4P3/5N2/PPPP1PPP/RNBQK2R b KQkq - 0 4';
const heads = () => [0, 1, 2, 3].map(s => { const pos = new C.Position(TAKE), t = C.think(loadNet(s), pos), list = t.moves.map((m, i) => [pos.san(m), 100 * t.chances[i]]).sort((a, b) => b[1] - a[1]), top = list.slice(0, 5); for (const t of ['dxc6', 'bxc6']) if (!top.some(m => m[0] === t)) top.push(list.find(m => m[0] === t)); return { moves: top, rest: list.length - top.length, restP: Math.max(0, 100 - top.reduce((x, m) => x + m[1], 0)), score: t.score }; });

// Positions, thought about by feel and with 1, 2 and 3 steps of looking ahead
const searches = R => R.search.map(searchSteps);
function searchSteps(X) {
  const net = loadNet(3), word = v => v > 0.96 ? 'winning' : v > 0.35 ? 'much better' : v > 0.12 ? 'better' : v > -0.12 ? 'about even' : v > -0.35 ? 'worse' : v > -0.96 ? 'much worse' : 'losing';
  return { fen: X.fen, name: X.name, steps: [0, 1, 2, 3].map(d => {
    const pos = new C.Position(X.fen), line = (list, p = new C.Position(X.fen)) => list.map(m => { const t = p.san(m); p.play(m); return t; }).join(', ');
    if (!d) { const t = C.think(net, pos), m = C.best(t); return { move: pos.san(m), from: C.from(m), to: C.to(m), looks: 1, score: word(t.score), say: X.say[0] }; }
    const r = new C.Search(net).run(pos, d), s = Math.abs(r.tried[0].score) > 900 ? Math.sign(r.tried[0].score) : Math.tanh(r.tried[0].score);
    return { move: pos.san(r.move), from: C.from(r.move), to: C.to(r.move), looks: r.looks, score: Math.abs(r.tried[0].score) > 900 ? 'checkmate' : word(s), line: line([r.move, ...r.tried[0].line].slice(0, 7)), say: X.say[d] };
  }) };
}
module.exports = () => {
  const R = JSON.parse(fs.readFileSync(at('src', 'results.json'))), W = worked(), H = helpers(R);
  const net = loadNet(3), size = Array.from({ length: 512 }, (_, j) => { let s = 0; for (let i = 0; i < 768; i++) s += net.weights1[i * 512 + j] ** 2; return [s, j]; }).sort((a, b) => b[0] - a[0]);
  const html = require('./lesson_a.js')(R, W, H) + require('./lesson_b.js')(R, W, H);
  if (/undefined|NaN|\[object/.test(html)) throw new Error('A number is missing: ' + html.match(/.{80}(undefined|NaN|\[object).{80}/s)?.[0]);
  return { html, W, data: { page: { neurons: size.slice(0, 24).map(x => x[1]), heads: heads(), search: searches(R), take: TAKE, starts: openings().slice(0, 200) } } };
};
