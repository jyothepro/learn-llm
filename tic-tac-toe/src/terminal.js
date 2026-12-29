
// ---------------------------------------------------------------- the commands
const pad = (t, n) => String(t).padEnd(n), pc = (a, b) => (100 * a / b).toFixed(1).padStart(5) + '%';

// Train one AI from a random start: stage 1, stage 2, stage 3
function train(seed) {
  const net = makeNet(SET.H, seed), dice = rng(seed * 99 + 7), data = labeledSet(rng(seed + 1000));
  for (const stage of [pretrainer(net, dice), finetuner(net, dice, data.train), selfPlayer(net, dice, data.train)])
    for (let i = 0; i < stage.total; i++) stage.step();
  return net;
}

function count(seed) {
  console.log(`\nTraining the AI from random start ${seed}. This takes a few seconds.`);
  const net = train(seed), g = everyGame(net);
  console.log(`\nEvery possible game against it: ${g.games}`);
  console.log(`  You win   ${pad(g.lost, 5)}${pc(g.lost, g.games)}`);
  console.log(`  Draw      ${pad(g.drawn, 5)}${pc(g.drawn, g.games)}`);
  console.log(`  AI wins   ${pad(g.won, 5)}${pc(g.won, g.games)}`);
  if (g.line) console.log(`\nOne game you win. ${g.line.first === 'ai' ? 'The AI starts' : 'You start'}, squares are numbered 1 to 9: ${g.line.path.map(m => m + 1).join(', ')}`);
  console.log(`\nTry another random start:  node ${FILE} count ${seed + 1}`);
}

// The question that GPT gets. It sees the whole board each time, so it needs no memory of earlier moves
function question(b) {                                   // b: 1 = GPT's own pieces, -1 = our AI's pieces
  const c = b.map((v, i) => v === 1 ? 'X' : v === -1 ? 'O' : i + 1);
  return `We are playing tic-tac-toe. You are X and I am O. Three in a row wins. It is your turn.\n\n${c[0]} | ${c[1]} | ${c[2]}\n${c[3]} | ${c[4]} | ${c[5]}\n${c[6]} | ${c[7]} | ${c[8]}\n\nA number means that the square is empty. Pick the best square. Answer with its number only.`;
}
let tokens = 0;
async function askGPT(model, b) {
  const base = process.env.OPENAI_BASE_URL || 'https://api.openai.com/v1';
  let r;
  for (let go = 0; ; go++) {                             // wait and try again when OpenAI is busy
    r = await fetch(base + '/responses', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + process.env.OPENAI_API_KEY }, body: JSON.stringify({ model, input: question(b) }) });
    if ((r.status === 429 || r.status >= 500) && go < 4) { await new Promise(w => setTimeout(w, 2000 * 2 ** go)); continue; }
    break;
  }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`OpenAI answered with error ${r.status}: ${j.error?.message || 'no reason given'}`);
  tokens += j.usage?.total_tokens || 0;
  const text = (j.output || []).filter(o => o.type === 'message').flatMap(o => o.content || []).map(c => c.text || '').join(' ').trim();
  return /^\D*([1-9])\D*$/.test(text) ? +text.match(/[1-9]/)[0] - 1 : -1;   // -1 = no clear answer
}
// A stand-in for GPT that never slips. It picks at random among the moves that keep its result
const worth = new Map();
function value(b) { const k = b.join(); if (!worth.has(k)) { const e = empty(b); worth.set(k, won(b, -1) ? -1 : e.length ? Math.max(...e.map(m => { const c = b.slice(); c[m] = 1; return -value(flip(c)); })) : 0); } return worth.get(k); }
function perfect(b) { const v = value(b), ok = empty(b).filter(m => { const c = b.slice(); c[m] = 1; return -value(flip(c)) === v; }); return ok[Math.random() * ok.length | 0]; }

