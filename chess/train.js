// Trains the chess AI in three stages and saves the model after each one.   node train.js all
// It uses every core of your computer. Each core works on its own cards or games, and then all cores add up what they learned.
const { Worker, isMainThread, workerData } = require('worker_threads'), fs = require('fs'), path = require('path');
const { C, saveNet, loadNet, loadCards, openings } = require('./files.js');

// Every setting in one place. The lesson says why each number is what it is
const SETTINGS = {
  hidden: [512], seed: 1,
  read:     { epochs: 4, batch: 512, rate: 0.001, endRate: 0.00005, scoreWeight: 1 },
  copy:     { epochs: 2, batch: 512, rate: 0.0001, endRate: 0.000005, scoreWeight: 1 },
  practice: { steps: 4000, games: 16, tries: 8, rate: 0.0002, endRate: 0.00002, cardsPerStep: 1024, cardWeight: 0.03, longest: 200, newOpponentEvery: 200 },
};
const shared = n => new SharedArrayBuffer(n);

// ---------- one core ----------
if (!isMainThread && workerData?.job === 'train') {
  const { job, id, cores, hidden, buffers, starts, seed, longest, byResult, sharp, resultShare, tries } = workerData;
  const net = C.makeNet(hidden, null, new Float32Array(buffers.numbers)), old = C.makeNet(hidden, null, new Float32Array(buffers.old));
  const grads = buffers.grads.map(b => new Float32Array(b)), mine = C.makeNet(hidden, null, grads[id]);
  const m = new Float32Array(buffers.m), v = new Float32Array(buffers.v), cards = new Uint8Array(buffers.cards), order = new Uint32Array(buffers.order);
  const say = new Int32Array(buffers.say), set = new Float64Array(buffers.set), out = new Float64Array(buffers.out, id * 64, 8);
  const judge = C.makeNet(hidden, null, new Float32Array(buffers.judge)), pos = new C.Position(), dice = C.rng(seed * 1000 + id), N = net.numbers.length;
  const learnCard = (n, pull, scoreWeight) => {
    const card = C.readCard(cards, n, pos), moves = C.playable(pos.legalMoves()), right = moves.indexOf(card.move);
    return C.learn(net, mine, C.encode(pos), moves.map(x => C.moveId(x, pos.turn)), Math.max(right, 0), right < 0 ? 0 : pull, C.chanceOf(card.score), scoreWeight);
  };
  const jobs = {
    // Learn from some cards of this step. A core that is done early takes more
    cards() { let loss = 0, i; const [a, b] = [say[2], say[3]]; while ((i = a + Atomics.add(say, 4, 16)) < b) for (let k = i; k < Math.min(b, i + 16); k++) loss += learnCard(order[k], set[2], set[3]); out[0] = loss; },
    // Play practice games and learn from the results
    games() {
      out.fill(0);
      while (Atomics.add(say, 4, 1) < say[3]) {
        const start = starts[dice() * starts.length | 0];
        if (byResult) {
          const g = C.practiceByResult(net, old, dice, start, longest);
          for (const s of g.seen) { const result = g.winner * s.turn; C.learn(net, mine, s.on, s.ids, s.pick, result - s.score, result, set[3]); }
          out[1] += g.seen.length; out[2] += g.winner === 0 ? 0.5 : g.winner === g.side ? 1 : 0; out[3] += g.winner === 0; out[4] += g.moves; continue;
        }
        if (tries) {
          const g = C.practiceInGroups(net, judge, dice, start, { longest, tries });
          for (const s of g.seen) C.learn(net, mine, s.on, s.ids, s.push, 1, 0, 0);
          out[1] += g.seen.length; out[2] += g.reward; out[3] += g.winner === 0; out[4] += g.moves; continue;
        }
        const g = C.practiceGame(net, dice, start, { longest, sharp });
        for (const s of g.seen) out[0] += C.learn(net, mine, s.on, s.ids, s.wish, 1, (1 - resultShare) * s.score + resultShare * g.winner * s.turn, set[3]);
        out[1] += g.seen.length; out[3] += g.winner === 0; out[4] += g.moves;
      }
    },
    // While practicing, also look at some cards again, so that old lessons are not forgotten
    again() { while (Atomics.add(say, 4, 16) < say[3]) for (let k = 0; k < 16; k++) learnCard(dice() * (cards.length / C.CARD) | 0, set[2], set[2]); },
    // Add up what all cores learned, and take one step. Each core does its own part of the list of numbers
    step() {
      const t = say[5], rate = set[0], one = 1 / set[1], fixM = 1 / (1 - 0.9 ** t), fixV = 1 / (1 - 0.999 ** t), x = net.numbers, plain = say[7], fixed = say[8];
      for (let i = Math.floor(N * id / cores), end = Math.floor(N * (id + 1) / cores); i < end; i++) {
        let g = 0; for (let k = 0; k < cores; k++) { g += grads[k][i]; grads[k][i] = 0; }
        if (i < fixed) continue;                                    // only for a test: leave the first numbers as they are
        g *= one;
        if (plain) { x[i] -= rate * g; continue; }
        m[i] = 0.9 * m[i] + 0.1 * g; v[i] = 0.999 * v[i] + 0.001 * g * g;
        x[i] -= rate * fixM * m[i] / (Math.sqrt(v[i] * fixV) + 1e-8);
      }
    },
  };
  const names = Object.keys(jobs);
  for (let seen = 0; ;) {
    Atomics.wait(say, 0, seen); seen = Atomics.load(say, 0);
    if (say[1] < 0) break;
    jobs[names[say[1]]]();
    if (Atomics.add(say, 6, 1) === cores - 1) Atomics.notify(say, 6);
  }
}

