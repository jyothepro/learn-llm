// The slow work: thinking about a move, training and matches. A page runs this beside the page, so that buttons keep working.
// (The same code can also run inside the page, if a browser does not allow the first way.)
const NETS = {};
const PIECE_VALUE = [0, 1, 3, 3, 5, 9, 0];
// A player with one rule and no learning: count the pieces (pawn 1, knight and bishop 3, rook 5, queen 9), and look ahead
function count(pos) { let s = 0; for (const p of pos.board) s += p > 0 ? PIECE_VALUE[p] : -PIECE_VALUE[-p]; return s * pos.turn; }
const bigFirst = (pos, moves) => moves.sort((a, b) => Math.abs(pos.board[to(b)]) - Math.abs(pos.board[to(a)]));
function countTakes(pos, low, high) { const s = count(pos); if (s >= high) return s; if (s > low) low = s; for (const m of bigFirst(pos, pos.legalMoves(true))) { pos.make(m); const v = -countTakes(pos, -high, -low); pos.unmake(); if (v >= high) return v; if (v > low) low = v; } return low; }
function countAhead(pos, depth, low, high) { const moves = pos.legalMoves(); if (!moves.length) return pos.inCheck() ? -1000 - depth : 0; if (!depth) return countTakes(pos, low, high); for (const m of bigFirst(pos, moves)) { pos.make(m); const v = -countAhead(pos, depth - 1, -high, -low); pos.unmake(); if (v >= high) return v; if (v > low) low = v; } return low; }
function counter(pos, depth, dice) { let top = -Infinity, good = []; for (const m of pos.legalMoves()) { pos.make(m); const v = -countAhead(pos, depth - 1, -Infinity, Infinity); pos.unmake(); if (v > top) { top = v; good = [m]; } else if (v === top) good.push(m); } return good[dice() * good.length | 0]; }

// A player is written as "stage-3:2" (a model, and how far it looks ahead), "count:1" or "random"
function pickMove(player, pos, dice) {
  const [who, n] = player.split(':');
  if (who === 'random') { const m = pos.legalMoves(); return m[dice() * m.length | 0]; }
  if (who === 'count') return counter(pos, +n, dice);
  return choose(NETS[who], pos, +n, 40000);
}
const wait = () => new Promise(r => setTimeout(r));
const jobs = {
  net({ name, hidden, bytes, numbers }) { NETS[name] = bytes ? grow(bytes, hidden) : makeNet(hidden, null, numbers); },
  // One position: what does the model think, and what does it play?
  move({ name, first, moves, ahead }) {
    const pos = new Position(first); for (const m of moves) pos.play(m);
    const net = NETS[name], feel = think(net, pos), began = Date.now();
    const list = feel.moves.map((m, i) => ({ move: m, chance: feel.chances[i] })).sort((a, b) => b.chance - a.chance);
    if (!ahead) return { move: list[0].move, list, score: feel.score, looks: 1, depth: 0, ms: Date.now() - began };
    const r = new Search(net, { maxLooks: 60000 }).run(pos, ahead);
    return { move: r.move, list, tried: r.tried.slice(0, 5).map(t => ({ move: t.move, score: Math.abs(t.score) > MATE - 100 ? Math.sign(t.score) : Math.tanh(t.score), mate: Math.abs(t.score) > MATE - 100, line: t.line })), score: Math.abs(r.tried[0].score) > MATE - 100 ? Math.sign(r.tried[0].score) : Math.tanh(r.tried[0].score), looks: r.looks, depth: r.depth, ms: Date.now() - began };
  },
  // One move by any player
  player({ player, first, moves }) { const pos = new Position(first); for (const m of moves) pos.play(m); return pickMove(player, pos, Math.random); },
  async match({ a, b, games, starts, seed = 1 }, post) {
    const t = { a: 0, draw: 0, b: 0 }, dice = rng(seed);
    for (let g = 0; g < games; g++) {
      const pos = new Position(starts[(g >> 1) % starts.length]), first = pos.turn, moves = []; let end;
      while (!(end = pos.result()) && moves.length < 300) { const m = pickMove((pos.turn === first) === !(g & 1) ? a : b, pos, dice); pos.play(m); moves.push(m); if (moves.length % 8 === 0) await wait(); }
      const w = end ? end.winner : 0, who = !w ? 'draw' : (w === first) === !(g & 1) ? 'a' : 'b';
      t[who]++; post({ done: g + 1, ...t, fen: pos.fen(), last: moves[moves.length - 1], why: end ? end.why : 'stopped after 300 moves', who, start: starts[(g >> 1) % starts.length], moves });
      await wait();
    }
    return t;
  },
  // Train a small model from zero, on one core, with the same math as the big one
  async train({ packed, exam, hidden, epochs, batch = 128, rate = 0.002, seed = 1, name }, post) {
    const cards = unpackGames(packed), n = cards.length / CARD, net = makeNet(hidden, seed), g = makeNet(hidden), opt = makeAdam(net.numbers.length), dice = rng(seed), order = Uint32Array.from({ length: n }, (_, i) => i), pos = new Position(), steps = Math.floor(n / batch) * epochs;
    NETS[name] = net; post({ step: 0, steps, seen: 0, exam: examine(net, exam) });
    for (let i = 0, loss = 0, k = 0, t = Date.now(); i < steps; i++) {
      const at = i % Math.floor(n / batch) * batch;
      if (!at) for (let a = n - 1; a > 0; a--) { const b = dice() * (a + 1) | 0, x = order[a]; order[a] = order[b]; order[b] = x; }
      for (let c = at; c < at + batch; c++) { const card = readCard(cards, order[c], pos), moves = playable(pos.legalMoves()), right = moves.indexOf(card.move); loss += learn(net, g, encode(pos), moves.map(m => moveId(m, pos.turn)), Math.max(0, right), right < 0 ? 0 : 1, chanceOf(card.score), 1); }
      adamStep(opt, net.numbers, g.numbers, rate * (1 + Math.cos(Math.PI * i / steps)) / 2 + 1e-5, batch); k++;
      const big = Math.ceil(steps / 40);
      if ((i + 1) % big === 0 || i === steps - 1) { post({ step: i + 1, steps, seen: (i + 1) * batch, loss: loss / k / batch, exam: examine(net, exam) }); loss = k = 0; }
      if (Date.now() - t > 40) { await wait(); t = Date.now(); }
    }
    return { numbers: net.numbers.slice() };
  },
  practice({ name, start, seed }) { const notes = [], g = practiceInGroups(NETS[name], NETS[name], rng(seed), start, { notes }); return { moves: g.pos.past.filter((_, i) => i % 6 === 0), winner: g.winner, why: g.why, notes }; },
  exam({ name, cards }) { return examine(NETS[name], cards); },
};
// How often is the model's first choice the teacher's move? And how far off is its score, from 0 to 2?
function examine(net, cards) {
  const pos = new Position(), n = cards.length / CARD; let hits = 0, off = 0;
  for (let i = 0; i < n; i++) { const c = readCard(cards, i, pos), t = think(net, pos); if (best(t) === c.move) hits++; off += Math.abs(t.score - chanceOf(c.score)); }
  return { match: hits / n, off: off / n, n };
}
