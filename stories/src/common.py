import json, math, os, sys, time, numpy as np, torch, torch.nn.functional as F
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
from model import GPT
from tokenizer import Tokenizer
ROOT = os.path.dirname(HERE)
TOK = Tokenizer(os.path.join(ROOT, 'data', 'tokenizer.json'))
def bins(part): return torch.from_numpy(np.fromfile(os.path.join(ROOT, 'data', part + '.bin'), dtype=np.uint16).astype(np.int64))

def batch(data, B, T, g):
    i = torch.randint(0, len(data) - T - 1, (B,), generator=g)
    x = torch.stack([data[j:j + T] for j in i]); y = torch.stack([data[j + 1:j + T + 1] for j in i]); return x, y

@torch.no_grad()
def test_loss(m, data, T=256, n=None):
    """Average loss per token on the test stories, over every token once (no dice)."""
    m.eval(); total, count = 0.0, 0; step = T * 16
    stop = len(data) - T - 1 if n is None else min(n, len(data) - T - 1)
    for a in range(0, stop, step):
        idx = torch.arange(a, min(a + step, stop), T)
        x = torch.stack([data[j:j + T] for j in idx]); y = torch.stack([data[j + 1:j + T + 1] for j in idx])
        with torch.autocast('cpu', dtype=torch.bfloat16):
            logits = m(x)
        total += F.cross_entropy(logits.float().view(-1, logits.shape[-1]), y.view(-1), reduction='sum').item(); count += y.numel()
    m.train(); return total / count

@torch.no_grad()
def generate(m, prompts, n=300, temp=0.8, g=None, stop_at_end=True):
    """Writes on from each prompt, one token at a time. Returns the new tokens for each prompt."""
    m.eval(); out = []
    for p in prompts:
        ids = list(p); caches = [{} for _ in m.blocks]; new = []
        x = torch.tensor([ids[-m.context:]])
        logits = m(x, 0, caches)[0, -1]; pos = x.shape[1]
        for _ in range(n):
            if pos >= m.context: break
            probs = torch.softmax(logits.float() / temp, -1)
            t = torch.multinomial(probs, 1, generator=g).item(); new.append(t)
            if stop_at_end and t == TOK.end: break
            logits = m(torch.tensor([[t]]), pos, caches)[0, -1]; pos += 1
        out.append(new)
    m.train(); return out

@torch.no_grad()
def generate_batch(m, prompts, n=300, temp=1.0, g=None):
    """The same, for many prompts of the same length at once (much faster). Stops each one at the end token."""
    m.eval(); B = len(prompts); x = torch.tensor(prompts); caches = [{} for _ in m.blocks]
    logits = m(x, 0, caches)[:, -1]; pos = x.shape[1]; new = torch.full((B, n), TOK.end); done = torch.zeros(B, dtype=torch.bool)
    for i in range(n):
        if pos >= m.context: break
        t = torch.multinomial(torch.softmax(logits.float() / temp, -1), 1, generator=g)[:, 0]
        t = torch.where(done, torch.full_like(t, TOK.end), t); new[:, i] = t; done |= t == TOK.end
        if done.all(): break
        logits = m(t[:, None], pos, caches)[:, -1]; pos += 1
    m.train(); return [row[:(row == TOK.end).nonzero()[0].item() + 1].tolist() if (row == TOK.end).any() else row.tolist() for row in new]

def save(m, path, extra=None):
    torch.save({'config': m.config, 'weights': m.state_dict(), **(extra or {})}, path)
def load(path):
    d = torch.load(path, weights_only=False); m = GPT(**d['config']); m.load_state_dict(d['weights']); return m, d
