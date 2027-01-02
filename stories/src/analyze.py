# Works out the numbers for the guide from the real models: one token in full math, similar words,
# loss at each position, and the cost of the 1-byte copy.
import argparse, random
from common import *
import export
a = argparse.ArgumentParser(); a.add_argument('--model', required=True); a.add_argument('--position', nargs='*', default=[]); a.add_argument('--out', required=True)
A = a.parse_args(); torch.manual_seed(0)
m, _ = load(A.model); m.eval(); R = {}
f = lambda v, d=3: f'{v:.{d}f}'.replace('-', '−')

# 1. One token, all the math
TEXT, TARGET = 'Tom had a little dog named Max. Every day, Tom and', ' Max'
ids = TOK.encode(TEXT); tgt = TOK.encode(TARGET); assert len(tgt) == 1, tgt; tgt = tgt[0]
with torch.no_grad():
    n = len(ids); last = n - 1; x = m.tok.weight[ids] + m.pos.weight[:n]
    card = x[last].clone(); tokrow, posrow = m.tok.weight[ids[last]], m.pos.weight[last]
    b0 = m.blocks[0]; mu, sd = card.mean().item(), card.std(unbiased=False).item()
    h0 = b0.ln1(x)
    # run the layers by hand, and keep every head's query, keys, values and shares
    H, hd = m.config['heads'], m.config['d'] // m.config['heads']; keep = []
    for L, b in enumerate(m.blocks):
        h = b.ln1(x); q, k, v = b.qkv(h).view(n, 3, H, hd).permute(1, 2, 0, 3)
        s = (q @ k.transpose(-1, -2)) / math.sqrt(hd); s = s.masked_fill(torch.triu(torch.ones(n, n, dtype=torch.bool), 1), -1e9); w = torch.softmax(s, -1)
        keep.append((q, k, v, s, w)); y = (w @ v).transpose(0, 1).reshape(n, -1)
        x = x + b.out(y); x = x + b.down(F.gelu(b.up(b.ln2(x)), approximate='tanh'))
    logits = m.ln(x) @ m.tok.weight.T; ref = m(torch.tensor([ids]))[0]
    assert torch.allclose(logits, ref, atol=1e-3)
    who = [i for i, t in enumerate(ids) if t == tgt][0]           # the earlier " Max"
    best = max(((L, hh) for L in range(len(m.blocks)) for hh in range(H)), key=lambda p: keep[p[0]][4][p[1], last, who].item())
    L, hh = best; q, k, v, s, w = keep[L]
    qv, sv, wv = q[hh, last], s[hh, last, :n], w[hh, last, :n]
    lg = logits[last]; p = torch.softmax(lg, -1); top = torch.topk(lg, 5)
names = [TOK.tokens[i] for i in ids]; show = lambda t: t.replace(' ', '·').replace('\n', '⏎')
# one plain step on this one example
m2, _ = load(A.model); opt = torch.optim.SGD(m2.parameters(), lr=0.0005)
loss = F.cross_entropy(m2(torch.tensor([ids]))[0, -1:], torch.tensor([tgt])); opt.zero_grad(); loss.backward(); opt.step()
with torch.no_grad(): p2 = torch.softmax(m2(torch.tensor([ids]))[0, -1], -1)[tgt].item()
vals = [v[hh, t, 0].item() for t in range(n)]; terms = sorted(range(n), key=lambda t: -abs(wv[t].item() * vals[t]))[:3]
rest = sum(wv[t].item() * vals[t] for t in range(n) if t not in terms)
W = {'text': TEXT, 'target': TARGET.strip(), 'n': n, 'last': names[last].strip(), 'last_id': ids[last], 'who': names[who].strip(), 'layer': L + 1, 'head': hh + 1, 'sqrt': f(math.sqrt(hd), 2),
     'tokens': ' '.join(f'“{show(t)}” {i}' for t, i in zip(names, ids)),
     'card': ', '.join(f'{f(a)} + {f(b)} = {f(a + b)}' for a, b in zip(tokrow[:3].tolist(), posrow[:3].tolist())) + f', and {m.config["d"] - 3} more',
     'mean': f(mu), 'std': f(sd), 'x0': f(card[0].item()), 'z0': f((card[0].item() - mu) / sd), 'g0': f(b0.ln1.weight[0].item()), 'b0': f(b0.ln1.bias[0].item()), 'n0': f(h0[last, 0].item()),
     'scores': ''.join(f'<div><span>“{show(names[t])}”</span><span>{f(sv[t].item() * math.sqrt(hd), 2)} ÷ {f(math.sqrt(hd), 2)} = {f(sv[t].item(), 2)}</span></div>' for t in range(n)),
     'softmax': f'e<sup>{f(sv[who].item(), 2)}</sup> ÷ (e<sup>{f(sv[0].item(), 2)}</sup> + … + e<sup>{f(sv[last].item(), 2)}</sup>, all {n} of them) = {f(math.exp(sv[who].item()), 2)} ÷ {f(torch.exp(sv).sum().item(), 2)} = {f(wv[who].item(), 3)}',
     'share': f'{100 * wv[who].item():.0f}%',
     'mix': ' + '.join(f'{f(wv[t].item())} × {f(vals[t])} (“{show(names[t])}”)' for t in terms) + f' + {f(rest)} (the other {n - 3}) = {f(sum(wv[t].item() * vals[t] for t in range(n)))}',
     'top': ''.join(f'<div><span>“{show(TOK.tokens[i])}”</span><span>{f(val, 2)}</span></div>' for val, i in zip(top.values.tolist(), top.indices.tolist())),
     'logit': f(lg[tgt].item(), 2), 'exp': f(math.exp(lg[tgt].item()), 1), 'total': f(torch.exp(lg).sum().item(), 1), 'p': f(p[tgt].item(), 4), 'pp': f'{100 * p[tgt].item():.1f}%',
     'loss': f(-math.log(p[tgt].item()), 2), 'push': f(p[tgt].item() - 1, 4), 'rate': 0.0005, 'after': f'{100 * p2:.1f}%', 'loss_after': f(-math.log(p2), 2)}
