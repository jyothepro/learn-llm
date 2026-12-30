// Shared by the lesson and the lab: the helper beside the page, the models, and the box to play against the AI
const $ = id => document.getElementById(id), n0 = v => Math.round(v).toLocaleString('en-US'), pct = (v, d = 1) => (100 * v).toFixed(d) + '%';
const unzip64 = t => { const s = atob(t), b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i); return b; };
const FILES = window.CHESS_FILES = window.CHESS_FILES || {};
// Fetch one of the big files that lie beside the page, once
const fetching = {};
const getFile = name => fetching[name] ??= FILES[name] ? Promise.resolve(FILES[name]) : new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'nets/' + name + '.js'; s.onload = () => FILES[name] ? ok(FILES[name]) : no(new Error(name)); s.onerror = () => { delete fetching[name]; no(new Error('Could not load the file nets/' + name + '.js')); }; document.head.append(s); });
const stageBytes = async stage => unzip64(await getFile('stage-' + stage));

class Helper {
  constructor() { this.waiting = new Map(); this.id = 0; this.sent = {}; this.open(); }
  open() {
    try {
      const url = URL.createObjectURL(new Blob([$('engine').textContent + '\nonmessage=async e=>{const{id,job,data}=e.data;try{const r=await jobs[job](data,p=>postMessage({id,p}));postMessage({id,r:r??null})}catch(x){postMessage({id,x:x.message})}}'], { type: 'text/javascript' }));
      this.w = new Worker(url); this.w.onmessage = e => this.hear(e.data); this.w.onerror = () => this.inside();
    } catch { this.w = null; }
  }
  inside() { this.w = null; for (const [id, x] of this.waiting) if (!x.moved) { x.moved = true; this.here(id, x); } }        // no helper allowed: do the work in the page
  async here(id, { job, data }) { await new Promise(r => setTimeout(r, 20)); try { this.hear({ id, r: await jobs[job](data, p => this.hear({ id, p })) ?? null }); } catch (e) { this.hear({ id, x: e.message }); } }
  hear({ id, p, r, x }) { const w = this.waiting.get(id); if (!w) return; if (p !== undefined) return w.onStep?.(p); this.waiting.delete(id); x === undefined ? w.ok(r) : w.no(new Error(x)); }
  ask(job, data, onStep) { return new Promise((ok, no) => { const id = ++this.id, x = { job, data, ok, no, onStep }; this.waiting.set(id, x); this.w ? this.w.postMessage({ id, job, data }) : (x.moved = true, this.here(id, x)); }); }
  stop() { if (!this.w) return false; this.w.terminate(); this.waiting.clear(); this.sent = {}; this.open(); return true; }
  // Make sure that the helper has this model: a stage (0 to 3), or 'yours' for one that was trained on this page
  async net(stage) { const name = stage === 'yours' ? 'yours' : 'stage-' + stage; if (this.sent[name] !== undefined && (stage !== 'yours' || this.sent.yours === MINE.numbers)) return name;
    if (stage === 'yours') { if (!MINE) throw new Error('Train your own model first.'); await this.ask('net', { name, hidden: MINE.hidden, numbers: MINE.numbers.slice() }); this.sent.yours = MINE.numbers; }
    else { await this.ask('net', { name, hidden: HIDDEN, bytes: await stageBytes(stage) }); this.sent[name] = 1; }
    return name; }
}
let MINE = null;                                                   // the model that a reader trains on the page
const HIDDEN = [512];
const STAGE_NAMES = ['Before training', 'After stage 1, pretraining', 'After stage 2, fine-tuning', 'After stage 3, self-play'];
const AHEAD = [[0, 'by feel, no looking ahead'], [1, 'look 1 move ahead'], [2, 'look 2 ahead'], [3, 'look 3 ahead']];
const options = (list, now) => list.map(([v, t]) => `<option value="${v}"${v == now ? ' selected' : ''}>${t}</option>`).join('');
const WIN = v => v > 0.96 ? 'winning' : v > 0.35 ? 'much better' : v > 0.12 ? 'better' : v > -0.12 ? 'about even' : v > -0.35 ? 'worse' : v > -0.96 ? 'much worse' : 'losing';

