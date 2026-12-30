// A chess board you can play on. Our own simple pieces, drawn as shapes.
const SHAPES = {
  1: '<circle cx="50" cy="31" r="14"/><path d="M39 45h22l-3 7c1 12 6 18 13 24H29c7-6 12-12 13-24z"/>',
  2: '<path d="M32 76c-1-17 12-23 15-34-6 1-9 7-16 8-6 1-9-5-7-9 4-7 11-9 14-18l4-10 8 8c19 3 28 19 27 38-.4 7-1 12 0 17z"/><circle class="cut" cx="43" cy="33" r="3.2"/>',
  3: '<circle cx="50" cy="14" r="6"/><path d="M50 19c14 10 20 20 18 29-1 5-5 8-9 10 1 8 5 13 11 18H30c6-5 10-10 11-18-4-2-8-5-9-10-2-9 4-19 18-29z"/><path class="line" d="M50 29v16M42 37h16"/>',
  4: '<path d="M27 16h11v8h7v-8h10v8h7v-8h11v20l-9 7 2 24 6 9H28l6-9 2-24-9-7z"/>',
  5: '<path d="M30 76l3-13-15-35 17 14 4-25 11 23 11-23 4 25 17-14-15 35 3 13z"/><circle cx="18" cy="25" r="5"/><circle cx="39" cy="14" r="5"/><circle cx="61" cy="14" r="5"/><circle cx="82" cy="25" r="5"/>',
  6: '<path d="M46 6h8v7h7v8h-7v8h-8v-8h-7v-8h7z"/><path d="M50 32c7-9 27-9 28 7 .5 10-10 16-12 24l3 13H31l3-13c-2-8-12.500-14-12-24 1-16 21-16 28-7z"/><path class="line" d="M50 38v22"/>',
};
const BASE = '<path d="M26 78h48c3 0 5 2 5 5v6H21v-6c0-3 2-5 5-5z"/>';
const NAMES = ['', 'pawn', 'knight', 'bishop', 'rook', 'queen', 'king'];
const pieceName = p => (p > 0 ? 'white ' : 'black ') + NAMES[Math.abs(p)];
const piece = p => p ? `<svg class="pc ${p > 0 ? 'w' : 'b'}" viewBox="0 0 100 96" aria-hidden="true">${SHAPES[Math.abs(p)]}${BASE}</svg>` : '';

// A still picture of a position. marks: { square: 'class' }, notes: { square: 'text' }
function boardPicture(pos, { side = 1, marks = {}, notes = {}, label = 'Chess position' } = {}) {
  let html = '';
  for (let i = 0; i < 64; i++) { const s = side > 0 ? i ^ 56 : i ^ 7; html += `<span class="sq ${(s & 7) + (s >> 3) & 1 ? 'l' : 'd'} ${marks[s] || ''}">${piece(pos.board[s])}${notes[s] !== undefined ? `<em>${notes[s]}</em>` : ''}</span>`; }
  return `<div class="cb still" role="img" aria-label="${label}">${html}</div>`;
}

// A board to play on. onMove(move) is called after a legal move by a person
class Board {
  constructor(el, { side = 1, onMove = null, can = () => true } = {}) {
    Object.assign(this, { el, side, onMove, can, pos: new Position(), chosen: -1, marks: {}, notes: {}, last: null });
    el.classList.add('cb');
    el.addEventListener('click', e => { const b = e.target.closest('[data-s]'); if (b) this.tap(+b.dataset.s); });
    el.addEventListener('keydown', e => {
      const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -8, ArrowDown: 8 }[e.key], b = e.target.closest('[data-s]');
      if (!step || !b) return; e.preventDefault();
      const all = [...el.querySelectorAll('.sq')], i = all.indexOf(b), n = i + step;
      if (n >= 0 && n < 64 && !(Math.abs(step) === 1 && i >> 3 !== n >> 3)) { all[i].tabIndex = -1; all[n].tabIndex = 0; all[n].focus(); this.focus = +all[n].dataset.s; }
    });
    this.draw();
  }
  set(pos, last = null) { this.pos = pos; this.last = last; this.chosen = -1; this.asking = null; this.draw(); }
  tap(s) {
    if (!this.onMove || !this.can() || this.pos.result()) return;
    this.focus = s;
    const p = this.pos.board[s] * this.pos.turn;
    if (this.chosen >= 0) {
      const fits = this.pos.legalMoves().filter(m => from(m) === this.chosen && to(m) === s);
      if (fits.length > 1) { this.asking = fits; this.chosen = -1; return this.draw(); }      // a pawn at the end: which piece?
      if (fits.length) { this.chosen = -1; return this.onMove(fits[0]); }
    }
    this.chosen = p > 0 && this.chosen !== s ? s : -1;
    this.draw();
  }
  draw() {
    const { pos, side, el } = this, goals = this.chosen < 0 ? [] : pos.legalMoves().filter(m => from(m) === this.chosen).map(to), check = pos.inCheck() ? pos.kings[pos.turn > 0 ? 0 : 1] : -1, hadFocus = el.contains(document.activeElement);
    let html = '';
    const home = this.focus ?? (side > 0 ? 56 : 7);
    for (let i = 0; i < 64; i++) {
      const s = side > 0 ? i ^ 56 : i ^ 7, p = pos.board[s], c = ['sq', (s & 7) + (s >> 3) & 1 ? 'l' : 'd'];
      if (this.last && (s === from(this.last) || s === to(this.last))) c.push('last');
      if (s === this.chosen) c.push('chosen'); if (goals.includes(s)) c.push(p ? 'take' : 'goal'); if (s === check) c.push('check'); if (this.marks[s]) c.push(this.marks[s]);
      html += `<button type="button" class="${c.join(' ')}" data-s="${s}" tabindex="${s === home ? 0 : -1}" aria-label="${square(s)}${p ? ', ' + pieceName(p) : ''}${goals.includes(s) ? ', can move here' : ''}">${piece(p)}${this.notes[s] !== undefined ? `<em>${this.notes[s]}</em>` : ''}${i % 8 === 0 ? `<i class="r">${(s >> 3) + 1}</i>` : ''}${i > 55 ? `<i class="f">${'abcdefgh'[s & 7]}</i>` : ''}</button>`;
    }
    if (this.asking) html += `<div class="pick" role="dialog" aria-label="Choose a piece">${this.asking.map((m, i) => `<button type="button" data-p="${i}" aria-label="${NAMES[promo(m)]}">${piece(promo(m) * pos.turn)}</button>`).join('')}</div>`;
    el.innerHTML = html;
    el.querySelectorAll('[data-p]').forEach(b => b.onclick = e => { e.stopPropagation(); const m = this.asking[+b.dataset.p]; this.asking = null; this.onMove(m); });
    if (hadFocus) (el.querySelector('[data-p]') || el.querySelector(`[data-s="${home}"]`))?.focus({ preventScroll: true });
  }
}
