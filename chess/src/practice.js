// Practice games: the AI plays against itself, and learns from the games. There are two ways to do it.
const roll = (chances, dice) => { let u = dice(), i = 0; while (i < chances.length - 1 && (u -= chances[i]) >= 0) i++; return i; };

// The way we use: look 1 ahead at every move, and turn the scores into wished chances. A move that scores higher gets a bigger share.
// So its slow thinking becomes the teacher of its fast feeling. sharp says how strongly the best move is preferred
function practiceGame(net, dice, start, { longest = 200, sharp = 10 } = {}) {
  const pos = new Position(start), seen = [], search = new Search(net);
  let end, moves = 0;
  while (!(end = pos.result()) && moves < longest) {
    const feel = think(net, pos), list = feel.moves.map((m, i) => [feel.chances[i], m]).sort((a, b) => b[0] - a[0]).map(x => x[1]);
    let top = -Infinity;                                            // a move that is far behind the best one gets almost no share, so its exact score does not matter
    const scores = list.map(m => {
      pos.play(m);
      const draw = pos.repeats() >= 2 || pos.half >= 100 || pos.tooFewPieces(), s = draw ? 0 : -search.best(pos, 0, -Infinity, -(top - 8 / sharp), 1);
      pos.back(); if (s > top) top = s; return s;
    });
    const wish = softmax(scores.map(s => sharp * (s - top)));
    seen.push({ on: encode(pos), ids: list.map(m => moveId(m, pos.turn)), wish, score: Math.tanh(top), turn: pos.turn });
    pos.play(list[roll(wish, dice)]); moves++;
  }
  const winner = end ? end.winner : 0;
  return { seen, moves, winner, why: end ? end.why : 'too long', pos };
}

// The way that worked in tic-tac-toe: no looking ahead, only the result of the game says what was good.
// The model plays one side, and an earlier version of itself plays the other
function practiceByResult(net, old, dice, start, longest = 200) {
  const pos = new Position(start), side = dice() < 0.5 ? 1 : -1, seen = [];
  let end, moves = 0;
  while (!(end = pos.result()) && moves < longest) {
    const mine = pos.turn === side, t = think(mine ? net : old, pos), pick = roll(t.chances, dice);
    if (mine) seen.push({ on: encode(pos), ids: t.moves.map(m => moveId(m, pos.turn)), pick, score: t.score, turn: pos.turn });
    pos.play(t.moves[pick]); moves++;
  }
  return { seen, side, moves, winner: end ? end.winner : 0, why: end ? end.why : 'too long', pos };
}

// Group practice. In each position of its own game, the model rolls the dice "tries" times. A judge scores every move it came up with.
// Moves above the average of the group get a push up, and moves below it get a push down
function practiceInGroups(net, judge, dice, start, { longest = 200, tries = 8, notes = null } = {}) {
  const pos = new Position(start), seen = [], search = new Search(judge);
  let end, moves = 0, reward = 0;
  while (!(end = pos.result()) && moves < longest) {
    const t = think(net, pos), push = new Float32Array(t.moves.length), scores = new Map(), picks = Array.from({ length: tries }, () => roll(t.chances, dice));
    for (const i of picks) if (!scores.has(i)) scores.set(i, scoreAfter(search, pos, t.moves[i]));
    const average = picks.reduce((s, i) => s + scores.get(i), 0) / tries;
    for (const i of picks) push[i] += (scores.get(i) - average) / tries;
    notes?.push({ average, tried: [...scores].map(([i, s]) => ({ move: t.moves[i], times: picks.filter(p => p === i).length, score: s })) });
    push.push = true; reward += average;
    if (scores.size > 1) seen.push({ on: encode(pos), ids: t.moves.map(m => moveId(m, pos.turn)), push });
    pos.play(t.moves[picks[0]]); moves++;
  }
  return { seen, moves, reward: reward / moves, winner: end ? end.winner : 0, why: end ? end.why : 'too long', pos };
}
// The judge plays the move, lets the other side finish its captures, and says who is winning then, from -1 to +1
function scoreAfter(search, pos, m) {
  pos.play(m);
  const draw = pos.repeats() >= 3 || pos.half >= 100 || pos.tooFewPieces(), s = draw ? 0 : -search.best(pos, 0, -Infinity, Infinity, 1);
  pos.back(); return Math.tanh(s);
}