const GAMES = [];
// Play against the AI. el gets a board, buttons and what the AI thinks
function playBox(el, { stage = 3, ahead = 2, key, first = START, compact = false } = {}) {
  el.innerHTML = `<div class="status" role="status" aria-live="polite"></div><div class="board"></div><div class="bar" role="img"><i></i></div><p class="small say" style="margin-top:8px"></p>
  <div class="row">${compact ? '' : `<label>Opponent<select id="${key}-stage">${options([...STAGE_NAMES.map((n, i) => [i, n]).reverse(), ['yours', 'The one you trained below']], stage)}</select></label>`}<label>It plays<select id="${key}-ahead">${options(AHEAD, ahead)}</select></label></div>
  <div class="row"><button type="button" class="solid new">New game</button><button type="button" class="flip">Play the other color</button><button type="button" class="undo">Take back</button></div><p class="moves" aria-label="Moves so far"></p>`;
  const q = s => el.querySelector(s), stageBox = $(`${key}-stage`), aheadBox = $(`${key}-ahead`);
  const g = { key, side: 1, moves: [], stage, ahead, busy: 0, helper: new Helper(), last: null };
  const board = new Board(q('.board'), { onMove: m => { g.moves.push(m); draw(); answer(); }, can: () => !g.busy && at().turn === g.side });
  const at = () => { const p = new Position(first); for (const m of g.moves) p.play(m); return p; };
  const tell = t => q('.status').textContent = t;
  function draw() {
    const pos = at(), end = pos.result();
    board.side = g.side; board.set(pos, g.moves[g.moves.length - 1] ?? null);
    const p = new Position(first), text = []; for (const m of g.moves) { if (p.turn > 0) text.push(p.full + '.'); text.push(p.san(m)); p.play(m); }
    q('.moves').textContent = text.join(' '); q('.moves').scrollTop = 9999;
    q('.undo').disabled = !g.moves.length;
    if (end) tell(end.winner ? `${end.winner === g.side ? 'Checkmate. You win!' : 'Checkmate. The AI wins.'}` : `A draw: ${end.why}.`);
    else if (pos.turn === g.side) tell(`Your move. You are ${g.side > 0 ? 'White' : 'Black'}.${pos.inCheck() ? ' You are in check.' : ''}${g.moves.length ? '' : ' Tap a piece, then tap where it goes.'}`);
    save(); return end;
  }
  async function answer() {
    if (draw()) return;
    const turn = ++g.busy, pos = at(); tell('The AI is thinking.');
    try {
      const name = await g.helper.net(g.stage), r = await g.helper.ask('move', { name, first, moves: g.moves, ahead: +g.ahead });
      if (turn !== g.busy) return;
      const say = m => pos.san(m), whites = r.score * pos.turn;
      q('.bar i').style.width = 50 + 50 * whites + '%'; q('.bar').setAttribute('aria-label', `The AI thinks White is ${WIN(whites)}`);
      q('.say').innerHTML = `The AI thinks it is <b>${WIN(r.score)}</b>. By feel it liked ${r.list.slice(0, 3).map(x => `${say(x.move)} (${pct(x.chance, 0)})`).join(', ')}.` + (r.depth ? ` It then checked ${n0(r.looks)} positions and chose <b>${say(r.move)}</b>.` : ` It played its first choice.`);
      g.busy = 0; g.moves.push(r.move); draw();
    } catch (e) { if (turn === g.busy) { g.busy = 0; tell(e.message + (g.stage === 'yours' ? '' : ' Check your connection and start a new game.')); } }
  }
  const restart = () => { g.busy = 0; g.moves = []; q('.say').textContent = 'The bar shows who the AI thinks is winning: white for White, dark for Black.'; q('.bar i').style.width = '50%'; draw(); if (at().turn !== g.side) answer(); };
  q('.new').onclick = restart; q('.flip').onclick = () => { g.side = -g.side; restart(); };
  q('.undo').onclick = () => { g.busy = 0; g.moves.pop(); if (at().turn !== g.side) g.moves.pop(); draw(); if (at().turn !== g.side) answer(); };
  if (stageBox) stageBox.onchange = () => { g.stage = stageBox.value; restart(); };
  aheadBox.onchange = () => { g.ahead = +aheadBox.value; save(); };
  const save = () => { try { sessionStorage.setItem('chess-' + key, JSON.stringify({ side: g.side, moves: g.moves, stage: g.stage, ahead: g.ahead })); } catch {} };
  g.pick = s => { g.stage = s; if (stageBox) stageBox.value = s; restart(); };
  try { const old = JSON.parse(sessionStorage.getItem('chess-' + key) || 'null'); if (old && old.stage !== 'yours') { Object.assign(g, old); const p = new Position(first); for (const m of g.moves) { if (!p.legalMoves().includes(m)) throw 0; p.play(m); } if (stageBox) stageBox.value = g.stage; aheadBox.value = g.ahead; } } catch { g.moves = []; g.side = 1; }
  q('.say').textContent = 'The bar shows who the AI thinks is winning: white for White, dark for Black.';
  draw(); if (at().turn !== g.side && !at().result()) answer();
  GAMES.push(g); return g;
}

