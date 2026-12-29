/* ---------- the data browser and the arena. Used on the page and in the one-file version ---------- */
const STAGES=[['raw','Untrained AI'],['read','AI after stage 1, pretraining'],['copy','AI after stage 2, supervised fine-tuning'],['play','Finished AI, after stage 3']];
const snap=n=>({H:n.H,W1:n.W1.slice(),b1:n.b1.slice(),W2:n.W2.slice(),b2:n.b2.slice()}),rest=()=>new Promise(r=>setTimeout(r));
// Train one AI from a random start and keep a copy after each stage
async function trainAll(seed,tell){const net=makeNet(SET.H,seed),r=rng(seed*99+7),data=labeledSet(rng(seed+1000)),nets={raw:snap(net)};
 for(const[k,make]of[['read',()=>pretrainer(net,r)],['copy',()=>finetuner(net,r,data.train)],['play',()=>selfPlayer(net,r,data.train)]]){const t=make();let at=performance.now();
  for(let i=0;i<t.total;i++){t.step();if(performance.now()-at>40){tell(k,i/t.total);await rest();at=performance.now()}}nets[k]=snap(net);tell(k,1,nets[k]);await rest()}
 return{seed,nets,data}}
// The value of a board for the player to move: 1 = can force a win, 0 = draw, -1 = loses against best play
const worth=new Map();function value(b){const k=b.join();if(!worth.has(k)){const e=empty(b);worth.set(k,won(b,-1)?-1:e.length?Math.max(...e.map(m=>{const c=b.slice();c[m]=1;return -value(flip(c))})):0)}return worth.get(k)}
const anyOf=a=>a[Math.random()*a.length|0],perfectMove=b=>{const v=value(b);return anyOf(empty(b).filter(m=>{const c=b.slice();c[m]=1;return -value(flip(c))===v}))};
const PERFECT={id:'perfect',name:'Perfect player',move:perfectMove},SLIP={id:'slip',name:'Good player who slips 1 time in 20',move:b=>Math.random()<.05?anyOf(empty(b)):perfectMove(b)},RANDOM={id:'random',name:'Random player',move:b=>anyOf(empty(b))};

// The question a GPT model gets. It sees the whole board each time, so it needs no memory of earlier moves
function question(b){const c=b.map((v,i)=>v===1?'X':v===-1?'O':i+1),row=i=>c.slice(i,i+3).join(' | ');
 return`We are playing tic-tac-toe. You are X and I am O. Three in a row wins. It is your turn.\n\n${row(0)}\n${row(3)}\n${row(6)}\n\nA number means that the square is empty. Pick the best square. Answer with its number only.`}
const readMove=t=>{const m=String(t).match(/\d+/g);return m&&m.length===1&&+m[0]>=1&&+m[0]<=9?+m[0]-1:-1};

// One game. b is always seen from the side of the player to move: 1 = own pieces, -1 = the other player's
async function playGame(P,first,vary){let b=Array(9).fill(0),t=first,n=0;const path=[];
 for(;;){let m;if(vary&&!n)m=Math.random()*9|0;else{m=P[t].move(b);if(m&&m.then)m=await m;if(!(m>=0)||b[m]){if(P[t].online){m=await P[t].move(b)}if(!(m>=0)||b[m])return{win:1-t,path,first,foul:true}}}
  const c=b.slice();c[m]=1;path.push(m);n++;if(won(c,1))return{win:t,path,first};if(!empty(c).length)return{win:-1,path,first};b=flip(c);t^=1}}

