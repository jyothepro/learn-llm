// The rules of chess. No learning happens here: this is the referee.
// Squares are 0 to 63: a1 = 0, b1 = 1, ... h8 = 63.
// Pieces: 1 pawn, 2 knight, 3 bishop, 4 rook, 5 queen, 6 king. White is plus, Black is minus, 0 is empty.
const PAWN = 1, KNIGHT = 2, BISHOP = 3, ROOK = 4, QUEEN = 5, KING = 6;
const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const LETTERS = '.PNBRQK';

// For every square: where a knight and a king can step, and the 8 straight lines a sliding piece can follow
const DIRS = [[0, 1], [0, -1], [1, 0], [-1, 0], [1, 1], [1, -1], [-1, 1], [-1, -1]];   // rook lines first, then bishop lines
const onBoard = (f, r) => f >= 0 && f < 8 && r >= 0 && r < 8;
const steps = list => Array.from({ length: 64 }, (_, s) => Int8Array.from(list.filter(([f, r]) => onBoard((s & 7) + f, (s >> 3) + r)).map(([f, r]) => s + f + 8 * r)));
const KNIGHT_TO = steps([[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]]);
const KING_TO = steps(DIRS);
const RAYS = Array.from({ length: 64 }, (_, s) => DIRS.map(([f, r]) => {
  const line = [];
  for (let x = (s & 7) + f, y = (s >> 3) + r; onBoard(x, y); x += f, y += r) line.push(y * 8 + x);
  return Int8Array.from(line);
}));
// LINED_UP[a * 64 + b] is 1 when a queen could go from a to b on an empty board
const LINED_UP = new Uint8Array(4096);
for (let a = 0; a < 64; a++) for (const ray of RAYS[a]) for (const b of ray) LINED_UP[a * 64 + b] = 1;
// What is left of the castling rights after something moves from or to a square (bits: 1 K, 2 Q, 4 k, 8 q)
const KEEPS = new Uint8Array(64).fill(15);
KEEPS[0] = 13; KEEPS[7] = 14; KEEPS[4] = 12; KEEPS[56] = 7; KEEPS[63] = 11; KEEPS[60] = 3;

