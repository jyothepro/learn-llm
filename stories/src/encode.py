# Turns every story into token numbers, with the end token after each story.
import json, sys, numpy as np
sys.path.insert(0, __file__.rsplit('/', 1)[0]); from tokenizer import Tokenizer
t = Tokenizer(sys.argv[2]); d = json.load(open(sys.argv[1]))
for part in ('train', 'test'):
    ids = [i for s in d[part] for i in t.encode(s) + [t.end]]
    np.array(ids, dtype=np.uint16).tofile(f'{sys.argv[3]}/{part}.bin')
    chars = sum(len(s) for s in d[part]); print(part, len(d[part]), 'stories', chars, 'letters', len(ids), 'tokens', round(chars / len(ids), 2), 'letters per token')
