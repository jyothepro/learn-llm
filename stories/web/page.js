// Everything on the page that moves. The model itself is in gpt.js.
{
const $ = id => document.getElementById(id), D = window.LESSON, esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const n0 = v => Number(v).toLocaleString('en-US'), pc = (v, d = 1) => (100 * v).toFixed(d) + '%';
const TK = TOKENIZER.make(window.TOKEN_FILE), models = {}, WORDS = D.words;
const NAMES = { 0: 'Before training', 1: 'After stage 1', 2: 'After stage 2', 3: 'After stage 3' };
const safe = f => { try { const r = f(); if (r && r.catch) r.catch(e => console.error(e)); } catch (e) { console.error(e); } };
const sleep = () => new Promise(r => setTimeout(r, 0));
function model(stage) {
  if (models[stage]) return Promise.resolve(models[stage]);
  const name = 'stage-' + stage, have = window.STORY_FILES && window.STORY_FILES[name];
  if (have) return Promise.resolve(models[stage] = new STORY.Model(have));
  return new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'nets/' + name + '.js'; s.onload = () => ok(models[stage] = new STORY.Model(window.STORY_FILES[name])); s.onerror = () => no(new Error('Could not load the model file nets/' + name + '.js. Keep the folder nets beside this page.')); document.head.append(s); });
}
// Seeded dice, so that "Write again" gives a new story but a page reload can repeat one
let seed = Date.now() % 100000; const dice = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

/* 1. The story writer at the top */
const wordIn = [$('w1'), $('w2'), $('w3')];
function randomWords() { const pick = new Set(); while (pick.size < 3) pick.add(WORDS[Math.floor(Math.random() * WORDS.length)]); [...pick].forEach((w, i) => wordIn[i].value = w); }
let writing = 0;
async function write(box, stage, words, temp, say) {
  const job = ++writing, m = await model(stage); m.reset();
  const prompt = 'Words: ' + words.join(', ') + '\n', ids = TK.encode(prompt), out = [];
  let lg; for (const i of ids) lg = m.step(i);
  box.innerHTML = `<span class="prompt">${esc(prompt)}</span>`; const text = document.createElement('span'); box.append(text);
  for (let n = 0; n < m.c.context - ids.length; n++) {
    const t = STORY.pick(STORY.chances(lg, temp), dice); if (t === TK.END) break; out.push(t);
    if (n % 4 === 3) { text.innerHTML = mark(TK.decode(out), words); await sleep(); if (job !== writing) return; }
    if (ids.length + out.length >= m.c.context) break;
    lg = m.step(t);
  }
  const story = TK.decode(out), used = words.filter(w => new RegExp('\\b' + w + '\\b', 'i').test(story)), ended = out.length < m.c.context - ids.length && ids.length + out.length < m.c.context;
  text.innerHTML = mark(story, words);
  if (say) say.textContent = `Used ${used.length} of the 3 words${used.length ? ' (' + used.join(', ') + ')' : ''}. ${story.split(/\s+/).filter(Boolean).length} words long. ${ended ? 'It finished the story by itself.' : 'It ran out of room before the end.'}`;
}
const mark = (s, words) => esc(s).replace(new RegExp('\\b(' + words.map(w => w.replace(/[^a-z]/gi, '')).filter(Boolean).join('|') + ')\\b', 'gi'), '<span class="w">$1</span>');
function hero() {
  randomWords(); let stage = 3;
  document.querySelectorAll('[data-stage]').forEach(b => b.onclick = () => { stage = +b.dataset.stage; document.querySelectorAll('[data-stage]').forEach(x => x.setAttribute('aria-pressed', x === b)); });
  $('dice').onclick = randomWords;
  $('go').onclick = async () => {
    const words = wordIn.map(i => i.value.trim().toLowerCase().replace(/[^a-z]/g, '')).filter(Boolean);
    if (words.length < 1) { $('say').textContent = 'Type a word first.'; return; }
    $('go').disabled = true; $('say').textContent = 'Writing, one token at a time.';
    try { await write($('book'), stage, words, +$('temp').value, $('say')); } catch (e) { $('say').textContent = e.message; }
    $('go').disabled = false;
  };
}

