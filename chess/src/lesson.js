{
const EXAMPLE = 'r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4', D = window.LESSON;
const at = s => 'abcdefgh'.indexOf(s[0]) + 8 * (s[1] - 1);
const helper = new Helper(), css = n => getComputedStyle(document.documentElement).getPropertyValue(n);

const hero = playBox($('play'), { stage: 3, ahead: 2, key: 'hero' });

// The referee: legal moves on a board that you can also play on
{ const pos = new Position('r3k2r/pp1n1ppp/2p5/3pP3/1b1P4/2N2N2/PP3PPP/R3K2R w KQkq d6 0 12'), b = new Board($('ref'), { onMove: m => { const s = pos.san(m); $('refcap').textContent = `You chose ${s}, and the referee allows it. ${m === (at('e5') | at('d6') << 6) ? 'That was en passant: the black pawn on d5 is taken as if it had moved one square.' : Math.abs(to(m) - from(m)) === 2 && Math.abs(pos.board[from(m)]) === KING ? 'That was castling: the king and the rook move together.' : 'Try the king, the pawn on e5, and the knight on c3.'}`; pos.play(m); b.set(new Position(pos.fen()), m); setTimeout(() => { pos.back(); b.set(pos); }, 1600); } }); b.set(pos);
  const n = pos.legalMoves().length; $('refcap').textContent = `Tap a white piece. The dots are the moves that the referee allows for it. White has ${n} legal moves here. Try the knight on c3: it gets no dots, because moving it would open the way to its own king.`; }

// The board as 780 numbers
{ const pos = new Position(EXAMPLE), names = ['pawn', 'knight', 'bishop', 'rook', 'queen', 'king']; let s = at('h5');
  const b = new Board($('enc'), {}); b.tap = x => { s = x; draw(); };
  const draw = () => { b.marks = { [s]: 'hot' }; b.focus = s; b.set(pos); const p = pos.board[s];
    $('encout').innerHTML = `<div><span>Square ${square(s)}</span><span>${p ? pieceName(p) : 'empty'}</span></div>` + ['My', 'Their'].map((w, k) => `<div><span>${w} ${names.map((n, i) => { const on = p === (k ? -1 : 1) * (i + 1); return on ? `<b style="background:#ffc52e;color:#35101a;border-radius:5px;padding:0 5px">${n} 1</b>` : `${n} 0`; }).join(', ')}</span><span></span></div>`).join('') + `<div><span>${p ? 'The input that is 1' : 'All 12 inputs are 0'}</span><span>${p ? 'number ' + ((p > 0 ? p - 1 : 5 - p) * 64 + s + 1) : ''}</span></div>`; }; draw(); }

// The tiny model with 15 numbers
{ let queen = 'h5', bishop = 1, pawn = 0, knight = 0;
  const btn = (t, on, f) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = t; b.setAttribute('aria-pressed', on); b.onclick = () => { f(); draw(); }; return b; };
  function draw() {
    const p = new Position('r1bqkb1r/pppp1p1p/8/4p3/4P3/8/PPPP1PPP/RNB1K1NR w KQkq - 0 1');
    p.board[at(queen)] = QUEEN; if (bishop) p.board[at('c4')] = BISHOP; else p.board[at('f1')] = BISHOP; p.board[at(pawn ? 'g6' : 'g7')] = -PAWN; p.board[at(knight ? 'f6' : 'g8')] = -KNIGHT;
    const h1 = Math.max(0, (queen === 'h5') + bishop - pawn - 1), h2 = Math.max(0, (queen === 'f3') + bishop - knight - 1), out = h1 + h2 - 0.5;
    const m = p.legalMoves().find(m => from(m) === at(queen) && to(m) === at('f7')); let mate = false; if (m !== undefined) { p.play(m); mate = p.result()?.why === 'checkmate'; p.back(); }
    $('tiny').innerHTML = boardPicture(p, { marks: { [at(queen)]: 'hot', [at('f7')]: out > 0 ? 'yes' : 'hot' }, label: 'The board for the tiny model' });
    $('tinyb').replaceChildren(btn('Queen on h5', queen === 'h5', () => queen = 'h5'), btn('Queen on f3', queen === 'f3', () => queen = 'f3'), btn('Queen on d1', queen === 'd1', () => queen = 'd1'), btn('Bishop on c4', !!bishop, () => bishop = 1 - bishop), btn('Pawn on g6', !!pawn, () => pawn = 1 - pawn), btn('Knight on f6', !!knight, () => knight = 1 - knight));
    const f = v => String(v).replace('-', '−');
    $('tinyout').innerHTML = `<div><span>Helper 1, the way from h5: ${+(queen === 'h5')} + ${bishop} − ${pawn} − 1 = ${f((queen === 'h5') + bishop - pawn - 1)}</span><span>${h1 ? 'says 1' : 'silent'}</span></div><div><span>Helper 2, the way from f3: ${+(queen === 'f3')} + ${bishop} − ${knight} − 1 = ${f((queen === 'f3') + bishop - knight - 1)}</span><span>${h2 ? 'says 1' : 'silent'}</span></div><div><span>Output: ${h1} + ${h2} − 0.5 = ${f(out)}</span><span>${out > 0 ? 'yes, checkmate' : 'no'}</span></div>`;
    $('tinyout').dataset.right = String(out > 0 === mate);
  }
  draw(); }

