// The story writer in plain JavaScript: the same sums as src/model.py, one token at a time.
// Weights come rounded to 1 byte each (int8) with one scale per row.
const STORY = (() => {
  const b64 = s => { const t = atob(s), a = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) a[i] = t.charCodeAt(i); return a.buffer; };
  function open(file) {
    const buf = typeof file.data === 'string' ? b64(file.data) : file.data, W = {}, c = file.info.config;
    for (const [name, kind, shape, at] of file.info.tensors) {
      const n = shape.reduce((a, b) => a * b, 1), w = W[name] = W[name] || { shape };
      if (kind === 'f') w.f = new Float32Array(buf, at, n); else if (kind === 's') w.s = new Float32Array(buf, at, shape[0]); else w.q = new Int8Array(buf, at, n);
    }
    return { c, W };
  }
  // y = W x + b, for a weight table of shape [out, in]
  function linear(w, b, x, out = new Float32Array(w.shape[0])) {
    const [O, I] = w.shape, q = w.q, s = w.s;
    for (let o = 0; o < O; o++) { let t = 0, r = o * I; for (let i = 0; i < I; i++) t += q[r + i] * x[i]; out[o] = t * s[o] + (b ? b.f[o] : 0); }
    return out;
  }
  function norm(x, g, b) {
    let m = 0, v = 0; const n = x.length, y = new Float32Array(n);
    for (let i = 0; i < n; i++) m += x[i]; m /= n; for (let i = 0; i < n; i++) v += (x[i] - m) ** 2; v /= n;
    const r = 1 / Math.sqrt(v + 1e-5); for (let i = 0; i < n; i++) y[i] = (x[i] - m) * r * g.f[i] + b.f[i]; return y;
  }
  const gelu = x => 0.5 * x * (1 + Math.tanh(0.7978845608028654 * (x + 0.044715 * x * x * x)));
  class Model {
    constructor(file) { Object.assign(this, open(file)); this.reset(); }
    reset() { this.cache = Array.from({ length: this.c.layers }, () => ({ k: [], v: [] })); this.pos = 0; this.attn = []; }
    row(w, i) { const D = w.shape[1], out = new Float32Array(D); for (let j = 0; j < D; j++) out[j] = w.q[i * D + j] * w.s[i]; return out; }
    // Feed one token. Returns the raw score (logit) of every possible next token.
    step(id, keep = false) {
      const { c, W } = this, D = c.d, H = c.heads, hd = D / H, p = this.pos++;
      if (p >= c.context) throw new Error('The story is too long for this model: it can only look back ' + c.context + ' tokens.');
      const x = this.row(W['tok.weight'], id), pe = this.row(W['pos.weight'], p); for (let i = 0; i < D; i++) x[i] += pe[i];
      const seen = [];
      for (let l = 0; l < c.layers; l++) {
        const P = `blocks.${l}.`, cache = this.cache[l];
        const h = norm(x, W[P + 'ln1.weight'], W[P + 'ln1.bias']), qkv = linear(W[P + 'qkv.weight'], W[P + 'qkv.bias'], h);
        cache.k.push(qkv.slice(D, 2 * D)); cache.v.push(qkv.slice(2 * D, 3 * D));
        const y = new Float32Array(D), heads = [];
        if (c.attention !== false) for (let hh = 0; hh < H; hh++) {
          const o = hh * hd, sc = new Float32Array(p + 1); let mx = -1e9;
          for (let t = 0; t <= p; t++) { let s = 0; const k = cache.k[t]; for (let j = 0; j < hd; j++) s += qkv[o + j] * k[o + j]; sc[t] = s / Math.sqrt(hd); if (sc[t] > mx) mx = sc[t]; }
          let sum = 0; for (let t = 0; t <= p; t++) { sc[t] = Math.exp(sc[t] - mx); sum += sc[t]; }
          for (let t = 0; t <= p; t++) { sc[t] /= sum; const v = cache.v[t]; for (let j = 0; j < hd; j++) y[o + j] += sc[t] * v[o + j]; }
          if (keep) heads.push(sc);
        }
        if (keep) seen.push(heads);
        const a = linear(W[P + 'out.weight'], W[P + 'out.bias'], y); for (let i = 0; i < D; i++) x[i] += a[i];
        const u = linear(W[P + 'up.weight'], W[P + 'up.bias'], norm(x, W[P + 'ln2.weight'], W[P + 'ln2.bias'])); for (let i = 0; i < u.length; i++) u[i] = gelu(u[i]);
        const f = linear(W[P + 'down.weight'], W[P + 'down.bias'], u); for (let i = 0; i < D; i++) x[i] += f[i];
      }
      if (keep) this.attn.push(seen);
      return linear(W['tok.weight'], null, norm(x, W['ln.weight'], W['ln.bias']));
    }
  }
  function chances(logits, temp = 1) {
    const p = new Float32Array(logits.length); let mx = -1e9, s = 0;
    for (const v of logits) if (v > mx) mx = v;
    for (let i = 0; i < p.length; i++) { p[i] = Math.exp((logits[i] - mx) / temp); s += p[i]; }
    for (let i = 0; i < p.length; i++) p[i] /= s; return p;
  }
  function pick(p, rand = Math.random) { let r = rand(), i = 0; for (; i < p.length - 1; i++) { r -= p[i]; if (r <= 0) break; } return i; }
  return { Model, chances, pick };
})();
// Byte pair encoding, the same as src/tokenizer.py
const TOKENIZER = (() => {
  const SPLIT = /'s|'t|'re|'ve|'m|'ll|'d| ?[A-Za-z]+| ?[0-9]+| ?[^\sA-Za-z0-9]+|\n/g;
  function make(d) {
    const id = new Map(d.tokens.map((t, i) => [t, i])), rank = new Map(d.merges.map((m, i) => [m[0] + '\u0000' + m[1], i])), cache = new Map(), END = id.get('<|end|>');
    function piece(w) {
      if (cache.has(w)) return cache.get(w);
      let s = [...w];
      while (s.length > 1) {
        let best = -1, br = Infinity;
        for (let i = 0; i < s.length - 1; i++) { const r = rank.get(s[i] + '\u0000' + s[i + 1]); if (r !== undefined && r < br) { br = r; best = i; } }
        if (best < 0) break; s.splice(best, 2, s[best] + s[best + 1]);
      }
      const ids = s.map(t => id.get(t) ?? id.get('?')); cache.set(w, ids); return ids;
    }
    const clean = t => t.replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"').replace(/[^\x20-\x7e\n]/g, '');
    return { END, tokens: d.tokens, pieces: t => clean(t).match(SPLIT) || [], encode: t => (clean(t).match(SPLIT) || []).flatMap(piece), decode: ids => ids.filter(i => i !== END).map(i => d.tokens[i]).join('') };
  }
  return { make };
})();
if (typeof module !== 'undefined') module.exports = { STORY, TOKENIZER };