/* 2. Tokens */
function tokens() {
  const show = () => {
    const text = $('tokin').value, ids = TK.encode(text);
    $('tokout').innerHTML = ids.map((id, i) => { const t = TK.tokens[id]; return `<span class="${t === '\n' ? 'nl' : 'c' + (i % 4)}">${t === '\n' ? '⏎' : esc(t).replace(/ /g, '·')}<small>${id}</small></span>`; }).join('');
    $('toksay').textContent = `${n0(text.length)} letters became ${n0(ids.length)} tokens. That is ${(text.length / Math.max(1, ids.length)).toFixed(1)} letters per token. The dot · stands for a space.`;
  };
  $('tokin').oninput = show; show();
}

/* 3. Next token chances */
async function chances() {
  let stage = 3;
  const show = async () => {
    const m = await model(stage); m.reset(); const ids = TK.encode($('nextin').value); if (!ids.length) return;
    if (ids.length >= m.c.context) { $('nextout').textContent = 'That is too long.'; return; }
    let lg; for (const i of ids) lg = m.step(i);
    const p = STORY.chances(lg, +$('ntemp').value), top = [...p].map((v, i) => [v, i]).sort((a, b) => b[0] - a[0]).slice(0, 10);
    $('nextout').innerHTML = top.map(([v, i]) => `<div><code>${TK.tokens[i] === '<|end|>' ? '(the end)' : esc(JSON.stringify(TK.tokens[i]).slice(1, -1))}</code><span><i style="width:${(100 * v / top[0][0]).toFixed(1)}%"></i></span><b>${pc(v)}</b></div>`).join('');
    $('nextsay').textContent = `The top 10 of all ${n0(p.length)} tokens. Together they get ${pc(top.reduce((s, x) => s + x[0], 0))} of the chance.`;
    chances.p = p;
  };
  document.querySelectorAll('[data-nstage]').forEach(b => b.onclick = () => { stage = +b.dataset.nstage; document.querySelectorAll('[data-nstage]').forEach(x => x.setAttribute('aria-pressed', x === b)); show(); });
  $('nextin').oninput = show; $('ntemp').oninput = () => { $('ntempv').textContent = (+$('ntemp').value).toFixed(1); show(); };
  $('nextpick').onclick = async () => { if (!chances.p) return; const t = STORY.pick(chances.p); if (t !== TK.END) $('nextin').value += TK.tokens[t]; await show(); };
  show();
}