R['worked'] = W

# 2. Similar words, by the cosine of their token cards
E_ = F.normalize(m.tok.weight.detach(), dim=1)
def near(word):
    i = TOK.encode(' ' + word); assert len(i) == 1, word; c = E_ @ E_[i[0]]; c[i[0]] = -1; t = torch.topk(c, 4)
    return [word, [[TOK.tokens[j].strip(), round(v, 2)] for v, j in zip(t.values.tolist(), t.indices.tolist())]]
R['neighbors'] = [near(w) for w in ['dog', 'happy', 'red', 'ran', 'mom', 'apple']]

# 3. Loss at each position, averaged over the test stories (windows that start at the beginning of a story)
test = bins('test'); starts = [0] + [i + 1 for i in (test == TOK.end).nonzero()[:, 0].tolist()[:-1]]
def by_position(path):
    mm, _ = load(path); mm.eval(); T = mm.context; tot = torch.zeros(256); cnt = torch.zeros(256)
    good = [s for s in starts if s + 257 < len(test)][:600]
    with torch.no_grad():
        for i in range(0, len(good), 50):
            for s in good[i:i + 50]:
                seq = test[s:s + 257]; xx, yy = seq[:-1], seq[1:]
                if T < 256:   # a model with a short context reads the text in a sliding window
                    l = torch.zeros(256)
                    for pos in range(256):
                        a0 = max(0, pos - T + 1); lg_ = mm(xx[a0:pos + 1][None])[0, -1]; l[pos] = F.cross_entropy(lg_[None], yy[pos:pos + 1])
                else:
                    l = F.cross_entropy(mm(xx[None])[0], yy, reduction='none')
                tot += l; cnt += 1
    return (tot / cnt).tolist()
R['position'] = {}
for spec in A.position:
    name, path = spec.split('=', 1); R['position'][name] = by_position(path); print('position', name, flush=True)

# 4. The 1-byte copy: test loss with every weight table rounded the way the page rounds it
info, data = export.pack(A.model); mq, _ = load(A.model); sd_ = mq.state_dict(); buf = memoryview(data)
import numpy as np
for name, kind, shape, at in info['tensors']:
    if kind == 's': sc = np.frombuffer(buf[at:at + 4 * shape[0]], dtype=np.float32)
    if kind == 'q':
        q = np.frombuffer(buf[at:at + int(np.prod(shape))], dtype=np.int8).reshape(shape).astype(np.float32); sd_[name].copy_(torch.from_numpy(q * sc[:, None]))
mq.load_state_dict(sd_); R['quant'] = {'full': test_loss(m, test), 'small': test_loss(mq, test)}
json.dump(R, open(A.out, 'w'), indent=1); print(json.dumps(R['worked'], indent=0)[:1500]); print(R['neighbors'], R['quant'])
