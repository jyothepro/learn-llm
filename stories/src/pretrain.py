# Stage 1, pretraining: read the training stories and guess the next token, again and again.
import argparse
from common import *
a = argparse.ArgumentParser()
a.add_argument('--d', type=int, default=256); a.add_argument('--layers', type=int, default=6); a.add_argument('--heads', type=int, default=8)
a.add_argument('--context', type=int, default=256); a.add_argument('--batch', type=int, default=32); a.add_argument('--epochs', type=float, default=4)
a.add_argument('--lr', type=float, default=1e-3); a.add_argument('--warmup', type=int, default=200); a.add_argument('--no-attention', action='store_true')
a.add_argument('--out', default='runs/pretrain'); a.add_argument('--seed', type=int, default=1); a.add_argument('--every', type=int, default=250)
a.add_argument('--samples', action='store_true'); a.add_argument('--train', default='train')
A = a.parse_args(); os.makedirs(A.out, exist_ok=True); torch.manual_seed(A.seed); g = torch.Generator().manual_seed(A.seed)
train, test = bins(A.train), bins('test')
m = GPT(d=A.d, layers=A.layers, heads=A.heads, context=A.context, attention=not A.no_attention)
steps = int(A.epochs * len(train) / (A.batch * A.context))
decay = [p for p in m.parameters() if p.dim() >= 2]; keep = [p for p in m.parameters() if p.dim() < 2]
opt = torch.optim.AdamW([{'params': decay, 'weight_decay': 0.1}, {'params': keep, 'weight_decay': 0}], lr=A.lr, betas=(0.9, 0.95))
lr_at = lambda s: A.lr * s / A.warmup if s < A.warmup else A.lr * (0.1 + 0.9 * 0.5 * (1 + math.cos(math.pi * (s - A.warmup) / max(1, steps - A.warmup))))
log = open(f'{A.out}/log.jsonl', 'w'); t0 = time.time(); prompt = TOK.encode('Once upon a time')
print(f'{m.size():,} numbers, {steps} steps of {A.batch * A.context} tokens', flush=True)
def check(s, loss):
    r = {'step': s, 'seen': s * A.batch * A.context, 'train_loss': loss, 'test_loss': test_loss(m, test, A.context), 'minutes': (time.time() - t0) / 60}
    if A.samples and s in (0, 50, 100, 200, 500, 1000, 2000) or A.samples and s == steps:
        r['story'] = TOK.decode(prompt + generate(m, [prompt], 200, 0.8, torch.Generator().manual_seed(3))[0])
        save(m, f'{A.out}/step-{s}.pt')
    log.write(json.dumps(r) + '\n'); log.flush(); print(json.dumps({k: (round(v, 4) if isinstance(v, float) else v) for k, v in r.items() if k != 'story'}), flush=True)
avg = None
for s in range(steps + 1):
    if s % A.every == 0 or s == steps or A.samples and s in (50, 100, 200, 500, 1000, 2000): check(s, avg)
    if s == steps: break
    x, y = batch(train, A.batch, A.context, g)
    for p in opt.param_groups: p['lr'] = lr_at(s)
    with torch.autocast('cpu', dtype=torch.bfloat16):
        logits = m(x)
    loss = F.cross_entropy(logits.float().view(-1, logits.shape[-1]), y.view(-1))
    opt.zero_grad(set_to_none=True); loss.backward(); torch.nn.utils.clip_grad_norm_(m.parameters(), 1.0); opt.step()
    avg = loss.item() if avg is None else 0.98 * avg + 0.02 * loss.item()
save(m, f'{A.out}/final.pt', {'steps': steps})
print('done', (time.time() - t0) / 60, 'minutes', flush=True)
