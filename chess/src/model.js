// The model: a chain of sums that turns a chess position into a score for every move, and one score for the position.
const INPUTS = 780;          // 12 kinds of pieces x 64 squares + 4 castling rights + 8 en passant files

// Every "from, to" pair that some piece could ever play: queen lines and knight jumps. There are 1,792
const MOVE_ID = new Int16Array(4096).fill(-1), MOVE_LIST = [];
for (let s = 0; s < 64; s++) for (let t = 0; t < 64; t++) if (LINED_UP[s * 64 + t] || KNIGHT_TO[s].includes(t)) { MOVE_ID[s * 64 + t] = MOVE_LIST.length; MOVE_LIST.push([s, t]); }
const MOVES = MOVE_LIST.length;

// The position as a list of the inputs that are 1. All others are 0, so we skip them.
// The board is always seen by the player to move: for Black we turn it around and swap the colors
function encode(pos) {
  const us = pos.turn, turned = us > 0 ? 0 : 56, on = [];
  for (let s = 0; s < 64; s++) {
    const p = pos.board[s] * us;
    if (p) on.push((p > 0 ? p - 1 : 5 - p) * 64 + (s ^ turned));
  }
  const rights = us > 0 ? pos.rights : pos.rights >> 2 | (pos.rights & 3) << 2;
  for (let i = 0; i < 4; i++) if (rights >> i & 1) on.push(768 + i);
  if (pos.ep >= 0) on.push(772 + (pos.ep & 7));
  return on;
}
// Which of the 1,792 scores belongs to this move. A pawn that reaches the end always becomes a queen here
const moveId = (m, turn) => { const turned = turn > 0 ? 0 : 56; return MOVE_ID[((m & 63) ^ turned) * 64 + ((m >> 6 & 63) ^ turned)]; };
const playable = moves => moves.filter(m => m >> 12 === 0 || m >> 12 === QUEEN);

// The size of each part. hidden is a list such as [256] or [256, 256]
function parts(hidden) {
  const list = [], add = (name, rows, cols) => list.push({ name, rows, cols });
  hidden.forEach((h, i) => { add(`weights${i + 1}`, i ? hidden[i - 1] : INPUTS, h); add(`biases${i + 1}`, 1, h); });
  const last = hidden[hidden.length - 1];
  add('move_weights', MOVES, last); add('move_biases', 1, MOVES);
  add('score_weights', 1, last); add('score_bias', 1, 1);
  return list;
}
const countNumbers = hidden => parts(hidden).reduce((n, p) => n + p.rows * p.cols, 0);

// All numbers sit in one long list, and each part is a window on it
function makeNet(hidden, seed = null, numbers = new Float32Array(countNumbers(hidden))) {
  const net = { hidden, numbers };
  let at = 0;
  for (const { name, rows, cols } of parts(hidden)) { net[name] = numbers.subarray(at, at + rows * cols); at += rows * cols; }
  if (seed !== null) {
    const r = rng(seed), bell = () => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r());
    const fill = (w, size) => { for (let i = 0; i < w.length; i++) w[i] = bell() * size; };
    fill(net.weights1, 0.1);
    for (let i = 1; i < hidden.length; i++) fill(net['weights' + (i + 1)], Math.sqrt(2 / hidden[i - 1]));
    fill(net.move_weights, 0.01); fill(net.score_weights, 0.01);
  }
  net.layers = hidden.map((h, i) => ({ h, w: net['weights' + (i + 1)], b: net['biases' + (i + 1)] }));
  net.out = hidden.map(h => new Float32Array(h));                   // what each neuron says
  net.push = hidden.map(h => new Float32Array(h));                  // used on the way back
  return net;
}

// Forward pass. After it, net.out holds what every neuron says. relu: a total below 0 becomes 0
function look(net, on) {
  const { w, b, h } = net.layers[0], first = net.out[0];
  first.set(b);
  for (let k = 0; k < on.length; k++) { const at = on[k] * h; for (let j = 0; j < h; j++) first[j] += w[at + j]; }
  for (let j = 0; j < h; j++) if (first[j] < 0) first[j] = 0;
  for (let l = 1; l < net.layers.length; l++) {
    const { w, b, h } = net.layers[l], x = net.out[l - 1], y = net.out[l], n = x.length;
    for (let j = 0; j < h; j++) y[j] = b[j];
    // weights are stored per input neuron here, so a silent neuron (0) can be skipped
    for (let i = 0; i < n; i++) { const v = x[i]; if (v === 0) continue; const at = i * h; for (let j = 0; j < h; j++) y[j] += v * w[at + j]; }
    for (let j = 0; j < h; j++) if (y[j] < 0) y[j] = 0;
  }
  return net.out[net.out.length - 1];
}
function dot(w, at, x) { let a = 0, b = 0, c = 0, d = 0; for (let j = 0; j < x.length; j += 4) { a += w[at + j] * x[j]; b += w[at + j + 1] * x[j + 1]; c += w[at + j + 2] * x[j + 2]; d += w[at + j + 3] * x[j + 3]; } return a + b + c + d; }
const moveScore = (net, x, id) => net.move_biases[id] + dot(net.move_weights, id * x.length, x);
const winScore = (net, x) => Math.tanh(net.score_bias[0] + dot(net.score_weights, 0, x));   // -1 = lost, 0 = even, +1 = won

