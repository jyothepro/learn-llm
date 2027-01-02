# Cleans the stories: fixes broken quote marks, keeps plain English letters, removes repeats,
# and splits them into training stories and test stories that the model never learns from.
import csv, json, random, re, sys
csv.field_size_limit(10**8)
FIX = {'â€™': "'", 'â€˜': "'", 'â€œ': '"', 'â€\x9d': '"', 'â€': '"', 'â€¦': '...', 'â€"': '-', '“': '"', '”': '"', '‘': "'", '’': "'", '…': '...', '\xa0': ' ', '\t': ' '}
def clean(s):
    for a in sorted(FIX, key=len, reverse=True): s = s.replace(a, FIX[a])
    s = re.sub(r'[ ]+', ' ', s.replace('\r', ''))
    s = re.sub(r' *\n[\n ]*', '\n', s).strip()      # one line break between paragraphs
    return s
rows = [r[0] for r in csv.reader(open(sys.argv[1]))][1:]
seen, good, dropped = set(), [], {'odd letters': 0, 'repeat': 0, 'too short': 0}
for s in rows:
    s = clean(s)
    if any(not (32 <= ord(c) < 127 or c == '\n') for c in s): dropped['odd letters'] += 1; continue
    if len(s) < 100: dropped['too short'] += 1; continue
    if s in seen: dropped['repeat'] += 1; continue
    seen.add(s); good.append(s)
random.Random(7).shuffle(good)
test, train = good[:1000], good[1000:]
json.dump({'train': train, 'test': test}, open(sys.argv[2], 'w'))
print(len(rows), 'stories in,', len(good), 'kept', dropped, '->', len(train), 'train,', len(test), 'test')