function dataBrowser(root,o){ // o.data() -> {train,test}, o.net() -> the AI to check, o.who() -> its name
 root.innerHTML=`<div class="row labrow"><label>Show<select data-d="set"><option value="train"></option><option value="test"></option></select></label><label>Which boards<select data-d="only"><option value="all">All of them</option><option value="wrong">Only the ones the AI gets wrong</option></select></label></div><p data-d="sum"></p><div class="flash" data-d="grid"></div><div class="row"><button data-d="back">Back</button><button data-d="next">Next 12</button><button data-d="mix">Any 12</button></div><p class="small" data-d="at" style="margin-top:12px"></p>`;
 const q=k=>root.querySelector(`[data-d=${k}]`);let at=0;
 function show(){const D=o.data(),net=o.net(),set=q('set').value,all=D[set],pick=new Map();q('set').options[0].textContent=`Training boards (${D.train.length.toLocaleString('en-US')})`;q('set').options[1].textContent=`Test boards (${D.test.length.toLocaleString('en-US')})`;
  const L=[];let right=0;for(let i=0;i<all.length;i++){const m=choose(net,all[i].b),ok=all[i].best.includes(m);right+=ok;if(q('only').value==='all'||!ok)L.push([all[i],m,ok,i+1])}
  at=Math.max(0,Math.min(at,Math.floor((L.length-1)/12)*12));
  q('sum').innerHTML=`<strong>${o.who()}</strong> picks a right move on <strong>${right.toLocaleString('en-US')} of ${all.length.toLocaleString('en-US')}</strong> ${set==='train'?'training':'test'} boards. That is ${(100*right/all.length).toFixed(0)}%.`;
  q('grid').innerHTML=L.slice(at,at+12).map(([x,m,ok,n])=>`<div><div class="mini">${x.b.map((v,i)=>`<span class="${x.best.includes(i)?'last':''}${i===m?' ai':''}">${v?piece(v):''}</span>`).join('')}</div><p><strong>${set==='train'?'Training':'Test'} board ${n.toLocaleString('en-US')}</strong><br>${ok?'AI is right':'AI is wrong'}</p></div>`).join('')||'<p>None. The AI gets all of these boards right.</p>';
  q('at').textContent=L.length?`Boards ${(at+1).toLocaleString('en-US')} to ${Math.min(at+12,L.length).toLocaleString('en-US')} of ${L.length.toLocaleString('en-US')}.`:'';q('back').disabled=!at;q('next').disabled=at+12>=L.length;q('mix').disabled=L.length<13;show.n=L.length}
 q('set').onchange=q('only').onchange=()=>{at=0;show()};q('back').onclick=()=>{at-=12;show()};q('next').onclick=()=>{at+=12;show()};q('mix').onclick=()=>{at=(Math.random()*Math.ceil(show.n/12)|0)*12;show()};
 return show}

