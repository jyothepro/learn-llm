// Tells the shared arena (../arena) how to play chess. Every game folder has a file like this.
import { createRequire } from 'node:module';
const { C, loadNet, openings } = createRequire(import.meta.url)('./files.js');

export const name = 'Chess';
export const page = 'chess_lab.html';                           // the page that `npm start` opens for this game

// Our AI after all three stages. AHEAD=0 plays by feel. AHEAD=1, 2 or 3 looks that many half-moves ahead (3 if you say nothing)
export async function loadOurAI() {
  const ahead = Number(process.env.AHEAD ?? 3), net = loadNet(3);
  if (![0, 1, 2, 3, 4].includes(ahead)) throw new Error('AHEAD must be 0, 1, 2, 3 or 4.');
  return at => C.uci(C.choose(net, board(at), ahead));
}

// A position is the first board, and every move since then, such as e2e4. We play the moves again to get the board
const board = ({ first, moves }) => { const pos = new C.Position(first); for (const m of moves) pos.play(find(m, pos)); return pos; };
const find = (text, pos) => pos.legalMoves().find(m => C.uci(m) === text);

// Two games start from the same opening, once with each player to move. Then the next two get another one.
// Without this, our AI would play the same game again and again, because it always picks the same move
const list = openings();
let games = 0;
export const start = () => ({ first: list[(games++ >> 1) % list.length], moves: [], result: null });

export function question(at) {                                  // what an online model gets to read
  const pos = board(at), rows = pos.fen().split(' ')[0].split('/').map((row, i) => `${8 - i} ${row.replace(/\d/g, n => '.'.repeat(n)).split('').join(' ')}`).join('\n');
  return `We are playing chess. You play ${pos.turn > 0 ? 'White' : 'Black'}, and it is your move.

${rows}
  a b c d e f g h

Capital letters are White's pieces, small letters are Black's.
FEN: ${pos.fen()}
Your legal moves: ${pos.legalMoves().map(C.uci).join(' ')}

Pick the best one of these moves. Answer in the same form, such as ${C.uci(pos.legalMoves()[0])}.`;
}
export function readMove(answer, at) {                          // its answer as a move, or null if it is no legal move
  const pos = board(at), moves = pos.legalMoves(), text = String(answer);
  const said = (text.match(/\b[a-h][1-8][a-h][1-8][qrbn]?\b/gi) ?? []).map(m => m.toLowerCase()).filter(m => find(m, pos) !== undefined || find(m + 'q', pos) !== undefined);
  if (said.length) { const last = said.at(-1); return find(last, pos) === undefined ? last + 'q' : last; }
  const plain = s => s.replace(/[+#=x!?.]/g, ''), words = text.replace(/0-0-0/g, 'O-O-O').replace(/0-0/g, 'O-O').split(/[\s,;:*"'`()]+/).map(plain);
  const named = moves.filter(m => words.includes(plain(pos.san(m, moves))));   // or the usual way to write a move, such as Nf3
  return named.length === 1 ? C.uci(named[0]) : null;
}
export function play({ first, moves }, move) {                  // the next position, seen by the other player
  const at = { first, moves: [...moves, move] }, pos = board(at), end = pos.result();
  return { ...at, result: end ? (end.winner ? 'win' : 'draw') : at.moves.length >= 300 ? 'draw' : null };   // 'win' = for the player who just moved
}
