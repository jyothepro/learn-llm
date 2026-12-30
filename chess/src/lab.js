{
const STARTS = window.CHESS_STARTS, hero = playBox($('play'), { stage: 3, ahead: 2, key: 'lab' }), sample = async name => unzip64(FILES.cards[name]);
cardBox($('cards'), { key: 'cards', sets: [{ name: 'Quick cards (stage 1)', cards: () => sample('quick') }, { name: 'Careful cards (stages 2 and 3)', cards: () => sample('careful') }, { name: 'Exam cards (never trained on)', cards: () => sample('exam') }] })();

// Online models. window.GATEWAY is set only when ../arena opens this page. Then its small server asks the models, and holds your key
const GATE = window.GATEWAY, asked = { n: 0, cost: 0, known: true };
$('gate').textContent = GATE ? GATE.key ? 'Online models are ready. Each question is paid from your Vercel credit, and a chess game needs about 40 to 80 questions. If a model gives no legal move twice in a row, it loses that game here.' : 'No key yet. Put AI_GATEWAY_API_KEY in the file arena/.env, then start the server again to play online models.' : 'To play online models such as GLM, Llama or GPT, open this page through the shared arena of the repo (npm start).';
function readMove(text, pos) { const all = (text.match(/\b[a-h][1-8][a-h][1-8][qrbn]?\b/gi) || []).map(t => t.toLowerCase()), moves = pos.legalMoves(); for (const t of all.reverse()) { const m = moves.find(m => uci(m) === t || uci(m) === t + 'q'); if (m !== undefined) return m; } return null; }
async function askOnline(model, pos) {
  const prompt = `We are playing chess. You play ${pos.turn > 0 ? 'White' : 'Black'}, and it is your move.\n\nFEN: ${pos.fen()}\nYour legal moves: ${pos.legalMoves().map(uci).join(' ')}\n\nPick the best one of these moves. Answer in the same form, such as ${uci(pos.legalMoves()[0])}.`;
  for (let go = 0; go < 2; go++) {
    let r, j; try { r = await fetch('/ask', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Arena': '1' }, body: JSON.stringify({ model, prompt }) }); j = await r.json(); } catch { throw new Error('The arena server does not answer. Is it still running in your terminal?'); }
    if (!r.ok) throw new Error(j.error);
    asked.n++; if (j.cost === null) asked.known = false; else asked.cost += j.cost;
    const m = readMove(j.text, pos); if (m !== null) return m;
  }
  return null;
}
let busy = false;
const online = {
  is: p => p.startsWith('online:'), busy: () => busy,
  async match({ a, b, n, helper, halted, onGame, tell }) {
    if (!GATE.key) throw new Error('Put AI_GATEWAY_API_KEY in the file arena/.env, then start the server again.');
    busy = true; asked.n = asked.cost = 0; asked.known = true; const t = { a: 0, draw: 0, b: 0 };
    try {
      for (let g = 0; g < n && !halted(); g++) {
        const start = STARTS[(g >> 1) % STARTS.length], pos = new Position(start), first = pos.turn, moves = []; let end, noMove = false;
        while (!(end = pos.result()) && moves.length < 300 && !halted()) {
          const p = (pos.turn === first) === !(g & 1) ? a : b; let m;
          if (online.is(p)) { m = await askOnline(p.slice(7), pos); if (m === null) { noMove = true; end = { winner: -pos.turn, why: 'the online model gave no legal move' }; break; } }
          else m = await helper.ask('player', { player: p, first: start, moves });
          pos.play(m); moves.push(m); tell(`Game ${g + 1}, move ${moves.length}. ${asked.n} questions so far${asked.known ? `, about $${asked.cost.toFixed(3)}` : ''}.`);
        }
        if (halted()) break;
        const w = end ? end.winner : 0; t[!w ? 'draw' : (w === first) === !(g & 1) ? 'a' : 'b']++;
        onGame({ ...t, done: g + 1, fen: pos.fen(), last: moves[moves.length - 1], moves, why: end ? end.why : 'stopped after 300 moves' });
      }
    } finally { busy = false; }
  },
};
const fill = matchBox($('match'), { key: 'match', starts: STARTS, pick: [0, 7], online, games: [10, 50, 100, 500], players: () => [...[3, 2, 1, 0].map(a => [`stage-3:${a}`, `Finished AI, ${AHEAD[a][1]}`]), ['stage-2:0', 'After stage 2, by feel'], ['stage-1:0', 'After stage 1, by feel'], ['stage-0:0', 'Before training, by feel'], ['count:1', 'Counter: only counts pieces, looks 1 ahead'], ['count:2', 'Counter, looks 2 ahead'], ['random', 'Random moves'], ...(MINE ? [['yours:0', 'The one you trained, by feel'], ['yours:2', 'The one you trained, looks 2 ahead']] : []), ...(GATE ? GATE.models.map(([id, name]) => ['online:' + id, name]) : [])] });
liveTraining({ sample, onDone: fill, onPlay: () => { hero.pick('yours'); $('play').scrollIntoView(); } });
}
