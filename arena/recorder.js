// Saves every question and answer, so that you can study them later or train on them.
// Each run gets its own folder in arena/logs. One line is one record (JSON Lines), written at once, so a stopped run keeps its data.
//   answers.jsonl   one line for each question: who was asked, what it read, what it said, its move, the right moves, tokens and cost
//   games.jsonl     one line for each game: who started, every move and who won
import { appendFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export function makeRecorder(name, logs = fileURLToPath(new URL('logs/', import.meta.url))) {
  const folder = `${logs}/${new Date().toISOString().slice(0, 19).replaceAll(':', '-')}_${name}`.replace('//', '/');
  const save = file => record => { mkdirSync(folder, { recursive: true }); appendFileSync(`${folder}/${file}.jsonl`, JSON.stringify({ time: new Date().toISOString(), ...record }) + '\n'); };
  return { folder, answer: save('answers'), game: save('games') };
}
