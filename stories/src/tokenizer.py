# Byte pair encoding (BPE), written out in full so that every step can be followed.
# Start with single letters. Again and again, find the pair of neighbours that appears most often
# and glue it into one new token. Stop when there are VOCAB tokens.
import collections, json, re, sys, time
SPLIT = re.compile(r"'s|'t|'re|'ve|'m|'ll|'d| ?[A-Za-z]+| ?[0-9]+| ?[^\sA-Za-z0-9]+|\n")
END = '<|end|>'
LETTERS = [chr(i) for i in range(32, 127)] + ['\n']     # 95 printable letters and signs, and a new line

def pieces(text): return SPLIT.findall(text)

def train(texts, vocab):
    words = collections.Counter(p for t in texts for p in pieces(t))
    split = {w: tuple(w) for w in words}
    tokens = LETTERS + [END]
    merges, log = [], []
    pairs = collections.Counter()
    where = collections.defaultdict(set)
    for w, n in words.items():
        s = split[w]
        for a, b in zip(s, s[1:]): pairs[a, b] += n; where[a, b].add(w)
    while len(tokens) < vocab:
        (a, b), n = max(pairs.items(), key=lambda x: (x[1], x[0]))
        new = a + b; merges.append((a, b)); tokens.append(new)
        if len(merges) <= 30 or len(merges) % 500 == 0: log.append([len(merges), a, b, n])
        for w in list(where[a, b]):
            s, c = split[w], words[w]
            for x, y in zip(s, s[1:]): pairs[x, y] -= c
            out, i = [], 0
            while i < len(s):
                if i + 1 < len(s) and s[i] == a and s[i + 1] == b: out.append(new); i += 2
                else: out.append(s[i]); i += 1
            s = split[w] = tuple(out)
            for x, y in zip(s, s[1:]): pairs[x, y] += c; where[x, y].add(w)
        del pairs[a, b]; where.pop((a, b), None)
    return {'tokens': tokens, 'merges': merges, 'log': log, 'words': len(words)}

class Tokenizer:
    def __init__(self, path):
        d = json.load(open(path)); self.tokens = d['tokens']; self.id = {t: i for i, t in enumerate(self.tokens)}
        self.rank = {tuple(m): i for i, m in enumerate(d['merges'])}; self.cache = {}; self.end = self.id[END]
    def piece(self, w):
        if w in self.cache: return self.cache[w]
        s = list(w)
        while len(s) > 1:
            best = min(range(len(s) - 1), key=lambda i: self.rank.get((s[i], s[i + 1]), 1e9))
            if (s[best], s[best + 1]) not in self.rank: break
            s[best:best + 2] = [s[best] + s[best + 1]]
        ids = [self.id[t] for t in s]; self.cache[w] = ids; return ids
    def encode(self, text): return [i for p in pieces(text) for i in self.piece(p)]
    def decode(self, ids): return ''.join(self.tokens[i] for i in ids if i != self.end)

if __name__ == '__main__':
    stories, vocab, out = json.load(open(sys.argv[1]))['train'], int(sys.argv[2]), sys.argv[3]
    t = time.time(); d = train(stories, vocab); json.dump(d, open(out, 'w'))
    print(f'{vocab} tokens from {d["words"]} different words in {time.time() - t:.0f} s')
