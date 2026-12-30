// Looking ahead. The model gives its opinion of a position. Search tries moves and answers, and asks for the model's opinion at the end of each line.
const MATE = 1000;
class Search {
  constructor(net, { maxLooks = Infinity } = {}) { this.net = net; this.maxLooks = maxLooks; }

  // The model's score of the position as a plain number: 0 = even, plus = good for the player to move
  opinion(pos) { this.looks++; this.x = look(this.net, encode(pos)); return this.net.score_bias[0] + dot(this.net.score_weights, 0, this.x); }

  // Best move after looking "depth" half-moves ahead. Returns every move it tried with its score, best first
  run(pos, depth) {
    this.looks = 0; this.stopped = false;
    const { moves, chances } = think(this.net, pos), nodes = moves.map((m, i) => ({ move: m, chance: chances[i], score: 0, line: [] })).sort((a, b) => b.chance - a.chance);
    let done = nodes.slice(), reached = 0;
    for (let d = 1; d <= depth; d++) {
      let top = -Infinity;
      for (const n of nodes) {
        pos.play(n.move);
        const before = -top - 1e-6, draw = pos.repeats() >= 2 || pos.half >= 100 || pos.tooFewPieces();
        n.score = draw ? 0 : -this.best(pos, d - 1, -Infinity, before, 1);
        n.line = draw ? [] : (this.line || []).slice();
        pos.back();
        if (this.stopped) break;
        if (n.score > top) top = n.score;
      }
      if (this.stopped) break;
      nodes.sort((a, b) => b.score - a.score);
      done = nodes.map(n => ({ ...n })); reached = d;
      if (Math.abs(done[0].score) > MATE - 100) break;                  // a forced checkmate: no need to look further
    }
    return { move: done[0].move, tried: done, looks: this.looks, depth: reached };
  }

  // The best score the player to move can reach. low and high: what both sides already have elsewhere (alpha and beta).
  // Once a move is too good, the other side will never allow this position, so we stop looking at it
  best(pos, depth, low, high, ply) {
    if (this.looks >= this.maxLooks) { this.stopped = true; this.line = []; return 0; }
    if (pos.half >= 100 || pos.tooFewPieces()) { this.line = []; return 0; }
    const check = pos.inCheck();
    if (depth <= 0 && !check) return this.quiet(pos, low, high, ply, 0);
    const moves = playable(pos.legalMoves());
    if (!moves.length) { this.line = []; return check ? ply - MATE : 0; }
    this.opinion(pos);
    const x = this.x, order = moves.map(m => [moveScore(this.net, x, moveId(m, pos.turn)), m]).sort((a, b) => b[0] - a[0]);
    let top = -Infinity, line = [];
    for (const [, m] of order) {
      pos.make(m); const s = -this.best(pos, depth - 1, -high, -Math.max(low, top), ply + 1); pos.unmake();
      if (this.stopped) return 0;
      if (s > top) { top = s; line = [m, ...this.line]; if (top >= high) break; }
    }
    this.line = line;
    return top;
  }

  // At the end of a line, finish the captures first. Otherwise a queen that is about to be taken back would look like a free gain
  quiet(pos, low, high, ply, extra) {
    const now = this.opinion(pos);
    let top = now, line = [];
    if (top >= high || extra >= 8) { this.line = []; return top; }
    const b = pos.board, us = pos.turn, takes = playable(pos.legalMoves(true)).map(m => [10 * Math.abs(b[to(m)]) - Math.abs(b[from(m)]) + promo(m) * 10, m]).sort((a, b) => b[0] - a[0]);
    for (const [, m] of takes) {
      pos.make(m); const s = -this.quiet(pos, -high, -Math.max(low, top), ply + 1, extra + 1); pos.unmake();
      if (s > top) { top = s; line = [m, ...this.line]; if (top >= high) break; }
    }
    this.line = line;
    return top;
  }
}
// How our AI picks a move. ahead = 0: by feel, with one look. ahead = 1, 2, 3: that many half-moves of looking ahead
function choose(net, pos, ahead = 0, maxLooks) { return ahead ? new Search(net, { maxLooks }).run(pos, ahead).move : best(think(net, pos)); }