// ---------- the boss ----------
class Team {
  constructor({ net, cards, cores = SETTINGS.cores || require('os').availableParallelism(), starts = [], seed = 1, longest = 200, plain = false, freeze = 0, byResult = false, sharp = 10, resultShare = 0, tries = 0 }) {
    const N = net.numbers.length, n = cards.length / C.CARD;
    const b = this.buffers = { numbers: shared(N * 4), old: shared(N * 4), judge: shared(N * 4), grads: Array.from({ length: cores }, () => shared(N * 4)), m: shared(N * 4), v: shared(N * 4), cards: cards.buffer, order: shared(n * 4), say: shared(64), set: shared(64), out: shared(cores * 64) };
    this.net = C.makeNet(net.hidden, null, new Float32Array(b.numbers)); this.net.numbers.set(net.numbers);
    this.old = new Float32Array(b.old); this.old.set(net.numbers); new Float32Array(b.judge).set(net.numbers);
    this.order = new Uint32Array(b.order).map((_, i) => i); new Uint32Array(b.order).set(this.order); this.order = new Uint32Array(b.order);
    this.say = new Int32Array(b.say); this.set = new Float64Array(b.set); this.out = new Float64Array(b.out); this.cores = cores; this.cards = n; this.steps = 0; this.say[7] = +plain; this.say[8] = freeze;
    this.workers = Array.from({ length: cores }, (_, id) => new Worker(__filename, { workerData: { job: 'train', id, cores, hidden: net.hidden, buffers: b, starts, seed, longest, byResult, sharp, resultShare, tries } }));
  }
  async do(job) {
    const { say, cores } = this;
    say[1] = ['cards', 'games', 'again', 'step'].indexOf(job); say[4] = 0; Atomics.store(say, 6, 0); Atomics.add(say, 0, 1); Atomics.notify(say, 0);
    for (let d; (d = Atomics.load(say, 6)) < cores;) { const w = Atomics.waitAsync(say, 6, d, 1000); if (w.async) await w.value; }
  }
  total(k) { let s = 0; for (let i = 0; i < this.cores; i++) s += this.out[i * 8 + k]; return s; }
  async step(rate, size) { this.set[0] = rate; this.set[1] = size; this.say[5] = ++this.steps; await this.do('step'); }
  async done() { this.say[1] = -1; Atomics.add(this.say, 0, 1); Atomics.notify(this.say, 0); await Promise.all(this.workers.map(w => new Promise(r => w.on('exit', r)))); return C.makeNet(this.net.hidden, null, this.net.numbers.slice()); }
}