async function match(model, games) {
  const pretend = model === 'perfect';
  if (!pretend && !process.env.OPENAI_API_KEY) { console.log(`\nNo OpenAI key found. Set it first:\n  export OPENAI_API_KEY="your key"\nOr try the match with no key and no cost:\n  node ${FILE} gpt perfect ${games}`); process.exitCode = 1; return; }
  const name = pretend ? 'The perfect player' : model;
  console.log(`\nTraining our AI first. Then ${games} games against ${name}, taking turns to start.`);
  const net = train(1), score = { ai: 0, draw: 0, gpt: 0 };
  let next = 1, failed = null;
  const worker = async () => { while (next <= games && !failed) { const g = next++; try { await one(g); } catch (e) { failed = e; } } };
  const one = async g => {
    let b = Array(9).fill(0), turn = g % 2 ? 'ai' : 'gpt', end = null, note = ''; const path = [];
    while (!end) {                                       // b is always seen from the side of the player to move
      let m;
      if (turn === 'ai') m = choose(net, b);
      else if (pretend) m = perfect(b);
      else { m = await askGPT(model, b); if (m < 0 || b[m]) m = await askGPT(model, b); }   // one more try after a bad answer
      if (m < 0 || b[m]) { end = 'ai'; note = ' (no legal move after 2 tries)'; break; }
      const c = b.slice(); c[m] = 1; path.push(m + 1);
      if (won(c, 1)) end = turn; else if (!empty(c).length) end = 'draw'; else { b = flip(c); turn = turn === 'ai' ? 'gpt' : 'ai'; }
    }
    score[end]++;
    console.log(`Game ${pad(g, 4)}${g % 2 ? 'our AI starts ' : 'the other starts'}  `.padEnd(30) + `${pad(path.join(' '), 19)}${end === 'draw' ? 'draw' : (end === 'ai' ? 'our AI wins' : name + ' wins') + note}`);
  };
  await Promise.all(Array.from({ length: pretend ? 1 : 5 }, worker));   // 5 GPT games at a time, to save waiting
  console.log(`\nOur AI ${score.ai}, draws ${score.draw}, ${name} ${score.gpt}` + (tokens ? `\nTokens used: ${tokens}` : ''));
  if (failed) throw failed;
}

// Write every board to a spreadsheet file: what it is used for, the 9 squares, and the right moves
function writeData(seed) {
  const WHERE = ['top left', 'top middle', 'top right', 'middle left', 'center', 'middle right', 'bottom left', 'bottom middle', 'bottom right'];
  const d = labeledSet(rng(seed + 1000)), rows = [['used for', 'card', ...WHERE, 'whose turn', 'right moves', 'with best play']];
  for (const [set, name] of [['train', 'training'], ['test', 'test']]) d[set].forEach((x, i) => rows.push([name, i + 1, ...x.b.map(v => v === 1 ? 'X' : v === -1 ? 'O' : ''), 'X', x.best.map(m => WHERE[m]).join(' or '), ['X loses', 'draw', 'X wins'][value(x.b) + 1]]));
  const file = 'tictactoe_boards.csv'; require('fs').writeFileSync(file, '\ufeff' + rows.map(r => r.join(',')).join('\r\n') + '\r\n');
  console.log(`Wrote ${file}: ${d.train.length} training boards and ${d.test.length} test boards, for random start ${seed}.`);
}

const [cmd = 'count', a, n] = process.argv.slice(2);
const whole = (v, d) => { const x = v === undefined ? d : Number(v); if (!Number.isInteger(x) || x < 1) { console.log(`"${v}" should be a whole number, 1 or more.`); process.exit(1); } return x; };
if (cmd === 'count') count(whole(a, 1));
else if (cmd === 'data') writeData(whole(a, 1));
else if (cmd === 'gpt' && a) match(a, whole(n, 10)).catch(e => { console.log('\nStopped. ' + e.message); process.exitCode = 1; });
else console.log(`Commands:\n  node ${FILE} count 1\n  node ${FILE} data 1\n  node ${FILE} gpt perfect 10\n  node ${FILE} gpt gpt-5.5 10`);
