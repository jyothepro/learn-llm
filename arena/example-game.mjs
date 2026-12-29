// A tiny game that shows what a game needs to join the arena: 5 coins, take 1 or 2, whoever takes the last one wins.
// To add a real game, put a file arena.mjs with these exports in its folder. See ../tic-tac-toe/arena.mjs too.
export const name = 'Coins';
export const loadOurAI = async () => ({ coins }) => coins % 3 || 1;
export const start = () => ({ coins: 5, result: null });
export const question = ({ coins }) => `There are ${coins} coins. Take 1 or 2.`;
export const readMove = (answer, { coins }) => [1, 2].includes(Number(answer)) && Number(answer) <= coins ? Number(answer) : null;
export const play = ({ coins }, take) => ({ coins: coins - take, result: coins === take ? 'win' : null });