// Stages 1 and 2: copy the teacher. Go through all cards "epochs" times, in a new order each time
async function learnCards(net, cards, { epochs, batch, rate, endRate, scoreWeight = 1, moveWeight = 1, seed = 1, plain = false, freeze = 0, cores, use = cards.length / C.CARD, onNote = () => {}, notes = 40 }) {
  const team = new Team({ net, cards, plain, freeze, cores }), dice = C.rng(seed + 500), perEpoch = Math.floor(use / batch), steps = Math.round(perEpoch * epochs), o = team.order, began = Date.now();
  let loss = 0, k = 0;
  team.set[2] = moveWeight; team.set[3] = scoreWeight;
  for (let i = 0; i < steps; i++) {
    const at = i % perEpoch;
    if (!at) for (let a = use - 1; a > 0; a--) { const b = Math.floor(dice() * (a + 1)), t = o[a]; o[a] = o[b]; o[b] = t; }
    team.say[2] = at * batch; team.say[3] = at * batch + batch;
    await team.do('cards'); loss += team.total(0) / batch; k++;
    await team.step(endRate + (rate - endRate) * (1 + Math.cos(Math.PI * i / steps)) / 2, batch);     // big steps first, small ones at the end
    if ((i + 1) % Math.ceil(steps / notes) === 0 || i === steps - 1) { await onNote({ step: i + 1, steps, seen: (i + 1) * batch, loss: +(loss / k).toFixed(4), seconds: Math.round((Date.now() - began) / 1000) }, team.net); loss = k = 0; }
  }
  return team.done();
}

// Stage 3: practice games against itself
async function practice(net, cards, starts, { steps, games, rate, endRate = rate, scoreWeight = 0, cardsPerStep, cardWeight, longest, newOpponentEvery, byResult = false, sharp = 10, resultShare = 0, tries = 0, seed = 1, cores, onNote = () => {} }) {
  const team = new Team({ net, cards, starts, seed, longest, byResult, sharp, resultShare, tries, cores }), older = [net.numbers.slice()], dice = C.rng(seed), sum = [0, 0, 0, 0, 0], began = Date.now();
  let lossSum = 0;
  for (let i = 0; i < steps; i++) {
    team.set[3] = scoreWeight; team.say[3] = games; await team.do('games');
    const moves = team.total(1); for (let k = 1; k < 5; k++) sum[k] += team.total(k); sum[0] += games; lossSum += team.total(0);
    if (cardWeight) { team.say[3] = cardsPerStep; team.set[2] = cardWeight * moves / cardsPerStep; await team.do('again'); }
    await team.step(rate + (endRate - rate) * i / steps, moves);
    if ((i + 1) % newOpponentEvery === 0) {
      older.push(team.net.numbers.slice()); team.old.set(older[Math.floor(dice() * older.length)]);
      await onNote({ step: i + 1, steps, games: (i + 1) * games, ...(byResult || tries ? { points: +(100 * sum[2] / sum[0]).toFixed(1) } : { loss: +(lossSum / sum[1]).toFixed(3) }), draws: +(100 * sum[3] / sum[0]).toFixed(1), length: Math.round(sum[4] / sum[0]), seconds: Math.round((Date.now() - began) / 1000) }, team.net); sum.fill(0); lossSum = 0;
    }
  }
  return team.done();
}

module.exports = { SETTINGS, learnCards, practice };

if (require.main === module && isMainThread) (async () => {
  const want = process.argv[2] || 'all', S = SETTINGS, note = x => console.log(JSON.stringify(x));
  if (!['all', 'read', 'copy', 'practice'].includes(want)) { console.log('Use: node train.js all, read, copy or practice'); process.exit(1); }
  const has = s => want === 'all' || want === s, log = {};
  const keep = async (stage, net, notes, t) => { saveNet(stage, net); log[stage] = notes; console.log(`Saved stage ${stage} after ${Math.round((Date.now() - t) / 1000)} seconds`); fs.mkdirSync(path.join(__dirname, 'logs'), { recursive: true }); fs.writeFileSync(path.join(__dirname, `logs/stage-${stage}.json`), JSON.stringify(notes)); };
  const run = async (stage, text, go) => { console.log(text); const notes = [], t = Date.now(); await keep(stage, await go({ onNote: x => { notes.push(x); note(x); } }), notes, t); };
  if (has('read')) { saveNet(0, C.makeNet(S.hidden, S.seed)); await run(1, 'Stage 1: read the quick cards', o => learnCards(C.makeNet(S.hidden, S.seed), loadCards('quick'), { ...S.read, ...o })); }
  if (has('copy')) await run(2, 'Stage 2: copy the careful cards', o => learnCards(loadNet(1), loadCards('careful'), { ...S.copy, ...o }));
  if (has('practice')) await run(3, 'Stage 3: practice games', o => practice(loadNet(2), loadCards('careful'), openings(), { ...S.practice, ...o }));
})();