// One real neuron
let finished = null;
const getFinished = async () => finished ??= grow(await stageBytes(3), HIDDEN);
{ const list = D.neurons; let k = 0;
  const color = v => v > 0 ? `color-mix(in srgb,#d9541e ${Math.min(100, v * 100)}%,#fff3ea)` : `color-mix(in srgb,#1f7a8c ${Math.min(100, -v * 100)}%,#fff3ea)`;
  const draw = async () => { let net; try { net = await getFinished(); } catch (e) { $('nname').textContent = e.message; return; }
    const j = list[k % list.length], w = i => net.weights1[i * 512 + j], names = ['pawn', 'knight', 'bishop', 'rook', 'queen', 'king'];
    let top = 0; for (let i = 0; i < 768; i++) top = Math.max(top, Math.abs(w(i)));
    $('nname').textContent = `Neuron ${j + 1} of 512`;
    $('nheat').innerHTML = [0, 1].flatMap(t => names.map((n, p) => `<div><p>${t ? 'their' : 'my'} ${n}</p><div>${Array.from({ length: 64 }, (_, i) => `<span style="background:${color(w((t * 6 + p) * 64 + (i ^ 56)) / top)}"></span>`).join('')}</div></div>`)).join('');
    const pos = new Position(EXAMPLE), on = encode(pos).map(i => ({ i, v: w(i) })).sort((a, b) => Math.abs(b.v) - Math.abs(a.v)), total = net.biases1[j] + on.reduce((s, x) => s + x.v, 0), f = v => (v < 0 ? '−' : '+') + Math.abs(v).toFixed(2);
    const what = i => i < 768 ? `${i < 384 ? 'my' : 'their'} ${names[(i >> 6) % 6]} on ${square(i & 63)}` : 'castling rights';
    $('nsum').innerHTML = `<div><span>For the example position: bias</span><span>${f(net.biases1[j])}</span></div>` + on.slice(0, 4).map(x => `<div><span>${what(x.i)}</span><span>${f(x.v)}</span></div>`).join('') + `<div><span>the other ${on.length - 4} inputs that are 1</span><span>${f(on.slice(4).reduce((s, x) => s + x.v, 0))}</span></div><div><span>Total${total > 0 ? ', so it says' : ', so it stays silent'}</span><span>${total > 0 ? total.toFixed(2) : f(total) + ' becomes 0'}</span></div>`; };
  $('nnext').onclick = () => { k++; draw(); };
  new IntersectionObserver((e, o) => { if (e.some(x => x.isIntersecting)) { o.disconnect(); draw(); } }, { rootMargin: '600px' }).observe($('nheat')); }

