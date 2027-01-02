# Trains all three stages, one after the other, and saves a checkpoint after each.
#   python train.py all         everything: about 2 hours on 4 computer cores
#   python train.py pretrain    only stage 1        (finetune, practice: only stage 2 or 3)
# Needs PyTorch and NumPy:  pip install torch numpy safetensors
# Start from data/stories.json (unpack data/stories.json.gz, or make it with src/get_data.py and src/clean.py).
import os, subprocess, sys
HERE = os.path.dirname(os.path.abspath(__file__)); py = [sys.executable]
def run(*a): print('>', ' '.join(a), flush=True); subprocess.run(py + list(a), cwd=os.path.join(HERE, 'src'), check=True)
def save(path, stage):
    sys.path.insert(0, os.path.join(HERE, 'src')); from common import load; from weights import save_stage
    save_stage(load(path)[0], stage)
what = sys.argv[1] if len(sys.argv) > 1 else 'all'
if not os.path.exists(os.path.join(HERE, 'data', 'stories.json')):
    import gzip, shutil
    with gzip.open(os.path.join(HERE, 'data', 'stories.json.gz')) as a, open(os.path.join(HERE, 'data', 'stories.json'), 'wb') as b: shutil.copyfileobj(a, b)
if not os.path.exists(os.path.join(HERE, 'data', 'train.bin')):
    if not os.path.exists(os.path.join(HERE, 'data', 'tokenizer.json')): run('tokenizer.py', '../data/stories.json', '4096', '../data/tokenizer.json')
    run('encode.py', '../data/stories.json', '../data/tokenizer.json', '../data')
if what in ('all', 'pretrain'):
    run('pretrain.py', '--epochs', '4', '--samples', '--out', '../runs/pretrain'); save(os.path.join(HERE, 'runs/pretrain/step-0.pt'), 0); save(os.path.join(HERE, 'runs/pretrain/final.pt'), 1)
if what in ('all', 'finetune'):
    run('finetune.py', '--start', '../runs/pretrain/final.pt', '--out', '../runs/finetune'); save(os.path.join(HERE, 'runs/finetune/final.pt'), 2)
if what in ('all', 'practice'):
    run('practice.py', '--start', os.path.join(HERE, 'runs/finetune/final.pt'), '--out', '../runs/practice', '--steps', '300'); save(os.path.join(HERE, 'runs/practice/final.pt'), 3)
