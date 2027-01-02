# Stage 3, reinforcement learning with GRPO: it writes 8 stories for the same words, each one gets a score,
# and it is pushed toward the stories that scored above the average of their group.
import argparse, random
from common import *
from tasks import prompt, random_words, score
a = argparse.ArgumentParser(); a.add_argument('--start', default='runs/finetune/final.pt'); a.add_argument('--out', default='runs/practice')
a.add_argument('--steps', type=int, default=300); a.add_argument('--prompts', type=int, default=16); a.add_argument('--group', type=int, default=8)
a.add_argument('--lr', type=float, default=5e-5); a.add_argument('--kl', type=float, default=0.05); a.add_argument('--every', type=int, default=50)
a.add_argument('--std', action='store_true', help='also divide by the spread of the group, as in the GRPO paper')
A = a.parse_args(); os.makedirs(A.out, exist_ok=True); torch.manual_seed(3); rng = random.Random(3); g = torch.Generator().manual_seed(3)
m, _ = load(os.path.join(ROOT, A.start) if not os.path.isabs(A.start) else A.start)
ref, _ = load(os.path.join(ROOT, A.start) if not os.path.isabs(A.start) else A.start); ref.eval()
for p in ref.parameters(): p.requires_grad_(False)
opt = torch.optim.AdamW(m.parameters(), lr=A.lr, betas=(0.9, 0.95), weight_decay=0.0)
T, P = m.context, 10; log = open(f'{A.out}/log.jsonl', 'w'); games = open(f'{A.out}/stories.jsonl', 'w'); t0 = time.time()

def token_logp(model, x, y):
    with torch.autocast('cpu', dtype=torch.bfloat16): logits = model(x)
    return torch.log_softmax(logits.float(), -1).gather(-1, y[..., None])[..., 0]

for s in range(A.steps + 1):
    if s % A.every == 0: save(m, f'{A.out}/step-{s}.pt')
    if s == A.steps: break
    asks = [random_words(rng) for _ in range(A.prompts)]
    rows = [prompt(w) for w in asks for _ in range(A.group)]
    stories = generate_batch(m, rows, T - P, 1.0, g)                       # 1. try: 8 stories for each set of words
    scores = [score(x, asks[i // A.group]) for i, x in enumerate(stories)]  # 2. judge: a score for each story
    r = torch.tensor([x['reward'] for x in scores]).view(A.prompts, A.group)
    adv = r - r.mean(1, keepdim=True)                                       # 3. compare: above or below the group's average
    if A.std: adv = adv / (r.std(1, keepdim=True) + 1e-4)
    adv = adv.view(-1)
    L = max(len(x) for x in stories) + P - 1
    x = torch.full((len(rows), L), TOK.end); y = torch.full((len(rows), L), TOK.end); mask = torch.zeros(len(rows), L)
    for j, (p, ids) in enumerate(zip(rows, stories)):
        seq = p + ids; x[j, :len(seq) - 1] = torch.tensor(seq[:-1]); y[j, :len(seq) - 1] = torch.tensor(seq[1:]); mask[j, P - 1:len(seq) - 1] = 1
    lp = token_logp(m, x, y)
    with torch.no_grad(): lr_ = token_logp(ref, x, y)
    d = lr_ - lp; kl = (torch.exp(d) - d - 1) * mask                        # how far it has moved from where it started (the leash)
    tokens = mask.sum()
    loss = (-(adv[:, None] * lp * mask).sum() + A.kl * kl.sum()) / tokens
    opt.zero_grad(set_to_none=True); loss.backward(); torch.nn.utils.clip_grad_norm_(m.parameters(), 1.0); opt.step()
    rec = {'step': s, 'reward': r.mean().item(), 'all_three': sum(x['used'] == 3 for x in scores) / len(scores), 'finished': sum(x['finished'] for x in scores) / len(scores),
           'length': sum(x['length'] for x in scores) / len(scores), 'kl': (kl.sum() / tokens).item(), 'same_score_groups': int((r.std(1) == 0).sum()), 'minutes': (time.time() - t0) / 60}
    log.write(json.dumps(rec) + '\n'); log.flush()
    if s % 10 == 0:
        print(json.dumps({k: round(v, 4) if isinstance(v, float) else v for k, v in rec.items()}), flush=True)
        games.write(json.dumps({'step': s, 'words': asks[0], 'stories': [{'text': scores[i]['text'], 'reward': scores[i]['reward'], 'used': scores[i]['used'], 'push': adv[i].item()} for i in range(A.group)]}) + '\n'); games.flush()
save(m, f'{A.out}/final.pt', {'steps': A.steps})
print('done', (time.time() - t0) / 60, 'minutes', flush=True)
