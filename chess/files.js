// Reads and writes the files: the code in src, the cards in data, and the models in checkpoints
const fs = require('fs'), path = require('path'), zlib = require('zlib');
const PARTS = ['rules', 'model', 'data', 'search', 'practice', 'small'], at = (...p) => path.join(__dirname, ...p);
// The files in src are plain scripts, so that a web page can use the very same ones. C.name gives anything they define
const get = new Function(PARTS.map(p => fs.readFileSync(at('src', p + '.js'), 'utf8')).join('\n') + ';return name => eval(name);')();
const C = new Proxy({}, { get: (_, name) => typeof name === 'string' && name !== 'then' ? get(name) : undefined });

// A model file in the safetensors format: 8 bytes for the length, a table of contents, and then the numbers
const STAGES = ['stage-0-untrained', 'stage-1-pretrained', 'stage-2-fine-tuned', 'stage-3-self-play'];
const netFile = stage => at('checkpoints', STAGES[stage] + '.safetensors');
function saveNet(stage, net, file = netFile(stage)) {
  const table = { __metadata__: { format: 'pt', hidden: net.hidden.join(), stage: String(stage) } };
  let bytes = 0;
  for (const p of C.parts(net.hidden)) { const n = p.rows * p.cols * 4; table[p.name] = { dtype: 'F32', shape: p.rows === 1 ? [p.cols] : [p.rows, p.cols], data_offsets: [bytes, bytes += n] }; }
  let head = JSON.stringify(table); head += ' '.repeat((8 - head.length % 8) % 8);
  const size = Buffer.alloc(8); size.writeBigUInt64LE(BigInt(head.length));
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, Buffer.concat([size, Buffer.from(head), Buffer.from(net.numbers.slice().buffer)]));
}
function loadNet(stage, file = netFile(stage)) {
  const b = fs.readFileSync(file), n = Number(b.readBigUInt64LE()), table = JSON.parse(b.subarray(8, 8 + n));
  return C.makeNet(table.__metadata__.hidden.split(',').map(Number), null, new Float32Array(b.buffer.slice(b.byteOffset + 8 + n, b.byteOffset + b.length)));
}
// The three sets of cards: quick (stage 1), careful (stages 2 and 3), exam (never used for training)
function loadCards(name) {
  const list = fs.readdirSync(at('data')).filter(f => f.startsWith(name + '-') && f.endsWith('.gz')).sort().map(f => zlib.gunzipSync(fs.readFileSync(at('data', f))));
  const all = list.map(b => name === 'quick' ? C.unpackGames(b) : b), cards = new Uint8Array(new SharedArrayBuffer(all.reduce((n, c) => n + c.length, 0)));
  let n = 0; for (const c of all) { cards.set(c, n); n += c.length; }
  return cards;
}
// 500 starting positions for matches and practice: 6 random moves each, and about even
const openings = () => JSON.parse(fs.readFileSync(at('data', 'openings.json')));
module.exports = { C, saveNet, loadNet, loadCards, openings, STAGES, at };