/* 4. Attention */
async function attention() {
  const m = await model(3); let me = -1, toks = [];
  const run = () => { m.reset(); const ids = TK.encode($('attin').value).slice(0, 60); toks = ids.map(i => TK.tokens[i]); ids.forEach(i => m.step(i, true)); if (me < 0 || me >= ids.length) me = ids.length - 1; draw(); };
  const draw = () => {
    const L = $('attl').value, H = $('atth').value, seen = m.attn[me];
    const w = Array.from(seen ? (L === 'all' ? avg(seen.flat()) : H === 'all' ? avg(seen[+L]) : seen[+L][+H]) : []);
    const top = Math.max(...w.slice(0, me + 1));
    $('attout').innerHTML = toks.map((t, i) => { const a = i <= me ? w[i] / top : 0; return `<button type="button" data-i="${i}" class="${i === me ? 'me' : ''}" style="${i < me ? `background:rgba(255,197,46,${(0.08 + 0.92 * a).toFixed(2)});color:#1d1a4a` : ''}" aria-label="${esc(t)}${i <= me ? ', ' + pc(w[i]) : ''}">${t === '\n' ? '⏎' : esc(t)}</button>`; }).join('');
    $('attout').querySelectorAll('button').forEach(b => b.onclick = () => { me = +b.dataset.i; draw(); });
    const best = w.slice(0, me).map((v, i) => [v, i]).sort((a, b) => b[0] - a[0]).slice(0, 3);
    $('attsay').textContent = me === 0 ? 'The first token has nothing before it to look at.' : `“${toks[me].trim() || toks[me]}” looks most at ` + best.map(([v, i]) => `“${toks[i].trim() || toks[i]}” (${pc(v, 0)})`).join(', ') + `, and ${pc(w[me], 0)} at itself.`;
  };
  const avg = list => Array.from(list[0]).map((_, i) => list.reduce((s, a) => s + a[i], 0) / list.length);
  $('attl').innerHTML = '<option value="all">All layers, all heads</option>' + Array.from({ length: m.c.layers }, (_, i) => `<option value="${i}">Layer ${i + 1}</option>`).join('');
  $('atth').innerHTML = '<option value="all">All heads</option>' + Array.from({ length: m.c.heads }, (_, i) => `<option value="${i}">Head ${i + 1}</option>`).join('');
  $('attl').onchange = () => { $('atth').disabled = $('attl').value === 'all'; draw(); }; $('atth').onchange = draw; $('atth').disabled = true;
  $('attin').oninput = () => { me = -1; run(); };
  document.querySelectorAll('[data-att]').forEach(b => b.onclick = () => { $('attin').value = b.dataset.att; me = -1; run(); });
  run();
}

/* 5. Watch stage 1 happen */
function watch() {
  const S = D.pretrain.stories, r = $('watch');
  r.max = S.length - 1; r.value = S.length - 1;
  const show = () => { const s = S[+r.value]; $('watchwhen').textContent = s.step ? `After ${n0(s.step)} steps, ${n0(s.seen)} tokens read. Test loss ${s.test_loss.toFixed(2)}.` : 'Before any training. Test loss ' + s.test_loss.toFixed(2) + '.'; $('watchbook').textContent = s.story; };
  r.oninput = show; show();
}

/* Charts */
function line(svg, series, opts) {
  const draw = () => {
    const W = Math.max(280, svg.clientWidth || 600), H = opts.h || 260, L = 46, R = 14, T = 14, B = 40;
    const xs = series.flatMap(s => s.points.map(p => p[0])), ys = series.flatMap(s => s.points.map(p => p[1]));
    const x0 = opts.x0 ?? Math.min(...xs), x1 = Math.max(...xs), y0 = opts.y0 ?? Math.min(...ys), y1 = opts.y1 ?? Math.max(...ys);
    const X = x => L + (W - L - R) * (x - x0) / (x1 - x0), Y = y => T + (H - T - B) * (1 - (y - y0) / (y1 - y0));
    let g = `<rect width="${W}" height="${H}" fill="none"/>`;
    for (const t of opts.yt) g += `<line x1="${L}" x2="${W - R}" y1="${Y(t)}" y2="${Y(t)}" stroke="currentColor" stroke-opacity=".15"/><text x="${L - 6}" y="${Y(t) + 4}" text-anchor="end">${opts.yf ? opts.yf(t) : t}</text>`;
    for (const t of opts.xt) g += `<text x="${X(t)}" y="${H - B + 18}" text-anchor="middle">${opts.xf ? opts.xf(t) : t}</text>`;
    g += `<text x="${(L + W - R) / 2}" y="${H - 4}" text-anchor="middle">${esc(opts.xl)}</text>`;
    for (const s of series) { g += `<polyline fill="none" stroke="${s.color}" stroke-width="3" stroke-linejoin="round" points="${s.points.map(p => X(p[0]).toFixed(1) + ',' + Y(p[1]).toFixed(1)).join(' ')}"/>`; const e = s.points[s.points.length - 1]; if (s.label) g += `<text x="${Math.min(X(e[0]), W - R - 4)}" y="${Y(e[1]) - 8}" text-anchor="end" style="fill:${s.color}">${esc(s.label)}</text>`; }
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.innerHTML = g;
  };
  const ro = new ResizeObserver(draw); ro.observe(svg); draw();
}
function charts() {
  const p = D.pretrain.curve, g = D.practice.curve, pos = D.position.series || [];
  if (p.length) safe(() => line($('losschart'), [{ points: p.map(r => [r.seen / 1e6, r.test_loss]), color: 'var(--teal)', label: 'test loss' }], { y0: 1, y1: 9, yt: [2, 4, 6, 8], xt: [0, 10, 20, 30, 40].filter(t => t <= p[p.length - 1].seen / 1e6), xl: 'Million tokens read', h: 240 }));
  if (g.length) safe(() => line($('rewardchart'), [{ points: g.map(r => [r.step, r.reward]), color: 'var(--coral)', label: 'average score' }, { points: g.map(r => [r.step, r.all_three]), color: 'var(--teal)', label: 'all 3 words' }], { y0: 0, y1: 1, yt: [0, .25, .5, .75, 1], yf: t => pc(t, 0), xt: [0, 100, 200, 300].filter(t => t <= g[g.length - 1].step), xl: 'Practice steps', h: 250 }));
  if (pos.length) safe(() => line($('poschart'), pos.map(s => ({ points: s.loss.map((v, i) => [i + 1, v]), color: s.color, label: s.name })), { y0: 0, y1: 5, yt: [0, 1, 2, 3, 4, 5], xt: [1, 50, 100, 150, 200, 256], xl: 'Position of the token in the text', h: 260 }));
}

/* A group of 8 practice stories */
function group() {
  const G = D.practice.groups; let i = 0; if (!G.length) return;
  const show = () => {
    const g = G[i];
    $('groupwords').textContent = `Step ${g.step}. Words: ${g.words.join(', ')}. The group's average score is ${(g.stories.reduce((s, x) => s + x.reward, 0) / g.stories.length).toFixed(2)}.`;
    $('group').innerHTML = g.stories.map((s, j) => `<div><b>Story ${j + 1}:</b> score ${s.reward.toFixed(2)} (${s.used} of 3 words${s.reward === 0 && s.used ? ', but it did not finish or was too short' : ''}), push <b class="${s.push > 0 ? 'up' : s.push < 0 ? 'down' : ''}">${s.push > 0 ? '+' : ''}${s.push.toFixed(2)}</b><br>${mark(s.text.slice(0, 420), g.words)}${s.text.length > 420 ? '…' : ''}</div>`).join('');
  };
  $('groupnext').onclick = () => { i = (i + 1) % G.length; show(); }; show();
}

/* Check yourself */
function quiz() {
  document.querySelectorAll('[data-quiz]').forEach(q => q.querySelectorAll('button').forEach(b => b.onclick = () => {
    q.querySelector('output').textContent = (b.hasAttribute('data-ok') ? 'Yes. ' : 'Not quite. ') + q.dataset.quiz;
  }));
}

/* Ask a question about the page */
function ask() {
  const open = $('askopen'), panel = $('askpanel');
  let sample = null, section = '';
  const here = () => { let best = null; document.querySelectorAll('main h2').forEach(h => { if (h.getBoundingClientRect().top < innerHeight * 0.4) best = h; }); return best ? best.textContent : ''; };
  open.onclick = () => { section = here(); $('askwhere').textContent = section ? `You were reading “${section}”.` : ''; panel.hidden = false; $('askq').focus(); };
  $('askclose').onclick = () => { panel.hidden = true; open.focus(); };
  const text = () => document.querySelector('main').innerText.replace(/\n{2,}/g, '\n').slice(0, 60000);
  window.claude?.use?.('sample').then(s => { sample = s; if (s) { $('askgo').hidden = false; $('asknote').textContent = 'Claude answers from this page. It does not remember earlier questions.'; } });
  $('askgo').onclick = async () => {
    const q = $('askq').value.trim(); if (!q || !sample) return;
    $('askgo').disabled = true; $('askans').textContent = 'Thinking…';
    const prompt = `You help someone learn from a guide about a small story-writing AI. Answer in simple English, as if helping a curious 10-year-old, with the real technical words explained. Use an example or a worked number from the guide when it helps. Use only what the guide says about this model's own numbers and results. If the guide does not say, say so, and then give general knowledge clearly marked as general. Keep it under 200 words. Plain text, no markdown.\n\nThe reader was looking at the section: ${section || 'unknown'}\n\nTHE GUIDE:\n${text()}\n\nTHE QUESTION:\n${q}`;
    try { await sample(prompt, { onText: ({ text }) => { $('askans').textContent = text; } }); }
    catch (e) { $('askans').textContent = e.code === 'not_granted' ? 'Asking is not turned on for this page. You can leave a comment on any part of the page instead.' : e.code === 'rate_limited' ? 'Too many questions just now. Try again in a minute.' : 'That did not work: ' + (e.message || e); }
    $('askgo').disabled = false;
  };
}

[hero, tokens, chances, attention, watch, charts, group, quiz, ask].forEach(safe);
}