// Random numbers that repeat for the same seed
function rng(seed) { let a = seed >>> 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

// A position gets a number that is (almost surely) its own, so that we can notice repeats
const ZOBRIST = (() => { const r = rng(64), z = new Float64Array(13 * 64 + 16 + 65 + 1); for (let i = 0; i < z.length; i++) z[i] = Math.floor(r() * 2 ** 26) * 2 ** 26 + Math.floor(r() * 2 ** 26); return z; })();
const MIX = 2 ** 52;

// A move is one number: from + 64 * to + 4096 * (piece a pawn turns into, or 0)
const from = m => m & 63, to = m => m >> 6 & 63, promo = m => m >> 12;
const square = s => 'abcdefgh'[s & 7] + ((s >> 3) + 1);
const uci = m => square(from(m)) + square(to(m)) + (promo(m) ? '..nbrq'[promo(m)] : '');

class Position {
  constructor(fen = START) {
    const [rows, turn, rights = '-', ep = '-', half = 0, full = 1] = fen.trim().split(/\s+/);
    this.board = new Int8Array(64);
    this.kings = [-1, -1];                                         // where White's and Black's kings stand
    rows.split('/').forEach((row, i) => { let s = 56 - 8 * i; for (const c of row) { if (c > '0' && c < '9') s += +c; else { const p = LETTERS.indexOf(c.toUpperCase()) * (c < 'a' ? 1 : -1); if (Math.abs(p) === KING) this.kings[p > 0 ? 0 : 1] = s; this.board[s++] = p; } } });
    this.turn = turn === 'b' ? -1 : 1;                             // 1 = White to move, -1 = Black
    this.rights = [...rights].reduce((n, c) => n | ({ K: 1, Q: 2, k: 4, q: 8 }[c] || 0), 0);
    this.ep = ep === '-' ? -1 : 'abcdefgh'.indexOf(ep[0]) + 8 * (ep[1] - 1);   // the square behind a pawn that just moved two
    this.half = +half;                                             // moves by either side since the last capture or pawn move
    this.full = +full;
    this.past = [];                                                // what we need to take moves back
    this.keys = [this.key()];
  }

  fen() {
    let rows = [];
    for (let r = 7; r >= 0; r--) { let row = '', gap = 0; for (let f = 0; f < 8; f++) { const p = this.board[r * 8 + f]; if (!p) { gap++; continue; } if (gap) row += gap; gap = 0; row += p > 0 ? LETTERS[p] : LETTERS[-p].toLowerCase(); } rows.push(row + (gap || '')); }
    return `${rows.join('/')} ${this.turn > 0 ? 'w' : 'b'} ${['K', 'Q', 'k', 'q'].filter((_, i) => this.rights >> i & 1).join('') || '-'} ${this.ep < 0 ? '-' : square(this.ep)} ${this.half} ${this.full}`;
  }

  key() {
    let k = 0;
    for (let s = 0; s < 64; s++) if (this.board[s]) k = (k + ZOBRIST[(this.board[s] + 6) * 64 + s]) % MIX;
    k = (k + ZOBRIST[832 + this.rights]) % MIX;
    if (this.ep >= 0 && this.canTakeEp()) k = (k + ZOBRIST[848 + this.ep]) % MIX;
    return this.turn > 0 ? k : (k + ZOBRIST[913]) % MIX;
  }
  // En passant counts as part of the position only when a pawn stands ready to do it
  canTakeEp() {
    const back = this.ep - 8 * this.turn, f = this.ep & 7;
    return (f > 0 && this.board[back - 1] === this.turn) || (f < 7 && this.board[back + 1] === this.turn);
  }

  // Is this square attacked by the side "by" (1 or -1)?
  attacked(s, by) {
    const b = this.board, f = s & 7, below = s - 8 * by;
    if (below >= 0 && below < 64 && ((f > 0 && b[below - 1] === by) || (f < 7 && b[below + 1] === by))) return true;
    for (const t of KNIGHT_TO[s]) if (b[t] === KNIGHT * by) return true;
    for (let d = 0; d < 8; d++) {
      const ray = RAYS[s][d], slider = (d < 4 ? ROOK : BISHOP) * by;
      for (let i = 0; i < ray.length; i++) {
        const p = b[ray[i]];
        if (!p) continue;
        if (p === slider || p === QUEEN * by || (i === 0 && p === KING * by)) return true;
        break;
      }
    }
    return false;
  }
  inCheck(side = this.turn) { return this.attacked(this.kings[side > 0 ? 0 : 1], -side); }

  // Every move the pieces can make, before we ask if it leaves the own king in check
  roughMoves(onlyCaptures = false) {
    const b = this.board, us = this.turn, list = [];
    for (let s = 0; s < 64; s++) {
      const p = b[s] * us;
      if (p <= 0) continue;
      if (p === PAWN) {
        const f = s & 7, one = s + 8 * us, last = us > 0 ? 7 : 0, home = us > 0 ? 1 : 6;
        const add = t => { if (t >> 3 === last) list.push(s | t << 6 | QUEEN << 12, s | t << 6 | ROOK << 12, s | t << 6 | BISHOP << 12, s | t << 6 | KNIGHT << 12); else list.push(s | t << 6); };
        if (!b[one] && (!onlyCaptures || one >> 3 === last)) { add(one); if (s >> 3 === home && !b[one + 8 * us] && !onlyCaptures) list.push(s | one + 8 * us << 6); }
        if (f > 0 && (b[one - 1] * us < 0 || one - 1 === this.ep)) add(one - 1);
        if (f < 7 && (b[one + 1] * us < 0 || one + 1 === this.ep)) add(one + 1);
      } else if (p === KNIGHT || p === KING) {
        for (const t of (p === KNIGHT ? KNIGHT_TO : KING_TO)[s]) { const x = b[t] * us; if (x < 0 || (x === 0 && !onlyCaptures)) list.push(s | t << 6); }
      } else {
        for (let d = p === BISHOP ? 4 : 0, end = p === ROOK ? 4 : 8; d < end; d++) {
          const ray = RAYS[s][d];
          for (let i = 0; i < ray.length; i++) { const x = b[ray[i]] * us; if (x > 0) break; if (x < 0 || !onlyCaptures) list.push(s | ray[i] << 6); if (x < 0) break; }
        }
      }
    }
    if (!onlyCaptures && this.rights & (us > 0 ? 3 : 12)) {
      // Castling: the way is free, and the king does not start on, cross or land on an attacked square
      const k = us > 0 ? 4 : 60, [short, long] = us > 0 ? [1, 2] : [4, 8];
      if (!this.attacked(k, -us)) {
        if (this.rights & short && !b[k + 1] && !b[k + 2] && !this.attacked(k + 1, -us)) list.push(k | k + 2 << 6);
        if (this.rights & long && !b[k - 1] && !b[k - 2] && !b[k - 3] && !this.attacked(k - 1, -us)) list.push(k | k - 2 << 6);
      }
    }
    return list;
  }

  legalMoves(onlyCaptures = false) {
    const king = this.kings[this.turn > 0 ? 0 : 1], us = this.turn, check = this.inCheck();
    return this.roughMoves(onlyCaptures).filter(m => {
      const s = m & 63;
      // A piece that shares no line with its king cannot uncover an attack on it, so there is nothing to test
      if (!check && s !== king && !LINED_UP[king * 64 + s] && (m >> 6 & 63) !== this.ep) return true;
      this.make(m); const safe = !this.inCheck(us); this.unmake(); return safe;
    });
  }

  make(m) {
    const b = this.board, s = m & 63, t = m >> 6 & 63, into = m >> 12, us = this.turn, p = b[s];
    let taken = b[t], takenAt = t;
    if (p === us && t === this.ep) { takenAt = t - 8 * us; taken = b[takenAt]; b[takenAt] = 0; }
    this.past.push(m, taken, takenAt, this.rights, this.ep, this.half);
    b[t] = into ? into * us : p; b[s] = 0;
    if (p === KING * us) {
      this.kings[us > 0 ? 0 : 1] = t;
      if (t - s === 2) { b[t - 1] = b[t + 1]; b[t + 1] = 0; } else if (s - t === 2) { b[t + 1] = b[t - 2]; b[t - 2] = 0; }
    }
    this.rights &= KEEPS[s] & KEEPS[t];
    this.ep = p === us && Math.abs(t - s) === 16 ? s + 8 * us : -1;
    this.half = p === us || taken ? 0 : this.half + 1;
    if (us < 0) this.full++;
    this.turn = -us;
  }
  unmake() {
    const b = this.board, past = this.past;
    this.half = past.pop(); this.ep = past.pop(); this.rights = past.pop();
    const takenAt = past.pop(), taken = past.pop(), m = past.pop(), s = m & 63, t = m >> 6 & 63;
    this.turn = -this.turn; if (this.turn < 0) this.full--;
    const us = this.turn;
    b[s] = m >> 12 ? us : b[t]; b[t] = 0; b[takenAt] = taken;
    if (b[s] === KING * us) {
      this.kings[us > 0 ? 0 : 1] = s;
      if (t - s === 2) { b[t + 1] = b[t - 1]; b[t - 1] = 0; } else if (s - t === 2) { b[t - 2] = b[t + 1]; b[t + 1] = 0; }
    }
  }

  // Play a move for real: this also remembers the position, so that repeats can be seen
  play(m) { this.make(m); this.keys.push(this.key()); return this; }
  back() { this.unmake(); this.keys.pop(); return this; }

  repeats() { const k = this.keys[this.keys.length - 1]; return this.keys.filter(x => x === k).length; }
  // Too little is left to ever give checkmate: king against king, with at most one bishop or knight,
  // or with bishops that all stand on the same color
  tooFewPieces() {
    let minor = 0, light = 0, dark = 0, knights = 0;
    for (let s = 0; s < 64; s++) { const p = Math.abs(this.board[s]); if (!p || p === KING) continue; if (p === PAWN || p >= ROOK) return false; minor++; if (p === KNIGHT) knights++; else if ((s & 7) + (s >> 3) & 1) light++; else dark++; }
    return minor < 2 || (!knights && !(light && dark));
  }
  // null while the game goes on, otherwise { winner: 1, -1 or 0, why }
  result(moves = this.legalMoves()) {
    if (!moves.length) return this.inCheck() ? { winner: -this.turn, why: 'checkmate' } : { winner: 0, why: 'stalemate' };
    if (this.half >= 100) return { winner: 0, why: '50 moves without a capture or a pawn move' };
    if (this.repeats() >= 3) return { winner: 0, why: 'the same position three times' };
    if (this.tooFewPieces()) return { winner: 0, why: 'too few pieces left for checkmate' };
    return null;
  }

  // The usual way to write a move, such as Nf3, exd5 or O-O
  san(m, moves = this.legalMoves()) {
    const s = from(m), t = to(m), p = Math.abs(this.board[s]);
    let text;
    if (p === KING && Math.abs(t - s) === 2) text = t > s ? 'O-O' : 'O-O-O';
    else {
      const takes = this.board[t] || (p === PAWN && t === this.ep) ? 'x' : '';
      if (p === PAWN) text = (takes ? square(s)[0] : '') + takes + square(t) + (promo(m) ? '=' + LETTERS[promo(m)] : '');
      else {
        const twins = moves.filter(x => x !== m && to(x) === t && Math.abs(this.board[from(x)]) === p);
        const which = !twins.length ? '' : !twins.some(x => (from(x) & 7) === (s & 7)) ? square(s)[0] : !twins.some(x => from(x) >> 3 === s >> 3) ? square(s)[1] : square(s);
        text = LETTERS[p] + which + takes + square(t);
      }
    }
    this.make(m); const check = this.inCheck(), end = !this.legalMoves().length; this.unmake();
    return text + (check ? end ? '#' : '+' : '');
  }
}

// Count every line of play up to a depth. The right counts are known, so this tests the rules
function perft(pos, depth) {
  const moves = pos.legalMoves();
  if (depth === 1) return moves.length;
  let n = 0;
  for (const m of moves) { pos.make(m); n += perft(pos, depth - 1); pos.unmake(); }
  return n;
}