// Two players play a match, and you see who wins
function matchBox(el, { players, starts, key, more = '' , games = [10, 50, 100], pick = [0, 1], online = null }) {
  el.innerHTML = `<div class="row"><label>Player 1<select id="${key}-a"></select></label><label>Player 2<select id="${key}-b"></select></label><label>Games<select id="${key}-n">${options(games.map(n => [n, n]), games[0])}</select></label><button type="button" class="solid go">Start</button><button type="button" class="halt" hidden>Stop</button></div>${more}
  <p class="small tip" style="margin-top:12px"></p><div class="meter"><i></i></div><div class="wdl out" hidden></div><div class="show" style="margin-top:14px"></div>`;
  const q = s => el.querySelector(s), A = $(key + '-a'), B = $(key + '-b'); let helper = new Helper(), halted = false;
  const fill = () => { const keep = [A.value, B.value]; for (const s of [A, B]) s.innerHTML = options(players().map(p => [p[0], p[1]])); const list = players().map(p => p[0]); A.value = list.includes(keep[0]) ? keep[0] : list[pick[0]]; B.value = list.includes(keep[1]) ? keep[1] : list[pick[1]]; };
  fill();
  const name = id => players().find(p => p[0] === id)?.[1] ?? id;
  function draw(t, n, a, b) {
    const done = t.a + t.draw + t.b; q('.meter i').style.width = 100 * done / n + '%'; q('.out').hidden = false;
    q('.out').innerHTML = `<div><p>${done} of ${n} games</p><span>${[['w', t.a], ['t', t.draw], ['o', t.b]].map(([c, v]) => `<i class="${c}" style="width:${done ? 100 * v / done : 0}%"></i>`).join('')}</span><div class="n"><b>${name(a)}: ${t.a}</b><span style="display:inline;height:auto;margin:0">Draws: ${t.draw}</span><b>${name(b)}: ${t.b}</b></div></div>`;
    if (t.fen) q('.show').innerHTML = `<div style="max-width:300px">${boardPicture(new Position(t.fen), { label: 'The end of the last game', marks: t.last === undefined ? {} : { [from(t.last)]: 'last', [to(t.last)]: 'last' } })}</div><p class="small" style="margin-top:6px">The last game ended after ${t.moves.length} moves: ${t.why}.</p>`;
  }
  q('.go').onclick = async () => {
    const [a, b, n] = [A.value, B.value, +$(key + '-n').value], tip = q('.tip'); halted = false;
    q('.go').disabled = true; q('.halt').hidden = false; tip.textContent = 'Getting the players ready.'; let last = { a: 0, draw: 0, b: 0 };
    try {
      for (const p of [a, b]) if (/^(stage-\d|yours):/.test(p)) await helper.net(p.startsWith('yours') ? 'yours' : +p[6]);
      tip.textContent = 'Playing. Two games start from each opening, one for each side.';
      if (online && (online.is(a) || online.is(b))) await online.match({ a, b, n, helper, halted: () => halted, onGame: t => { last = t; draw(t, n, a, b); }, tell: t => tip.textContent = t });
      else await helper.ask('match', { a, b, games: n, starts, seed: Math.random() * 1e9 | 0 }, t => { last = t; draw(t, n, a, b); });
      const s = (last.a + last.draw / 2) / n; if (!halted) tip.textContent = `Player 1 scored ${pct(s, 0)} of the points. A win is 1 point and a draw is half.${n < 50 ? ' With so few games, luck still matters a lot.' : ''}`;
    } catch (e) { tip.textContent = e.message; }
    q('.go').disabled = false; q('.halt').hidden = true;
  };
  q('.halt').onclick = () => { halted = true; if (!online?.busy?.()) { if (!helper.stop()) helper = new Helper(); q('.go').disabled = false; q('.halt').hidden = true; } q('.tip').textContent = 'Stopped.'; };
  return fill;
}

