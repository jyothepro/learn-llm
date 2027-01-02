# Measures a model: test loss, and how well it writes stories for "Words:" prompts it has never seen.
import argparse, random, re
from common import *
from tasks import pick_from, prompt, random_words, score, repeats
a = argparse.ArgumentParser(); a.add_argument('models', nargs='+'); a.add_argument('--n', type=int, default=300); a.add_argument('--temp', type=float, default=0.8)
a.add_argument('--out', default=None); a.add_argument('--seed', type=int, default=11)
A = a.parse_args(); test = json.load(open(os.path.join(ROOT, 'data', 'stories.json')))['test']; rng = random.Random(5)
sets = {'test stories': [w for w in (pick_from(s, rng) for s in test) if w][:A.n], 'random words': [random_words(rng) for _ in range(A.n)]}
results = {}
for path in A.models:
    m, _ = load(path); r = {'test_loss': test_loss(m, bins('test'))}; g = torch.Generator().manual_seed(A.seed)
    for name, asks in sets.items():
        outs = []
        for i in range(0, len(asks), 50):
            ids = generate_batch(m, [prompt(w) for w in asks[i:i + 50]], m.context - 10, A.temp, g)
            outs += [score(x, w) | {'words': w} for x, w in zip(ids, asks[i:i + 50])]
        n = len(outs)
        r[name] = {'all_three': sum(o['used'] == 3 for o in outs) / n, 'words_used': sum(o['used'] for o in outs) / (3 * n), 'finished': sum(o['finished'] for o in outs) / n,
                   'reward': sum(o['reward'] for o in outs) / n, 'length': sum(o['length'] for o in outs) / n, 'repeats': sum(repeats(o['text']) for o in outs) / n, 'mentions': sum(sum(len(re.findall(r'\b' + w + r'\b', o['text'].lower())) for w in o['words']) for o in outs) / max(1, sum(o['used'] for o in outs)),
                   'examples': [{'words': o['words'], 'text': o['text'], 'used': o['used'], 'finished': o['finished']} for o in outs[:8]]}
    results[path] = r
    print(path, json.dumps({k: (round(v, 4) if isinstance(v, float) else {kk: round(vv, 3) for kk, vv in v.items() if kk != 'examples'}) for k, v in r.items()}), flush=True)
if A.out: json.dump(results, open(A.out, 'w'), indent=1)