// Chances and score after each stage
{ $('hpic').innerHTML = boardPicture(new Position(D.take), { side: -1, marks: { [at('c6')]: 'yes' }, label: 'White’s bishop has just taken a knight on c6' }); const draw = i => { const s = D.heads[i]; document.querySelectorAll('#hbtn button').forEach(b => b.setAttribute('aria-pressed', +b.dataset.i === i));
    $('hbars').innerHTML = s.moves.map(([m, p]) => `<div class="${/xc6$/.test(m) ? 'us' : ''}"><p style="margin:0">${m}</p><span><i style="width:${p}%"></i></span><b>${p.toFixed(1)}%</b></div>`).join('') + `<div><p style="margin:0">${s.rest} others</p><span><i style="width:${s.restP}%"></i></span><b>${s.restP.toFixed(1)}%</b></div>`;
    $('hscore').textContent = `Score of the position: ${s.score > 0 ? '+' : s.score < 0 ? '−' : ''}${Math.abs(s.score).toFixed(2)}, ${WIN(s.score)} for Black`; };
  document.querySelectorAll('#hbtn button').forEach(b => b.onclick = () => draw(+b.dataset.i)); draw(3); }

// The loss curve
{ const X = p => 40 + 285 * p, Y = l => 178 - 165 * l / 4.7; let d = ''; for (let p = 1; p <= 100; p++) d += `${d ? 'L' : 'M'}${X(p / 100).toFixed(1)} ${Y(-Math.log(p / 100)).toFixed(1)}`;
  const draw = () => { const p = $('lossin').value / 100, l = -Math.log(p); $('losspic').innerHTML = [0, 1, 2, 3, 4].map(v => `<path d="M40 ${Y(v)}H325" stroke="currentColor" opacity=".18"/><text x="28" y="${Y(v) + 5}" text-anchor="end">${v}</text>`).join('') + `<path d="${d}" fill="none" stroke="var(--c1)" stroke-width="4"/><circle cx="${X(p)}" cy="${Y(l)}" r="8" fill="#ffc52e" stroke="#35101a" stroke-width="3"/><text x="40" y="202">0%</text><text x="325" y="202" text-anchor="end">100% chance</text>`;
    $('lossout').textContent = `Chance ${Math.round(p * 100)}%, so the loss is −ln(${p.toFixed(2)}) = ${Math.abs(l).toFixed(2)}`; };
  $('lossin').oninput = draw; draw(); }

// The cards
const sample = async name => unzip64((await getFile('cards'))[name]);
cardBox($('cards'), { key: 'cards', sets: [{ name: 'Quick cards (stage 1)', cards: () => sample('quick') }, { name: 'Careful cards (stages 2 and 3)', cards: () => sample('careful') }, { name: 'Exam cards (never trained on)', cards: () => sample('exam') }] })();