// Look through the cards: the front is a position, the back is the teacher's move and score
function cardBox(el, { sets, key }) {
  el.innerHTML = `<div class="row"><label>Cards<select id="${key}-set">${options(sets.map((s, i) => [i, s.name]))}</select></label><button type="button" class="prev">Back</button><button type="button" class="solid next">Next card</button><button type="button" class="any">Any card</button></div><div class="two" style="margin-top:18px"><div class="pic"></div><div class="text"></div></div>`;
  const q = s => el.querySelector(s), set = $(key + '-set'), helper = new Helper(); let i = 0, turn = 0;
  async function draw() {
    const s = sets[+set.value], mine = ++turn, cards = await s.cards(); if (mine !== turn) return;
    const n = cards.length / CARD, pos = new Position(); i = (i % n + n) % n;
    const c = readCard(cards, i, pos), v = chanceOf(c.score), fen = pos.fen();
    q('.pic').innerHTML = boardPicture(pos, { side: pos.turn, marks: { [from(c.move)]: 'yes', [to(c.move)]: 'yes' }, label: `Card ${i + 1}` });
    const side = pos.turn > 0 ? 'White' : 'Black', other = pos.turn > 0 ? 'Black' : 'White';
    q('.text').innerHTML = `<div class="sum"><div><span>Card</span><span>${n0(i + 1)} of ${n0(n)} shown here</span></div><div><span>To move</span><span>${side}</span></div><div><span>The teacher’s move</span><span>${pos.san(c.move)}</span></div><div><span>The teacher’s score</span><span>${Math.abs(c.score) > 29000 ? `checkmate in ${30000 - Math.abs(c.score)}` : (c.score > 0 ? '+' : c.score < 0 ? '−' : '') + (Math.abs(c.score) / 100).toFixed(2) + ' pawns'}</span></div><div><span>As a number from −1 to +1</span><span>${v.toFixed(2).replace('-', '−')}</span></div><div><span>This game was won by</span><span>${c.result ? c.result > 0 ? side : other : 'nobody (draw)'}</span></div></div><p class="small guess" style="margin-top:12px">Asking our AI.</p>`;
    try { const name = await helper.net(3), r = await helper.ask('move', { name, first: fen, moves: [], ahead: 0 }); if (mine !== turn) return; const k = r.list.findIndex(x => x.move === c.move);
      q('.guess').innerHTML = r.move === c.move ? `Our finished AI picks <b>the same move</b> by feel, with a chance of ${pct(r.list[0].chance, 0)}.` : `Our finished AI picks <b>${pos.san(r.move)}</b> by feel. The teacher’s move is number ${k + 1} on its list, with a chance of ${pct(r.list[k]?.chance ?? 0, 0)}.`; } catch { q('.guess').textContent = ''; }
  }
  set.onchange = () => { i = 0; draw(); }; q('.next').onclick = () => { i++; draw(); }; q('.prev').onclick = () => { i--; draw(); }; q('.any').onclick = () => { i = Math.random() * 1e6 | 0; draw(); };
  return draw;
}

