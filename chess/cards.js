// Shows the cards as text, or writes them to a spreadsheet file
//   node cards.js exam 5             show 5 exam cards
//   node cards.js careful csv        write all careful cards to data/careful.csv
const fs = require('fs'), { C, loadCards, at } = require('./files.js');
const HEAD = 'set,position (FEN),to move,teacher\'s move,teacher\'s score in pawns,score from -1 to 1,game won by';
function row(set, cards, i, pos = new C.Position()) {
  const c = C.readCard(cards, i, pos); pos.full = 1;
  const side = pos.turn > 0 ? 'White' : 'Black', other = pos.turn > 0 ? 'Black' : 'White';
  return [set, pos.fen(), side, pos.san(c.move), Math.abs(c.score) > 29000 ? `${c.score < 0 ? '-' : ''}mate in ${30000 - Math.abs(c.score)}` : (c.score / 100).toFixed(2), C.chanceOf(c.score).toFixed(3), c.result ? c.result > 0 ? side : other : 'draw'].join(',');
}
module.exports = { HEAD, row };
if (require.main === module) {
  const [, , set, how = '5'] = process.argv;
  if (!['quick', 'careful', 'exam'].includes(set)) { console.log('Use: node cards.js quick, careful or exam, then a number or the word csv'); process.exit(1); }
  const cards = loadCards(set), n = cards.length / C.CARD;
  console.log(`${n.toLocaleString('en-US')} ${set} cards`);
  if (how !== 'csv') { for (let k = 0; k < +how; k++) { const pos = new C.Position(), i = Math.random() * n | 0, r = row(set, cards, i, pos).split(','); console.log(`\nCard ${i + 1}: ${r[2]} to move\n${pos.fen().split(' ')[0].split('/').map(l => l.replace(/\d/g, d => '.'.repeat(d)).split('').join(' ')).join('\n')}\nTeacher: ${r[3]}, score ${r[4]}. Won by: ${r[6]}`); } }
  else { const out = fs.createWriteStream(at('data', set + '.csv')); out.write(HEAD + '\n'); const pos = new C.Position(); let part = []; for (let i = 0; i < n; i++) { part.push(row(set, cards, i, pos)); if (part.length === 10000 || i === n - 1) { out.write(part.join('\n') + '\n'); part = []; } } out.end(() => console.log(`Wrote data/${set}.csv`)); }
}
