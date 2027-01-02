# A fair test (add :32 to a path to let that model see only the last 32 tokens)
# A fair test of how far back the model should look: both models are scored on the same tokens
# (positions 33 to 256 of each test window). The model with 256 tokens of context sees everything before
# the token in its window; the one with 32 sees only the 31 tokens just before it.
import sys
from common import *
test = bins('test'); T = 256
def score(path):
    path, _, cut = path.partition(':'); m, _ = load(path); m.eval(); C = int(cut) if cut else m.context; total = count = 0
    with torch.no_grad():
        for a in range(0, len(test) - T - 1, T * 8):
            xs = [test[b:b + T] for b in range(a, min(a + T * 8, len(test) - T - 1), T)]; ys = [test[b + 1:b + T + 1] for b in range(a, min(a + T * 8, len(test) - T - 1), T)]
            x, y = torch.stack(xs), torch.stack(ys)
            if C >= T:
                lg = m(x)[:, 32:]; total += F.cross_entropy(lg.reshape(-1, lg.shape[-1]), y[:, 32:].reshape(-1), reduction='sum').item(); count += y[:, 32:].numel()
            else:
                for p in range(32, T):
                    lg = m(x[:, max(0, p - C + 1):p + 1])[:, -1]; total += F.cross_entropy(lg, y[:, p], reduction='sum').item(); count += len(y)
    return total / count
out = {p: score(p) for p in sys.argv[2:]}; json.dump(out, open(sys.argv[1], 'w'), indent=1); print(out)
