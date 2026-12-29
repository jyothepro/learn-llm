// Plays every saved game again by the rules, checks its result, and counts:   node arena/results/check.mjs
import { readFileSync, readdirSync } from 'node:fs';
import assert from 'node:assert';

const lines = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
const read = path => readFileSync(new URL(path, import.meta.url), 'utf8').trim().split('\n').map(JSON.parse);
const total = {}, paths = new Set();

for (const run of readdirSync(new URL('.', import.meta.url)).filter(name => name.endsWith('_tic-tac-toe')).sort()) {
  const count = {}, answers = read(`${run}/answers.jsonl`);
  for (const { number, first, moves, result } of read(`${run}/games.jsonl`)) {
    const board = Array(9).fill(null), other = first === 'model' ? 'our AI' : 'model';
    let winner = null;
    moves.forEach((move, i) => {
      const player = i % 2 ? other : first;
      assert(board[move] === null && !winner, `${run}, game ${number}: move ${i + 1} is not legal`);
      board[move] = player;
      if (lines.some(line => line.every(square => board[square] === player))) winner = player;
    });
    const real = winner ? (winner === 'model' ? 'it wins' : 'our AI wins') : moves.length === 9 ? 'draws' : 'not finished';
    assert.strictEqual(result, real, `${run}, game ${number}`);
    // Every move of the online model has to be in its saved answers too
    const theirs = moves.filter((_, i) => (i % 2 ? other : first) === 'model');
    assert.deepStrictEqual(answers.filter(a => a.number === number && a.move !== null).map(a => a.move), theirs, `${run}, game ${number}: answers`);
    count[result] = (count[result] ?? 0) + 1; total[result] = (total[result] ?? 0) + 1; paths.add(moves.join());
  }
  console.log(run, count);
}
console.log('All games', total, `in ${paths.size} different paths`);