// Train a small model on this page, and draw how it gets better
function liveTraining({ sample, onPlay, onDone }) {
  let points = [], running = false; const trainer = new Helper();
  const draw = () => { const el = $('livepic'), W = el.clientWidth || 340, H = 230, last = points[points.length - 1]; el.setAttribute('viewBox', `0 0 ${W} ${H}`); const steps = last?.steps || 1, top = 30, X = s => 44 + (W - 60) * s / steps, Y = v => H - 34 - (H - 56) * Math.min(v, top) / top;
    el.innerHTML = [0, 10, 20, 30].map(v => `<path d="M44 ${Y(v)}H${W - 16}" stroke="currentColor" opacity=".18"/><text x="38" y="${Y(v) + 5}" text-anchor="end">${v}%</text>`).join('') + (points.length > 1 ? `<path d="${points.map((p, i) => (i ? 'L' : 'M') + X(p.step) + ' ' + Y(100 * p.exam.match)).join('')}" fill="none" stroke="var(--c1)" stroke-width="4" stroke-linejoin="round"/>` : '') + (last ? `<circle cx="${X(last.step)}" cy="${Y(100 * last.exam.match)}" r="7" fill="#ffc52e" stroke="#35101a" stroke-width="3"/>` : '') + `<text x="44" y="${H - 8}">0</text><text x="${W - 16}" y="${H - 8}" text-anchor="end">${n0((last?.steps || 0) * 128)} cards</text>`; };
  $('livego').onclick = async () => { if (running) { running = false; trainer.stop(); $('livego').textContent = 'Start again'; $('livesay').textContent = 'Stopped.'; return; }
    running = true; points = []; $('livego').textContent = 'Stop'; $('livesay').textContent = 'Loading the cards.'; const began = Date.now();
    try { const packed = await sample('live'), exam = (await sample('exam')).slice(0, 1000 * CARD), hidden = [+$('livesize').value];
      const r = await trainer.ask('train', { packed, exam, hidden, epochs: +$('livetimes').value, name: 'yours', seed: Math.random() * 1e6 | 0 }, p => { points.push(p); draw(); $('livesay').textContent = `${n0(p.seen)} cards seen. It picks the teacher’s move on ${pct(p.exam.match)} of 1,000 exam cards.${p.loss ? ` Loss ${p.loss.toFixed(2)}.` : ''}`; });
      MINE = { hidden, numbers: r.numbers }; running = false; $('livego').textContent = 'Train another one'; $('liveplay').hidden = false; onDone?.(); const last = points[points.length - 1];
      $('livesay').textContent = `Done in ${Math.round((Date.now() - began) / 1000)} seconds. Your model has ${n0(countNumbers(hidden))} numbers and picks the teacher’s move on ${pct(last.exam.match)} of the exam cards. Before training it was ${pct(points[0].exam.match)}.`;
    } catch (e) { running = false; $('livego').textContent = 'Try again'; $('livesay').textContent = e.message; } };
  $('liveplay').onclick = onPlay;
  new ResizeObserver(draw).observe($('livepic')); draw();
}