// Boards after each stage
for (const i of [1, 2, 3]) $('try' + i).onclick = () => { hero.pick(i); $('play').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' }); };

liveTraining({ sample, onPlay: () => { hero.pick('yours'); $('play').scrollIntoView(); }, onDone: () => fillMatch() });

// One practice game, move by move
{ let game = null, i = 0, timer = 0, seed = 7, start = D.starts[3];
  const draw = () => { if (!game) return; const p = new Position(start); for (const m of game.moves.slice(0, i)) p.play(m); const last = game.moves[i - 1]; $('gamepic').innerHTML = boardPicture(p, { marks: last === undefined ? {} : { [from(last)]: 'last', [to(last)]: 'last' }, label: 'Practice game' }); $('gamein').max = game.moves.length; $('gamein').value = i;
    const end = i === game.moves.length, w = game.winner, note = game.notes[i], f = v => (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toFixed(2);
    $('gametry').hidden = end; if (!end) $('gametry').innerHTML = note.tried.sort((a, b) => b.score - a.score).slice(0, 5).map(t => { const d = t.score - note.average; return `<div style="font-weight:400"><span>${p.san(t.move)}, rolled ${t.times} time${t.times > 1 ? 's' : ''}, scores ${f(t.score)}</span><span>${Math.abs(d) < 0.005 ? 'no push' : 'push ' + f(d)}</span></div>`; }).join('') + `<div><span>Average of the group</span><span>${f(note.average)}</span></div>`;
    $('gamesay').textContent = end ? `The end: ${game.why}. ${w ? `${w > 0 ? 'White' : 'Black'} won.` : 'A draw.'} Now the next game starts.` : `Move ${i + 1} of ${game.moves.length}. ${p.turn > 0 ? 'White' : 'Black'} rolls the dice 8 times, and then plays the first roll.`; };
  const make = async () => { $('gamesay').textContent = 'Playing a game.'; try { await helper.net(2); start = D.starts[seed * 37 % D.starts.length]; game = await helper.ask('practice', { name: 'stage-2', start, seed: seed++ }); i = 0; draw(); play(); } catch (e) { $('gamesay').textContent = e.message; } };
  const play = () => { clearInterval(timer); if (matchMedia('(prefers-reduced-motion:reduce)').matches) return; timer = setInterval(() => { if (i >= game.moves.length) return clearInterval(timer); i++; draw(); }, 900); };
  $('gamego').onclick = make; $('gamein').oninput = () => { clearInterval(timer); i = +$('gamein').value; draw(); }; $('gamepic').innerHTML = boardPicture(new Position(start), { label: 'The start of a practice game' }); }

// Looking ahead on one position
{ let e = 0, k = 0; const draw = () => { const X = D.search[e], s = X.steps[k], p = new Position(X.fen); document.querySelectorAll('#sbtn button').forEach(b => b.setAttribute('aria-pressed', +b.dataset.i === k)); document.querySelectorAll('#spos button').forEach((b, i) => b.setAttribute('aria-pressed', i === e));
    $('spic').innerHTML = boardPicture(p, { side: p.turn, marks: { [s.from]: 'yes', [s.to]: 'yes' }, label: 'The position to think about' });
    $('sout').innerHTML = `<div><span>It plays</span><span>${s.move}</span></div><div><span>Positions it looked at</span><span>${n0(s.looks)}</span></div><div><span>It thinks this is</span><span>${s.score}</span></div>${s.line ? `<div><span>It expects</span><span>${s.line}</span></div>` : ''}`; $('ssay').textContent = s.say; };
  $('spos').replaceChildren(...D.search.map((x, i) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = x.name; b.onclick = () => { e = i; k = 0; draw(); }; return b; }));
  document.querySelectorAll('#sbtn button').forEach(b => b.onclick = () => { k = +b.dataset.i; draw(); }); draw(); }

// The arena
const fillMatch = matchBox($('match'), { key: 'match', starts: D.starts, pick: [0, 7], players: () => [...[3, 2, 1, 0].flatMap(a => [[`stage-3:${a}`, `Finished AI, ${AHEAD[a][1]}`]]), ['stage-2:0', 'After stage 2, by feel'], ['stage-1:0', 'After stage 1, by feel'], ['stage-0:0', 'Before training, by feel'], ['count:1', 'Counter: only counts pieces, looks 1 ahead'], ['count:2', 'Counter, looks 2 ahead'], ['random', 'Random moves'], ...(MINE ? [['yours:0', 'The one you trained, by feel'], ['yours:2', 'The one you trained, looks 2 ahead']] : [])] });

// Check yourself
document.querySelectorAll('[data-quiz]').forEach(q => q.querySelectorAll('button').forEach(b => b.onclick = () => { const ok = b.hasAttribute('data-ok'); q.querySelectorAll('button').forEach(x => { x.setAttribute('aria-pressed', x === b); }); q.querySelector('output').textContent = (ok ? 'Right. ' : 'Not quite. ') + q.dataset.quiz; }));
}
