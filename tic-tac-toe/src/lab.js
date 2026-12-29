{
const piece=v=>`<svg viewBox="0 0 120 120" aria-hidden="true"><use href="#${v===1?'X':'O'}"/></svg>`,$=i=>document.getElementById(i),n0=v=>v.toLocaleString('en-US');
/*LAB*/
let T={seed:1,nets:{raw:makeNet(SET.H,1)},data:labeledSet(rng(1001))},training=null;
// OpenAI prices in dollars for 1 million tokens, in and out, from its model pages in December 2026
const GPT=[['gpt-6.3-astra','GPT-6.3 Astra',8,40],['gpt-6.2-sol','GPT-6.2 Sol',2,10],['gpt-6.1-terra','GPT-6.1 Terra',1,5],['gpt-6-luna','GPT-6 Luna',.1,.5],['gpt-5.6-sol','GPT-5.6 Sol',5,30],['gpt-5.5','GPT-5.5',5,30]];
let used={asks:0,cost:0,priced:true};
async function askGPT(id,b,pi,po){let r;
 for(let go=0;;go++){
  try{r=await fetch('https://api.openai.com/v1/responses',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+$('key').value.trim()},body:JSON.stringify({model:id,input:question(b)})})}
  catch(e){throw new Error('The browser could not reach OpenAI. If your connection is fine, the browser is blocking the call. Then use the file tictactoe_ai.js instead.')}
  if((r.status===429||r.status>=500)&&go<4){await new Promise(w=>setTimeout(w,2000*2**go));continue}
  break}
 const j=await r.json().catch(()=>({}));if(!r.ok)throw new Error(`OpenAI answered with error ${r.status}: ${(j.error&&j.error.message)||'no reason given'}`);
 used.asks++;const u=j.usage||{};if(pi===undefined)used.priced=false;else used.cost+=((u.input_tokens||0)*pi+(u.output_tokens||0)*po)/1e6;
 return readMove((j.output||[]).filter(o=>o.type==='message').flatMap(o=>o.content||[]).map(c=>c.text||'').join(' '))}
const gpt=(id,name,pi,po)=>({id,name,online:true,move:b=>askGPT(id,b,pi,po)});
// Set only when arena/server.js opens this page. Then every online model goes through that server, which holds the key
const GATE=window.GATEWAY;
async function askGateway(id,b){let r,j;try{r=await fetch('/ask',{method:'POST',headers:{'Content-Type':'application/json','X-Arena':'1'},body:JSON.stringify({model:id,prompt:question(b)})});j=await r.json()}catch(e){throw new Error('The arena server does not answer. Is it still running in your terminal?')}
 if(!r.ok)throw new Error(j.error);used.asks++;if(j.cost===null)used.priced=false;else used.cost+=j.cost;return readMove(j.text)}
const online=GATE?GATE.models.map(([id,name])=>({id,name,online:true,move:b=>askGateway(id,b)})):GPT.map(g=>gpt(...g));
if(GATE)$('gptbox').innerHTML='<summary>Add another model</summary><p>The list has 10 open models and 3 GPT models. To add one, copy its ID from <a href="https://vercel.com/ai-gateway/models">Vercel’s model list</a>.</p><div class="labrow row"><label>Model ID<input type="text" id="other" autocomplete="off" spellcheck="false" placeholder="for example mistral/mistral-nemo"></label></div>';
const players=()=>{const o=$('other').value.trim();return[...STAGES.slice().reverse().map(([k,name])=>({id:k,name,stage:k,move:b=>choose(T.nets[k],b)})),PERFECT,SLIP,RANDOM,...online,...(o&&!online.some(p=>p.id===o)?[GATE?{id:o,name:o,online:true,move:b=>askGateway(o,b)}:gpt(o,o)]:[])]};
$('code').textContent=everyGame.toString();
function rows(){$('ttab').tBodies[0].innerHTML=STAGES.map(([k,name])=>{const n=T.nets[k];if(!n)return`<tr><td>${name}</td><td></td><td></td><td></td></tr>`;const g=n.count||(n.count=everyGame(n)),c=v=>`<td>${n0(v)}<br>${(100*v/g.games).toFixed(1)}%</td>`;return`<tr><td>${name}<br>${n0(g.games)} possible games</td>${c(g.lost)}${c(g.drawn)}${c(g.won)}</tr>`}).join('');
 const have=STAGES.filter(([k])=>T.nets[k]);$('who').innerHTML=have.map(([k,n])=>`<option value="${k}">${n}</option>`).join('');$('who').value=have[have.length-1][0]}
const show=dataBrowser($('browser'),{data:()=>T.data,net:()=>T.nets[$('who').value],who:()=>STAGES.find(s=>s[0]===$('who').value)[1]});$('who').onchange=()=>show();
const STEP={read:'Stage 1, pretraining',copy:'Stage 2, supervised fine-tuning',play:'Stage 3, playing against itself'};
function train(){if(training)return training;const seed=Math.max(1,Math.floor(+$('seed').value)||1);$('seed').value=seed;$('train').disabled=true;T={seed,nets:{raw:makeNet(SET.H,seed)},data:labeledSet(rng(seed+1000))};rows();show();
 return training=trainAll(seed,(k,f,net)=>{if(net){T.nets[k]=net;rows();show()}$('tmsg').textContent=`${STEP[k]}: ${Math.round(f*100)}%`}).then(()=>{$('tmsg').textContent='Trained. Look at its data below, or let it play in the arena.';$('train').disabled=false;training=null})}
$('train').onclick=()=>train();
const fill=arenaBox($('arena'),{first:['play','perfect'],players,begin(){used={asks:0,cost:0,priced:true}},
 async ready(p,tell){if(p.stage&&(training||!T.nets[p.stage])){tell('Training the AI first. This takes a few seconds.');await train()}},
 gate(P,n){const g=P.filter(p=>p.online);if(!g.length)return'';if(GATE&&!GATE.key)return{stop:'Put AI_GATEWAY_API_KEY in the file arena/.env, then start the server again.'};if(!GATE&&!$('key').value.trim()){$('gptbox').open=true;return{stop:'Open “Play against a GPT model” above and paste your OpenAI key first.'}}return`This asks about ${n0(Math.round(n*4.5*g.length))} questions, ${GATE?'paid from your Vercel credit':'and OpenAI bills your account'}. ${n>10?'Try 10 games first to see what they cost. ':''}Start?`},
 meter:()=>used.asks?`${n0(used.asks)} questions asked${used.priced?`, about $${used.cost.toFixed(used.cost<1?3:2)}`:''}.`:''});
$('other').onchange=fill;rows();show();
}
