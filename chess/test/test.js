// Checks the rules, the math, the data, the models and the built pages. No packages needed:   node test/test.js
const fs = require('fs'), assert = require('assert'), { C, loadNet, loadCards, at } = require('../files.js');
const only = process.argv[2], test = (name, f) => { if (only && !name.includes(only)) return; const t = Date.now(); f(); console.log(`ok  ${name} (${((Date.now() - t) / 1000).toFixed(1)}s)`); };
const P = f => new C.Position(f), mv = (pos, t) => pos.legalMoves().find(m => C.uci(m) === t), playAll = (pos, list) => { for (const t of list.split(' ')) { const m = mv(pos, t); assert(m !== undefined, t); pos.play(m); } return pos; };

// The right counts are published at https://www.chessprogramming.org/Perft_Results, and Stockfish gives the same ones
test('rules: every line of play is counted right from six positions', () => {
  for (const [fen, depth, count] of [[C.START, 4, 197281], ['r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1', 3, 97862], ['8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1', 5, 674624], ['r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1', 4, 422333], ['rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ - 1 8', 3, 62379], ['r4rk1/1pp1qppp/p1np1n2/2b1p1B1/2B1P1b1/P1NP1N2/1PP1QPPP/R4RK1 w - - 0 10', 3, 89890]]) assert.strictEqual(C.perft(P(fen), depth), count, fen);
});
test('rules: castling, en passant, promotion and taking moves back', () => {
  const a = P('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1'); assert(mv(a, 'e1g1') && mv(a, 'e1c1')); a.play(mv(a, 'e1g1')); assert.strictEqual(a.fen(), 'r3k2r/8/8/8/8/8/8/R4RK1 b kq - 1 1'); a.back(); assert.strictEqual(a.fen(), 'r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1');
  assert(!mv(P('r3kr2/8/8/8/8/8/8/R3K2R w KQq - 0 1'), 'e1g1'), 'the king may not cross an attacked square');
  assert(mv(P('1r2k3/8/8/8/8/8/8/R3K3 w Q - 0 1'), 'e1c1'), 'only the rook crosses b1, so an attack there does not matter');
  const e = playAll(P(), 'e2e4 a7a6 e4e5 d7d5'); assert(mv(e, 'e5d6')); e.play(mv(e, 'e5d6')); assert.strictEqual(e.board[35], 0); e.back(); playAll(e, 'g1f3 a6a5'); assert(!mv(e, 'e5d6'), 'only right away');
  const q = P('8/P6k/8/8/8/8/8/K7 w - - 0 1'); assert.deepStrictEqual(q.legalMoves().filter(m => C.promo(m)).map(C.uci).sort(), ['a7a8b', 'a7a8n', 'a7a8q', 'a7a8r']);
});
test('rules: checkmate, stalemate and the four kinds of draw', () => {
  assert.deepStrictEqual(playAll(P(), 'f2f3 e7e5 g2g4 d8h4').result(), { winner: -1, why: 'checkmate' });
  assert.strictEqual(P('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1').result().why, 'stalemate');
  const r = playAll(P(), 'g1f3 g8f6 f3g1 f6g8 g1f3 g8f6 f3g1'); assert.strictEqual(r.result(), null); assert.strictEqual(playAll(r, 'f6g8').result().why, 'the same position three times');
  assert.strictEqual(P('7k/8/8/8/8/8/R7/K7 w - - 100 90').result().why, '50 moves without a capture or a pawn move');
  for (const f of ['7k/8/8/8/8/8/8/K7 w - - 0 1', '7k/8/8/8/8/8/8/KB6 w - - 0 1', '7k/8/8/8/8/8/8/KN6 w - - 0 1', '5b1k/8/8/8/8/8/8/K1B5 w - - 0 1']) assert(P(f).result(), f);
  for (const f of ['7k/8/8/8/8/8/P7/K7 w - - 0 1', '7k/8/8/8/8/8/8/KBN5 w - - 0 1', '6bk/8/8/8/8/8/8/K1B5 w - - 0 1']) assert.strictEqual(P(f).result(), null, f);
  assert.strictEqual(P('6k1/5ppp/8/8/8/8/8/K3R3 w - - 0 1').san(mv(P('6k1/5ppp/8/8/8/8/8/K3R3 w - - 0 1'), 'e1e8')), 'Re8#');
});
test('model: the sizes add up, and turning the board around changes nothing', () => {
  assert.deepStrictEqual([C.INPUTS, C.MOVES, C.countNumbers([512])], [780, 1792, 1319681]);
  const net = loadNet(3), turn = f => { const [b, t, c, ...r] = f.split(' '), sw = s => s.replace(/[a-z]/gi, x => x < 'a' ? x.toLowerCase() : x.toUpperCase()); return [b.split('/').reverse().map(sw).join('/'), t === 'w' ? 'b' : 'w', c === '-' ? c : [...sw(c)].sort().join(''), ...r].join(' '); };
  for (const f of ['r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4', '4k3/8/8/3q4/8/2N5/8/4K3 b - - 0 1']) { const a = C.think(net, P(f)), b = C.think(net, P(turn(f))); assert(Math.abs(a.score - b.score) < 1e-6); assert(Math.abs(Math.max(...a.chances) - Math.max(...b.chances)) < 1e-6); }
});
test('model: backpropagation gives the right gradient', () => {
  for (const hidden of [[12], [12, 8]]) {
    const net = C.makeNet(hidden, 3), g = C.makeNet(hidden), pos = P('r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R b KQkq - 0 1'), on = C.encode(pos), ids = C.playable(pos.legalMoves()).map(m => C.moveId(m, -1));
    for (let i = 0; i < net.move_weights.length; i++) net.move_weights[i] *= 30;
    const loss = () => C.learn(net, C.makeNet(hidden), on, ids, 4, 1, 0.3, 0.7); C.learn(net, g, on, ids, 4, 1, 0.3, 0.7);
    let n = 0; for (let i = 0; i < net.numbers.length && n < 400; i++) { if (!g.numbers[i]) continue; n++; const v = net.numbers[i]; net.numbers[i] = v + 0.003; const up = loss(), a = net.numbers[i]; net.numbers[i] = v - 0.003; const d = loss(), b = net.numbers[i]; net.numbers[i] = v; assert(Math.abs((up - d) / (a - b) - g.numbers[i]) < 1e-3); }
    assert.strictEqual(n, 400);
  }
});
test('practice: a group of moves is compared with its own average', () => {
  const net = loadNet(2), notes = [], g = C.practiceInGroups(net, net, C.rng(4), C.START, { longest: 30, notes });
  assert.strictEqual(notes.length, g.moves);
  for (const n of notes) { assert.strictEqual(n.tried.reduce((s, t) => s + t.times, 0), 8); assert(Math.abs(n.tried.reduce((s, t) => s + t.times * t.score, 0) / 8 - n.average) < 1e-6); }
  for (const s of g.seen) assert(Math.abs(s.push.reduce((a, b) => a + b, 0)) < 1e-6, 'pushes up and down cancel out');
});
test('small copies: rounding the weights changes a chance by less than 5 points', () => {
  const small = new Function(['rules', 'model', 'small'].map(n => fs.readFileSync(at('src', n + '.js'), 'utf8')).join('') + ';return { shrink, grow }')(), net = loadNet(3), copy = small.grow(small.shrink(net), net.hidden);
  for (const f of ['r1bqkbnr/1ppp1ppp/p1B5/4p3/4P3/5N2/PPPP1PPP/RNBQK2R b KQkq - 0 4', C.START]) { const a = C.think(net, P(f)), b = C.think(copy, P(f)); assert(Math.abs(a.score - b.score) < 0.05); a.chances.forEach((p, i) => assert(Math.abs(p - b.chances[i]) < 0.05)); }
});
test('search: skipping lines never changes the answer', () => {
  const net = loadNet(3), s = new C.Search(net);
  const full = (pos, d, ply) => { if (pos.half >= 100 || pos.tooFewPieces()) return 0; const check = pos.inCheck(); if (d <= 0 && !check) return s.quiet(pos, -Infinity, Infinity, ply, 0); const m = C.playable(pos.legalMoves()); if (!m.length) return check ? ply - C.MATE : 0; let top = -Infinity; for (const x of m) { pos.make(x); top = Math.max(top, -full(pos, d - 1, ply + 1)); pos.unmake(); } return top; };
  for (const f of ['4k3/pp3ppp/8/3r4/8/2N5/PP3PPP/4K3 w - - 0 1', '8/5k2/3p4/2pP4/2P1K3/8/8/8 w - - 0 1', 'r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4']) {
    const pos = P(f); let top = -Infinity; s.looks = 0; for (const m of C.playable(pos.legalMoves())) { pos.make(m); top = Math.max(top, -full(pos, 1, 1)); pos.unmake(); }
    assert(Math.abs(new C.Search(net).run(pos, 2).tried[0].score - top) < 1e-5, f);
  }
  assert.strictEqual(C.uci(C.choose(net, P('6k1/5ppp/8/8/8/8/8/K3R3 w - - 0 1'), 1)), 'e1e8', 'it finds a checkmate in one');
});
test('data: the cards are legal, and no exam position is in the training cards', () => {
  const key = (c, i) => Buffer.from(c.buffer, c.byteOffset + i * C.CARD, 34).toString('latin1'), exam = loadCards('exam'), n = exam.length / C.CARD, seen = new Set(), pos = P();
  for (let i = 0; i < n; i++) seen.add(key(exam, i));
  for (const name of ['careful', 'quick']) { const c = loadCards(name), m = c.length / C.CARD; let both = 0; for (let i = 0; i < m; i++) if (seen.has(key(c, i))) both++; assert.strictEqual(both, 0, `${both} exam positions are also in the ${name} cards`); for (let i = 0; i < m; i += Math.ceil(m / 3000)) { const x = C.readCard(c, i, pos); assert(pos.legalMoves().includes(x.move)); assert(Math.abs(x.score) <= 30000 && Math.abs(x.result) <= 1); } }
});
test('data: packing whole games loses nothing', () => { const c = loadCards('quick').slice(0, 20000 * C.CARD); assert.strictEqual(Buffer.compare(Buffer.from(C.unpackGames(C.packGames(c))), Buffer.from(c)), 0); });
test('pages: the built files match src/', () => { for (const [name, text] of Object.entries(require('../build.js')())) assert(fs.readFileSync(at(name), 'utf8') === text, name + ' is out of date. Run node build.js'); });
test('play.js: a short match runs to the end', () => {
  const said = require('child_process').execFileSync(process.execPath, [at('play.js'), 'match', 'stage-3:1', 'random', '2'], { encoding: 'utf8' });
  assert.match(said, /Game 2: .*\n.*stage-3:1: \d wins, \d draws, random: \d wins/);
});
