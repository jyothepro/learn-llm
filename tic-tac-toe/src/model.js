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
