// Plays any game in this repo. It knows nothing about the rules: each game's arena.mjs answers those questions.
import { readdirSync, existsSync } from 'node:fs';

const root = new URL('../', import.meta.url);

// Every folder with a file arena.mjs is a game
export const findGames = () => readdirSync(root, { withFileTypes: true }).filter(d => d.isDirectory() && existsSync(new URL(`${d.name}/arena.mjs`, root))).map(d => d.name);
export async function loadGame(folder) {
  if (!findGames().includes(folder)) throw new Error(`There is no game called "${folder}". Games: ${findGames().join(', ')}`);
  return { folder, ...await import(new URL(`${folder}/arena.mjs`, root)) };
}

// One game between two players. A player is a function: position in, move out (null = no legal move)
// opening: optional moves that are already on the board. The first of them belongs to the player who starts
// Returns the winner (0 or 1) or 'draw', every move, and whether it ended because a player gave no legal move
export async function playGame(game, players, first = 0, opening = { at: game.start(), moves: [] }) {
  let at = opening.at, turn = opening.moves.length % 2 ? 1 - first : first;
  const moves = [...opening.moves];
  while (true) {
    const move = await players[turn](at);
    if (move === null || move === undefined) return { winner: 1 - turn, noMove: true, moves };
    moves.push(move);
    at = game.play(at, move);
    if (at.result) return { winner: at.result === 'draw' ? 'draw' : turn, noMove: false, moves };
    turn = 1 - turn;
  }
}
