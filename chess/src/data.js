// The flash cards. One card is 44 bytes: a position, the teacher's move, the teacher's score, and how the game ended.
const CARD = 44;
const TO_CHANCE = 0.00184;                                          // turns the teacher's score (100 = one pawn ahead) into -1 to +1
const chanceOf = score => Math.tanh(TO_CHANCE * score);

function readCard(bytes, n, pos) {
  let at = n * CARD;
  for (let i = 0; i < 32; i++) { const b = bytes[at + i]; pos.board[2 * i] = (b & 15) - 6; pos.board[2 * i + 1] = (b >> 4) - 6; }
  for (let s = 0; s < 64; s++) { if (pos.board[s] === KING) pos.kings[0] = s; else if (pos.board[s] === -KING) pos.kings[1] = s; }
  at += 32;
  pos.turn = bytes[at] & 1 ? 1 : -1; pos.rights = bytes[at] >> 1; pos.ep = bytes[at + 1] === 255 ? -1 : bytes[at + 1]; pos.half = bytes[at + 2]; pos.past.length = 0;
  // the score is a whole number from -30,000 to 30,000. Beyond 29,000 the teacher saw a forced checkmate
  return { move: bytes[at + 4] | bytes[at + 5] << 8, score: (bytes[at + 6] | bytes[at + 7] << 8) << 16 >> 16, result: bytes[at + 8] << 24 >> 24 };
}
function writeCard(bytes, n, pos, { move, score, result, ply = 0 }) {
  let at = n * CARD;
  for (let i = 0; i < 32; i++) bytes[at + i] = pos.board[2 * i] + 6 | pos.board[2 * i + 1] + 6 << 4;
  at += 32;
  bytes[at] = (pos.turn > 0 ? 1 : 0) | pos.rights << 1; bytes[at + 1] = pos.ep < 0 ? 255 : pos.ep; bytes[at + 2] = Math.min(255, pos.half); bytes[at + 3] = Math.min(255, ply);
  bytes[at + 4] = move; bytes[at + 5] = move >> 8; bytes[at + 6] = score; bytes[at + 7] = score >> 8; bytes[at + 8] = result;
  bytes[at + 9] = bytes[at + 10] = bytes[at + 11] = 0;
}

// Cards from one game follow each other, so a whole game can be kept as its first position and 4 bytes for each next card:
// the move that was played, the teacher's move (both as "number 7 in the list of legal moves"), and the score
function packGames(cards) {
  const out = new Uint8Array(cards.length), pos = new Position(), next = new Position(), n = cards.length / CARD;
  let at = 0, before = null;
  for (let i = 0; i < n; i++) {
    const card = readCard(cards, i, pos), legal = pos.legalMoves(), fen = pos.fen();
    let played = -1;
    if (before) { const { moves, p } = before; played = moves.findIndex(m => { p.make(m); p.full = 1; const same = p.fen() === fen; p.unmake(); p.full = 1; return same; }); }
    if (played < 0 || i - (before?.first ?? 0) > 400) { out[at++] = 255; out.set(cards.subarray(i * CARD, i * CARD + CARD), at); at += CARD; before = { first: i }; }
    else { out[at++] = played; out[at++] = legal.indexOf(card.move); out[at++] = card.score; out[at++] = card.score >> 8; }
    next.board.set(pos.board); next.kings = pos.kings.slice(); next.turn = pos.turn; next.rights = pos.rights; next.ep = pos.ep; next.half = pos.half; next.full = 1; next.past.length = 0;
    before = { first: before.first, moves: legal, p: next };
  }
  return out.slice(0, at);
}
function unpackGames(bytes, buffer = n => new Uint8Array(n)) {
  let n = 0; for (let at = 0; at < bytes.length; n++) at += bytes[at] === 255 ? CARD + 1 : 4;
  const cards = buffer(n * CARD), pos = new Position();
  let legal, result = 0;
  for (let at = 0, i = 0; at < bytes.length; i++) {
    if (bytes[at] === 255) { cards.set(bytes.subarray(at + 1, at + 1 + CARD), i * CARD); at += CARD + 1; result = readCard(cards, i, pos).result * pos.turn; legal = pos.legalMoves(); }
    else {
      pos.make(legal[bytes[at]]); pos.past.length = 0; legal = pos.legalMoves();
      writeCard(cards, i, pos, { move: legal[bytes[at + 1]], score: (bytes[at + 2] | bytes[at + 3] << 8) << 16 >> 16, result: result * pos.turn }); at += 4;
    }
  }
  return cards;
}
