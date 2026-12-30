// Makes new cards. You need Stockfish for this, a strong and free chess program: https://stockfishchess.org/download
//   node make-data.js quick 1 60        one minute of quick cards, dice number 1
//   node make-data.js careful 1 60      one minute of careful cards
//   node make-data.js exam 1 60         one minute of exam cards
// If your computer does not find it, say where it is: STOCKFISH=/path/to/stockfish node make-data.js quick 1 60
// This program only talks to Stockfish. It holds none of its code.
const { spawn } = require('child_process'), fs = require('fs'), zlib = require('zlib'), { C, at } = require('./files.js');
const [, , kind, seed = '1', seconds = '60'] = process.argv;
const KINDS = {                                                    // positions the teacher may look at, and one card for every how many moves
  quick: { looks: 1000, every: 1, dice: 400 }, careful: { looks: 10000, every: 4, dice: 200 }, exam: { looks: 10000, every: 4, dice: 300 },
};
const set = KINDS[kind];
if (!set) { console.log('Use: node make-data.js quick, careful or exam, then a dice number and the seconds'); process.exit(1); }

const fish = spawn(process.env.STOCKFISH || 'stockfish'), say = t => fish.stdin.write(t + '\n');
fish.on('error', () => { console.log('Could not start Stockfish. Install it first, or set STOCKFISH to where it is.'); process.exit(1); });
let text = '', done = null, score = 0;
fish.stdout.on('data', d => {
  text += d;
  for (let i; (i = text.indexOf('\n')) >= 0; text = text.slice(i + 1)) {
    const line = text.slice(0, i), s = line.match(/ score (cp|mate) (-?\d+)/);
    if (s && !line.includes('bound')) score = s[1] === 'cp' ? +s[2] : s[2] > 0 ? 30000 - s[2] : -30000 - s[2];
    if (line.startsWith('bestmove')) done({ move: line.split(' ')[1], score });
  }
});
const askTeacher = (pos, looks) => new Promise(ok => { done = ok; say(`position fen ${pos.fen()}\ngo nodes ${looks}`); });

(async () => {
  say('uci\nsetoption name Hash value 4');
  const dice = C.rng((set.dice + +seed) * 7919 + 13), all = [], stop = Date.now() + seconds * 1000;
  let games = 0;
  while (Date.now() < stop) {
    // Each game starts with 2 to 10 random moves. After that, some games have a few more random moves, so that the cards show odd positions too
    const pos = new C.Position(), slips = [0, 0.03, 0.08, 0.15][dice() * 4 | 0], opening = 2 + (dice() * 9 | 0), toTheEnd = dice() < 0.35, cards = [];
    let end = null;
    say('ucinewgame');
    for (let i = 0; i < 240 && !end; i++) {
      const moves = pos.legalMoves(); let pick = null;
      if ((end = pos.result(moves))) break;
      if (i < opening) pick = moves[dice() * moves.length | 0];
      else {
        const slip = dice() < slips, card = set.every === 1 || dice() < 1 / set.every;
        if (card || !slip) {
          const a = await askTeacher(pos, card ? set.looks : 500), move = moves.find(m => C.uci(m) === a.move);
          if (card) { const b = new Uint8Array(C.CARD); C.writeCard(b, 0, pos, { move, score: a.score, result: 0 }); cards.push([b, pos.turn]); }
          pick = move;
          if (!toTheEnd && Math.abs(a.score) > 900 && dice() < 0.3) { end = { winner: Math.sign(a.score) * pos.turn }; break; }   // clearly won: stop here
        }
        if (slip) pick = moves[dice() * moves.length | 0];
      }
      pos.play(pick);
    }
    for (const [b, turn] of cards) { b[40] = (end ? end.winner : 0) * turn; all.push(b); }
    games++;
  }
  say('quit');
  const cards = new Uint8Array(all.length * C.CARD); all.forEach((b, i) => cards.set(b, i * C.CARD));
  const file = at('data', `${kind}-new-${seed}.gz`);
  fs.writeFileSync(file, zlib.gzipSync(kind === 'quick' ? C.packGames(cards) : cards, { level: 9 }));
  console.log(`${file}: ${all.length} cards from ${games} games`);
})();