function arenaBox(root,o){ // o.players() -> list of players, o.ready(p) -> waits until that player exists, o.gate(P,games) -> a warning to confirm, or ''
 root.innerHTML=`<div class="labrow row"><label>Player 1<select data-r="a"></select></label><label>Player 2<select data-r="b"></select></label><label>Games<select data-r="n"><option>10</option><option selected>100</option><option>500</option></select></label></div>
<label class="tick"><input type="checkbox" data-r="vary"> Put the first piece on a random square, for more variety</label>
<div class="row"><button class="solid" data-r="go">Start</button><button data-r="stop" hidden>Stop</button></div><p data-r="msg" role="status"></p>
<div data-r="out" hidden><div class="key wkey"><span><i style="background:var(--c3)"></i><b data-r="na"></b></span><span><i style="background:var(--soft)"></i>Draw</span><span><i style="background:var(--c1)"></i><b data-r="nb"></b></span></div><div class="wdl"><div><span aria-hidden="true"><i data-r="sa" style="background:var(--c3)"></i><i data-r="sd" style="background:var(--soft)"></i><i data-r="sb" style="background:var(--c1)"></i></span></div></div>
<table class="t4 arenat"><thead><tr><th>Who starts</th><th>Player 1 wins</th><th>Draws</th><th>Player 2 wins</th></tr></thead><tbody data-r="tab"></tbody></table><p data-r="note"></p><div data-r="ex"></div></div>`;
 const q=k=>root.querySelector(`[data-r=${k}]`);let run=null,armed='';
 function fill(){const L=o.players(),keep=[q('a').value,q('b').value];['a','b'].forEach((k,i)=>{q(k).replaceChildren(...L.map(p=>{const e=document.createElement('option');e.value=p.id;e.textContent=p.name;return e}));q(k).value=L.some(p=>p.id===keep[i])?keep[i]:o.first[i]})}
 const reset=()=>{armed='';if(!run){q('go').textContent='Start';q('msg').textContent=''}};['a','b','n'].forEach(k=>q(k).onchange=reset);
 q('stop').onclick=()=>{if(run)run.stop=true};
 q('go').onclick=async()=>{if(run)return;const L=o.players(),P=['a','b'].map(k=>L.find(p=>p.id===q(k).value)),games=+q('n').value,vary=q('vary').checked,warn=o.gate?o.gate(P,games):'',sig=[P[0].id,P[1].id,games].join();
  if(warn&&warn.stop){q('msg').textContent=warn.stop;return}if(warn&&armed!==sig){armed=sig;q('msg').textContent=warn;q('go').textContent='Yes, start';return}
  armed='';const R=run={stop:false};q('go').disabled=true;q('go').textContent='Playing';q('stop').hidden=false;
  const T=[[0,0,0],[0,0,0]],seen=new Set(),ex=[null,null,null];let done=0,next=0,fouls=0,err='';if(o.begin)o.begin();
  const paint=()=>{const s=T[0].map((v,i)=>v+T[1][i]);q('out').hidden=!done;q('na').textContent=`Player 1, ${P[0].name}: ${s[0]}`;q('nb').textContent=`Player 2, ${P[1].name}: ${s[2]}`;['sa','sd','sb'].forEach((k,i)=>{q(k).style.flex=s[i];q(k).style.display=s[i]?'':'none'});
   q('tab').innerHTML=T.map((r,i)=>`<tr><td>Player ${i+1}</td>${r.map(v=>`<td>${v}</td>`).join('')}</tr>`).join('')+`<tr><td>All ${done} games</td>${s.map(v=>`<td>${v}</td>`).join('')}</tr>`;
   if(run)q('msg').textContent=`${done} of ${games} games played.${o.meter?' '+o.meter():''}`};
  try{for(const p of P)if(o.ready)await o.ready(p,t=>{q('msg').textContent=t});
   const online=P.some(p=>p.online);let at=performance.now();
   const work=async()=>{while(next<games&&!R.stop){const first=next++%2;const g=await playGame(P,first,vary);if(R.stop&&online&&err)return;T[first][g.win<0?1:g.win?2:0]++;done++;fouls+=!!g.foul;seen.add(first+':'+g.path.join());const k=g.win<0?1:g.win?2:0;if(!ex[k]&&!g.foul)ex[k]=g;if(online||performance.now()-at>60){paint();await rest();at=performance.now()}}};
   await Promise.all(Array.from({length:online?5:1},()=>work().catch(e=>{err=err||e.message||'The connection failed.';R.stop=true})));
  }catch(e){err=e.message||'Something went wrong.'}
  run=null;paint();q('go').disabled=false;q('go').textContent='Start again';q('stop').hidden=true;
  const s=T[0].map((v,i)=>v+T[1][i]),lead=s[0]>s[2]?0:s[2]>s[0]?1:-1;q('msg').textContent=(err?`Stopped after ${done} games. ${err}`:done<games?`You stopped after ${done} games.`:lead<0?(s[1]===done?'Every game was a draw.':'Both players won the same number of games.'):`${P[lead].name} (player ${lead+1}) wins more games: ${s[lead*2]} against ${s[2-lead*2]}, with ${s[1]} draws.`)+(o.meter&&P.some(p=>p.online)?' '+o.meter():'');
  q('note').textContent=done?`${seen.size===1?'All games were the same':`${seen.size} of the ${done} games were different`}.${seen.size<done/4&&done>9?' These players mostly answer the same board with the same move, so games repeat. Tick the box above for more variety.':''}${fouls?` ${fouls} ended because a model gave no legal move twice in a row. That counts as a loss.`:''}`:'';
  q('ex').innerHTML=[['Player 1 won this one',0],['Player 2 won this one',2]].filter(([,k])=>ex[k]).map(([t,k])=>{const g=ex[k],b=Array(9).fill('');g.path.forEach((m,i)=>{b[m]=`<i class="${(i%2?1-g.first:g.first)?'p2':'p1'}">${i+1}</i>`});return`<div><div class="mini">${b.map(v=>`<span>${v}</span>`).join('')}</div><p><strong>${t}</strong><br>Player ${g.first+1} started</p></div>`}).join('');q('ex').className='flash';if(q('ex').innerHTML)q('ex').insertAdjacentHTML('beforeend','<p class="small full">The numbers show the order of the moves. Pink is player 1 and blue is player 2.</p>')};
 fill();return fill}