function softmax(z) {
  let top = -Infinity; for (const v of z) if (v > top) top = v;
  let sum = 0; const p = new Float64Array(z.length);
  for (let i = 0; i < z.length; i++) sum += p[i] = Math.exp(z[i] - top);
  for (let i = 0; i < z.length; i++) p[i] /= sum;
  return p;
}
// The model's opinion of a position: a chance for each legal move, and who it thinks is winning
function think(net, pos, moves = playable(pos.legalMoves())) {
  const x = look(net, encode(pos));
  return { moves, chances: softmax(moves.map(m => moveScore(net, x, moveId(m, pos.turn)))), score: winScore(net, x) };
}
const best = ({ moves, chances }) => { let i = 0; for (let k = 1; k < moves.length; k++) if (chances[k] > chances[i]) i = k; return moves[i]; };

// Learn from one example: forward, loss, and the backward pass, which adds this example's gradients to g (a net of the same shape).
// ids: the scores of the legal moves. right: which of them is the right move, or a wished chance for each move,
// or (when right.push is set) a push for each move. pull: how hard to pull toward it (1 when copying)
// target: the score the position should get, scoreWeight: how much that part counts
function learn(net, g, on, ids, right, pull, target, scoreWeight) {
  const top = net.hidden.length - 1, x = look(net, on), h = x.length, back = net.push[top];
  back.fill(0);
  let loss = 0;
  if (pull !== 0) {
    const z = new Float64Array(ids.length);
    for (let i = 0; i < ids.length; i++) z[i] = moveScore(net, x, ids[i]);
    const p = softmax(z);
    const many = typeof right !== 'number';
    if (many) { for (let i = 0; i < ids.length; i++) if (right[i] > 0 && !right.push) loss -= right[i] * Math.log(p[i] + 1e-30); } else loss = -Math.log(p[right] + 1e-30) * pull;
    for (let i = 0; i < ids.length; i++) {
      const d = many && right.push ? -right[i] * pull : (p[i] - (many ? right[i] : i === right ? 1 : 0)) * pull, at = ids[i] * h;      // probability minus target
      const w = net.move_weights, gw = g.move_weights;
      g.move_biases[ids[i]] += d;
      for (let j = 0; j < h; j++) { back[j] += d * w[at + j]; gw[at + j] += d * x[j]; }
    }
  }
  if (scoreWeight !== 0) {
    const v = winScore(net, x), d = 2 * (v - target) * (1 - v * v) * scoreWeight;
    loss += (v - target) ** 2 * scoreWeight;
    g.score_bias[0] += d;
    for (let j = 0; j < h; j++) { back[j] += d * net.score_weights[j]; g.score_weights[j] += d * x[j]; }
  }
  for (let l = top; l > 0; l--) {
    const { w, h } = net.layers[l], gw = g.layers[l].w, gb = g.layers[l].b, x = net.out[l - 1], y = net.out[l], d = net.push[l], below = net.push[l - 1], n = x.length;
    for (let j = 0; j < h; j++) { if (y[j] <= 0) d[j] = 0; gb[j] += d[j]; }   // a silent neuron passes nothing back
    for (let i = 0; i < n; i++) { const v = x[i]; if (v === 0) { below[i] = 0; continue; } const at = i * h; let s = 0; for (let j = 0; j < h; j++) { s += d[j] * w[at + j]; gw[at + j] += d[j] * v; } below[i] = s; }
  }
  const { h: h1 } = net.layers[0], gw = g.layers[0].w, gb = g.layers[0].b, y = net.out[0], d = net.push[0];
  for (let j = 0; j < h1; j++) { if (y[j] <= 0) d[j] = 0; gb[j] += d[j]; }
  for (let k = 0; k < on.length; k++) { const at = on[k] * h1; for (let j = 0; j < h1; j++) gw[at + j] += d[j]; }
  return loss;
}

// Adam: gradient descent where every number gets its own step size.
// m remembers the usual direction of a number's gradient, and v remembers its usual size
function makeAdam(n) { return { m: new Float32Array(n), v: new Float32Array(n), t: 0 }; }
function adamStep(opt, numbers, grads, rate, size) {
  const { m, v } = opt, t = ++opt.t, fixM = 1 / (1 - 0.9 ** t), fixV = 1 / (1 - 0.999 ** t), one = 1 / size;
  for (let i = 0; i < numbers.length; i++) {
    const g = grads[i] * one;
    m[i] = 0.9 * m[i] + 0.1 * g; v[i] = 0.999 * v[i] + 0.001 * g * g;
    numbers[i] -= rate * fixM * m[i] / (Math.sqrt(v[i] * fixV) + 1e-8);
    grads[i] = 0;
  }
}
