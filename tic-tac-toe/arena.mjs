// Tells the shared arena (../arena) how to play tic-tac-toe. Every game folder has a file like this.
import { readFileSync } from 'node:fs';

const src = name => readFileSync(new URL('src/' + name, import.meta.url), 'utf8');
const ttt = new Function(src('model.js') + src('data_and_arena.js') + ';return { trainAll, choose, won, empty, flip, value, question, readMove };')();

export const name = 'Tic-tac-toe';
export const page = 'tictactoe_lab.html';                       // the page that `npm start` opens for this game

// Get our AI ready. It returns a function: position in, move out
export async function loadOurAI() {
  const { nets } = await ttt.trainAll(1, () => {});
  return ({ board }) => ttt.choose(nets.play, board);
}

// Optional: every way to begin, for a match without repeats. The first piece is put on each of the 9 squares once
export const openings = () => start().board.map((_, move) => ({ at: play(start(), move), moves: [move] }));

// A position. The board is seen by the player to move: 1 = own piece, -1 = the other player's, 0 = empty
export const start = () => ({ board: Array(9).fill(0), result: null });
export const question = ({ board }) => ttt.question(board);     // what an online model gets to read
export function readMove(answer, { board }) {                   // its answer as a move, or null if it is no legal move
  const m = ttt.readMove(answer);
  return m >= 0 && !board[m] ? m : null;
}
// Optional: the moves that a perfect player could pick, to see how well an online model plays
export const bestMoves = ({ board }) => ttt.empty(board).filter(m => { const b = board.slice(); b[m] = 1; return -ttt.value(ttt.flip(b)) === ttt.value(board); });
export function play({ board }, move) {                         // the next position, seen by the other player
  const b = board.slice(); b[move] = 1;
  return { board: ttt.flip(b), result: ttt.won(b, 1) ? 'win' : ttt.empty(b).length ? null : 'draw' };   // 'win' = for the player who just moved
}
