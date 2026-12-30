// Quantization: the web page keeps each weight as a whole number from -127 to 127, so a model is 4 times smaller to download.
// Each row of weights also keeps one size, which turns its whole numbers back into real ones. Biases stay as they are
function shrink(net) {
  const out = [];
  for (const { name, rows, cols } of parts(net.hidden)) {
    const w = net[name];
    if (rows === 1 && name !== 'score_weights') { out.push(new Uint8Array(w.slice().buffer)); continue; }
    const sizes = new Float32Array(rows), whole = new Int8Array(rows * cols);
    for (let r = 0; r < rows; r++) { let top = 0; for (let c = 0; c < cols; c++) top = Math.max(top, Math.abs(w[r * cols + c])); sizes[r] = top / 127; for (let c = 0; c < cols; c++) whole[r * cols + c] = top ? Math.round(w[r * cols + c] / sizes[r]) : 0; }
    out.push(new Uint8Array(sizes.buffer), new Uint8Array(whole.buffer));
  }
  const all = new Uint8Array(out.reduce((n, a) => n + a.length, 0)); let at = 0;
  for (const a of out) { all.set(a, at); at += a.length; }
  return all;
}
function grow(bytes, hidden) {
  const net = makeNet(hidden); let at = 0;
  const floats = n => { const f = new Float32Array(bytes.slice(at, at + 4 * n).buffer); at += 4 * n; return f; };
  for (const { name, rows, cols } of parts(hidden)) {
    if (rows === 1 && name !== 'score_weights') { net[name].set(floats(cols)); continue; }
    const sizes = floats(rows), whole = new Int8Array(bytes.slice(at, at + rows * cols).buffer); at += rows * cols;
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) net[name][r * cols + c] = whole[r * cols + c] * sizes[r];
  }
  return net;
}
