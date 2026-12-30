// Play against the AI in a terminal, or let two players play a match
//   node play.js                                 you are White, the AI looks 3 ahead
//   node play.js black 1                         you are Black, the AI looks 1 ahead
//   node play.js match stage-3:3 count:2 20      20 games between two players
// Players: stage-0 to stage-3 with how far they look ahead (stage-3:2), count:1 to count:3 (only counts pieces), random
const { C, loadNet, openings } = require('./files.js'), fs = require('fs');
const W = new Function('C', ['Position', 'choose', 'think', 'Search', 'rng', 'to', 'best', 'grow', 'makeNet'].map(n => `const ${n}=C.${n};`).join('') + fs.readFileSync(__dirname + '/src/worker.js', 'utf8') + ';return { NETS, jobs }')(C);
const ready = p => { if (p.startsWith('stage-')) W.NETS[p.split(':')[0]] ??= loadNet(+p[6]); return p.startsWith('stage-') && !p.includes(':') ? p + ':0' : p; };
const [, , word = 'white', x, y, z] = process.argv;
if (word === 'match') (async () => {
  const a = ready(x), b = ready(y), n = +z || 20;
  const t = await W.jobs.match({ a, b, games: n, starts: openings() }, g => console.log(`Game ${g.done}: ${g.who === 'draw' ? 'draw' : (g.who === 'a' ? a : b) + ' wins'}, ${g.why}`));
  console.log(`${a}: ${t.a} wins, ${t.draw} draws, ${b}: ${t.b} wins`);
})();
else {
  const me = word === 'black' ? -1 : 1, ahead = +(x ?? 3), net = loadNet(3), pos = new C.Position(), input = require('readline').createInterface({ input: process.stdin, output: process.stdout });
  const show = () => { const rows = pos.fen().split(' ')[0].split('/').map((l, i) => `${8 - i}  ${l.replace(/\d/g, d => '.'.repeat(d)).split('').join(' ')}`); console.log('\n' + (me < 0 ? rows.reverse() : rows).join('\n') + '\n\n   a b c d e f g h\n'); };
  const turn = () => {
    const end = pos.result(); show();
    if (end) { console.log(end.winner ? `${end.winner === me ? 'You win' : 'The AI wins'}: ${end.why}.` : `Draw: ${end.why}.`); return input.close(); }
    if (pos.turn !== me) { const m = C.choose(net, pos, ahead); console.log(`The AI plays ${pos.san(m)}`); pos.play(m); return turn(); }
    input.question('Your move, such as e2e4 or Nf3: ', t => { const moves = pos.legalMoves(), m = moves.find(m => C.uci(m) === t.trim() || pos.san(m, moves).replace(/[+#]/, '') === t.trim().replace(/[+#]/, '')); if (m === undefined) console.log('That is no legal move.'); else pos.play(m); turn(); });
  };
  turn();
}
