# Stage 2, supervised fine-tuning: show it stories that start with "Words: a, b, c", so it learns to use the words.
# The loss only counts the story tokens, not the prompt: it should learn to write, not to write prompts.
import argparse, random
from common import *
from tasks import pick_from, prompt
a = argparse.ArgumentParser(); a.add_argument('--start', default='runs/pretrain/final.pt'); a.add_argument('--out', default='runs/finetune')
a.add_argument('--lr', type=float, default=3e-4); a.add_argument('--epochs', type=float, default=1); a.add_argument('--batch', type=int, default=32); a.add_argument('--limit', type=int, default=0)
A = a.parse_args(); os.makedirs(A.out, exist_ok=True); torch.manual_seed(2); rng = random.Random(2)
m, _ = load(A.start); T = m.context
stories = json.load(open(os.path.join(ROOT, 'data', 'stories.json')))['train']
examples = []
for s in stories:
    w = pick_from(s, rng); ids = TOK.encode(s) + [TOK.end]
    if w and len(ids) + 10 <= T: examples.append((prompt(w), ids))
if A.limit: examples = examples[:A.limit]
print(len(examples), 'examples from', len(stories), 'stories', flush=True)
steps = int(A.epochs * len(examples) / A.batch)
decay = [p for p in m.parameters() if p.dim() >= 2]; keep = [p for p in m.parameters() if p.dim() < 2]
opt = torch.optim.AdamW([{'params': decay, 'weight_decay': 0.1}, {'params': keep, 'weight_decay': 0}], lr=A.lr, betas=(0.9, 0.95))
log = open(f'{A.out}/log.jsonl', 'w'); t0 = time.time(); order = list(range(len(examples))); rng.shuffle(order); avg = None
for s in range(steps):
    rows = [examples[order[(s * A.batch + j) % len(examples)]] for j in range(A.batch)]
    L = max(len(p) + len(x) for p, x in rows) - 1
    x = torch.full((A.batch, L), TOK.end); y = torch.full((A.batch, L), -100)       # -100 means "do not count this one"
    for j, (p, ids) in enumerate(rows):
        seq = p + ids; x[j, :len(seq) - 1] = torch.tensor(seq[:-1]); y[j, len(p) - 1:len(seq) - 1] = torch.tensor(ids)
    for g in opt.param_groups: g['lr'] = A.lr * (0.1 + 0.9 * 0.5 * (1 + math.cos(math.pi * s / steps)))
    with torch.autocast('cpu', dtype=torch.bfloat16): logits = m(x)
    loss = F.cross_entropy(logits.float().reshape(-1, logits.shape[-1]), y.reshape(-1), ignore_index=-100)
    opt.zero_grad(set_to_none=True); loss.backward(); torch.nn.utils.clip_grad_norm_(m.parameters(), 1.0); opt.step()
    avg = loss.item() if avg is None else 0.98 * avg + 0.02 * loss.item()
    if s % 100 == 0 or s == steps - 1:
        r = {'step': s, 'loss': avg, 'minutes': (time.time() - t0) / 60}; log.write(json.dumps(r) + '\n'); log.flush(); print(r, flush=True)
save(m, f'{A.out}/final.pt', {'steps': steps, 'examples': len(examples)})
print('done', (time.time() - t0) / 60, 'minutes', flush=True)
