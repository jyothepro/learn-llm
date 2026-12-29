// The tic-tac-toe AI from "How a tic-tac-toe AI learns", in one file. It needs Node 18 or newer and nothing else.
// The page version, tictactoe_lab.html, does the same with buttons. Use this file if your browser cannot reach OpenAI.
//
//   node tictactoe_ai.js count 1            train the AI from random start 1, then play out every possible game
//   node tictactoe_ai.js data 1             write all 4,520 boards to a spreadsheet file
//   node tictactoe_ai.js gpt perfect 10     10 games against a player that never slips (no key, no cost)
//   node tictactoe_ai.js gpt gpt-5.5 10     10 games against a GPT model
//
// Only the last one goes online. It uses your own OpenAI key and OpenAI bills you for it:
//   export OPENAI_API_KEY="your key"
// Keep that key to yourself. This file reads it from your terminal and sends it only to OpenAI.
const FILE = require('path').basename(__filename);

// ---------------------------------------------------------------- the model and its training, the same code as on the page
const LINES=[[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]];
// board: 9 numbers. 1 = the player about to move, -1 = the other player, 0 = empty
function rng(seed){let a=seed>>>0;return()=>{a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
function won(b,p){return LINES.some(l=>b[l[0]]===p&&b[l[1]]===p&&b[l[2]]===p)}
const empty=b=>{const e=[];for(let i=0;i<9;i++)if(!b[i])e.push(i);return e};
const flip=b=>b.map(v=>-v||0);
function makeNet(H,seed,big){const S=big?SET.bigStart:SET.start,r=rng(seed),g=()=>Math.sqrt(-2*Math.log(1-r()))*Math.cos(6.283185307179586*r());
 const n={H,W1:new Float64Array(18*H),b1:new Float64Array(H),W2:new Float64Array(H*9),b2:new Float64Array(9)};
 for(let i=0;i<n.W1.length;i++)n.W1[i]=g()*S.first;for(let i=0;i<n.W2.length;i++)n.W2[i]=g()*S.second;return n}
function forward(n,b){const H=n.H,h=new Float64Array(H),z=new Float64Array(9);
 for(let j=0;j<H;j++){let s=n.b1[j];for(let i=0;i<9;i++){if(b[i]===1)s+=n.W1[i*H+j];else if(b[i]===-1)s+=n.W1[(i+9)*H+j]}h[j]=Math.tanh(s)}
 for(let k=0;k<9;k++){let s=n.b2[k];for(let j=0;j<H;j++)s+=h[j]*n.W2[j*9+k];z[k]=s}return{h,z}}
function softmax(z,b){let m=-1e9;for(let k=0;k<9;k++)if((!b||!b[k])&&z[k]>m)m=z[k];const p=new Float64Array(9);let s=0;for(let k=0;k<9;k++)if(!b||!b[k]){p[k]=Math.exp(z[k]-m);s+=p[k]}for(let k=0;k<9;k++)p[k]/=s;return p}
function zeroGrad(n){return{H:n.H,W1:new Float64Array(n.W1.length),b1:new Float64Array(n.H),W2:new Float64Array(n.W2.length),b2:new Float64Array(9)}}
function backward(n,g,b,h,d){const H=n.H;for(let j=0;j<H;j++){let s=0;for(let k=0;k<9;k++){s+=n.W2[j*9+k]*d[k];g.W2[j*9+k]+=h[j]*d[k]}s*=1-h[j]*h[j];g.b1[j]+=s;for(let i=0;i<9;i++){if(b[i]===1)g.W1[i*H+j]+=s;else if(b[i]===-1)g.W1[(i+9)*H+j]+=s}}for(let k=0;k<9;k++)g.b2[k]+=d[k]}
function descend(n,g,step){for(const k of['W1','b1','W2','b2']){const a=n[k],c=g[k];for(let i=0;i<a.length;i++)a[i]-=step*c[i]}}
// A rule-based solver (minimax) that writes the labels. It never picks a move for the model. Faster wins score higher.
const memo=new Map();
function solve(b){const k=b.join();let r=memo.get(k);if(r)return r;if(won(b,-1))r={v:-10,best:[]};else{const e=empty(b);if(!e.length)r={v:0,best:[]};else{let v=-99,best=[];for(const m of e){const c=b.slice();c[m]=1;const s=-.9*solve(flip(c)).v;if(s>v+1e-9){v=s;best=[m]}else if(s>v-1e-9)best.push(m)}r={v,best}}}memo.set(k,r);return r}
function allPositions(){solve(Array(9).fill(0));return[...memo.entries()].filter(([k,r])=>r.best.length).map(([k,r])=>({b:k.split(',').map(Number),best:r.best}))}
function topOf(p){let m=0;for(let i=1;i<9;i++)if(p[i]>p[m])m=i;return m}
const choose=(n,b)=>topOf(softmax(forward(n,b).z,b));
const sample=(p,r)=>{let u=r();for(let i=0;i<9;i++){u-=p[i];if(u<0&&p[i]>0)return i}return topOf(p)};
// Evaluation: every different game a person could play against the model (the model always plays its top choice)
function everyGame(net) {
  const t = { games: 0, lost: 0, drawn: 0, won: 0, line: null };

  // The AI's turn. It has one answer: its top choice
  const ai = (board, path) => {
    const b = board.slice(), m = choose(net, b);
    b[m] = 1; path = path.concat(m);
    if (won(b, 1)) { t.games++; t.won++; return; }
    if (!empty(b).length) { t.games++; t.drawn++; return; }
    human(b, path);
  };

  // Your turn. Follow every square that you could pick
  const human = (board, path) => {
    for (const m of empty(board)) {
      const b = board.slice(), p = path.concat(m);
      b[m] = -1;
      if (won(b, -1)) { t.games++; t.lost++; if (!t.line) t.line = { first: t.first, path: p }; continue; }
      if (!empty(b).length) { t.games++; t.drawn++; continue; }
      ai(b, p);
    }
  };

  t.first = 'ai';  ai(Array(9).fill(0), []);      // every game where the AI starts
  t.first = 'you'; human(Array(9).fill(0), []);   // every game where you start
  return t;
}
function vsRandom(n,games,r){const t={won:0,drawn:0,lost:0};for(let g=0;g<games;g++){let b=Array(9).fill(0),turn=g%2;for(;;){const e=empty(b);if(!e.length){t.drawn++;break}const m=turn?e[r()*e.length|0]:choose(n,b);b[m]=turn?-1:1;if(won(b,turn?-1:1)){turn?t.lost++:t.won++;break}turn^=1}}return t}

// Probability the model gives to taken squares, averaged over all boards. Nobody told it the rules.
function illegalShare(n,S){let t=0;for(const x of S){const p=softmax(forward(n,x.b).z);for(let i=0;i<9;i++)if(x.b[i])t+=p[i]}return t/S.length}
const firstLoss=n=>{let L=0,c=0;for(const x of allBoards())for(const m of empty(x.b)){L-=Math.log(softmax(forward(n,x.b).z)[m]+1e-300);c++}return L/c};
let _all;const allBoards=()=>_all||(_all=allPositions());
const SET={H:48,start:{first:.35,second:.05},bigStart:{first:3,second:2},batch:32,read:{steps:1000,lr:.5},copy:{steps:600,lr:.3,train:300},play:{steps:3000,lr:.3,games:32,midStart:.6,random:.3,lossWeight:2,discount:.6,slowTo:.1,mixEvery:2}};
// One training step: forward pass, cross-entropy loss, backward pass, gradient descent. Each example is [board, labels]
function trainStep(n,batch,lr){const g=zeroGrad(n);let L=0;for(const[b,right]of batch){const f=forward(n,b),p=softmax(f.z),d=new Float64Array(9);
  for(let k=0;k<9;k++){const truth=right.includes(k)?1/right.length:0;d[k]=(p[k]-truth)/batch.length;if(truth)L-=truth*Math.log(p[k]+1e-300)}backward(n,g,b,f.h,d)}descend(n,g,lr);return L/batch.length}
// The labeled data: 300 boards for training, all the others are the test set
function labeledSet(r){const s=allBoards().slice();for(let i=s.length-1;i>0;i--){const j=r()*(i+1)|0;[s[i],s[j]]=[s[j],s[i]]}return{train:s.slice(0,SET.copy.train),test:s.slice(SET.copy.train)}}
const accuracy=(n,S)=>S.filter(x=>x.best.includes(choose(n,x.b))).length/S.length;
const makeBatch=(train,r)=>Array.from({length:SET.batch},()=>{const x=train[r()*train.length|0];return[x.b,x.best]});
// Stage 1. Pretraining: predict the next move in games between two players who move at random
function pretrainer(n,r){let q=[],s=0,games=0;return{total:SET.read.steps,step(){while(q.length<SET.batch){let b=Array(9).fill(0);games++;for(;;){const e=empty(b);if(!e.length||won(b,-1))break;const m=e[r()*e.length|0];q.push([b,[m]]);const d=b.slice();d[m]=1;b=flip(d)}}s++;return{loss:trainStep(n,q.splice(0,SET.batch),SET.read.lr),games}}}}
// Stage 2. Supervised fine-tuning: predict the labeled best moves
function finetuner(n,r,train){return{total:SET.copy.steps,step(){return{loss:trainStep(n,makeBatch(train,r),SET.copy.lr)}}}}
// Policy gradient (REINFORCE) for a finished game: result +1 or -1 for the player who made these moves
function policyGradient(n,g,log,result,scale){let w=result<0?-SET.play.lossWeight:result;for(let i=log.length-1;i>=0;i--){const{b,m}=log[i],f=log[i].f||forward(n,b),p=log[i].p||softmax(f.z,b),d=new Float64Array(9);for(let k=0;k<9;k++)d[k]=w*(p[k]-(k===m?1:0))*scale;backward(n,g,b,f.h,d);w*=SET.play.discount}}
// Stage 3. Reinforcement learning by self-play. If labeled boards are given, they are mixed in so the model does not forget
function selfPlayer(n,r,train){const P=SET.play,all=allBoards();let s=0,games=0;return{total:P.steps,step(){const g=zeroGrad(n);
  for(let k=0;k<P.games;k++){games++;let b=r()<P.midStart?all[r()*all.length|0].b:Array(9).fill(0),t=0,win=-1;const log=[[],[]],rnd=r()<P.random?(r()<.5?0:1):-1;
   for(;;){const e=empty(b);if(!e.length)break;let m;if(t===rnd)m=e[r()*e.length|0];else{const f=forward(n,b),p=softmax(f.z,b);m=sample(p,r);log[t].push({b,m,f,p})}const d=b.slice();d[m]=1;if(won(d,1)){win=t;break}b=flip(d);t^=1}
   if(win>=0){policyGradient(n,g,log[win],1,1/P.games);policyGradient(n,g,log[1-win],-1,1/P.games)}}
  descend(n,g,P.lr*(1-(1-P.slowTo)*s/P.steps));if(train&&s%P.mixEvery===0)trainStep(n,makeBatch(train,r),SET.copy.lr);s++;return{games}}}}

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
