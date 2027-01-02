# Downloads TinyStories from Hugging Face and makes data/stories.json the same way we did.
#   python src/get_data.py          the first 50,000 stories of the training file, like our copy
#   python src/get_data.py 200000   more stories, for a bigger run
# Needs internet. TinyStories: https://huggingface.co/datasets/roneneldan/TinyStories (CDLA-Sharing 1.0)
import csv, io, os, sys, urllib.request
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
URL = 'https://huggingface.co/datasets/roneneldan/TinyStories/resolve/main/TinyStories-train.txt'
n = int(sys.argv[1]) if len(sys.argv) > 1 else 50000
stories, cur = [], []
with urllib.request.urlopen(URL) as r:
    for line in io.TextIOWrapper(r, encoding='utf-8', errors='replace'):
        if line.strip() == '<|endoftext|>':
            if cur: stories.append(''.join(cur).strip()); cur = []
            if len(stories) >= n: break
        else: cur.append(line)
os.makedirs(os.path.join(ROOT, 'data'), exist_ok=True)
with open(os.path.join(ROOT, 'data', 'raw.csv'), 'w', newline='') as f:
    w = csv.writer(f); w.writerow(['text']); [w.writerow([s]) for s in stories]
print(len(stories), 'stories saved to data/raw.csv. Next: python src/clean.py data/raw.csv data/stories.json')
