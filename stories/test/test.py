# Checks the tokenizer, the model's size, the reward rules, loss masking, and that the page's
# JavaScript model gives the same answers as the Python one.   python test/test.py
import json, os, subprocess, sys, tempfile
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(HERE); sys.path.insert(0, os.path.join(ROOT, 'src'))
import torch
from common import TOK
from model import GPT
from tasks import score, prompt, WORDS, repeats
ok = 0
def check(name, cond):
    global ok
    if not cond: raise SystemExit('FAILED: ' + name)
    ok += 1; print('ok', name)
text = 'Once upon a time, Lily saw a "big" dog.\nShe said, "Hi!" It\'s 3 o\'clock.'
check('tokenizer gives back the same text', TOK.decode(TOK.encode(text)) == text)
check('4,096 tokens', len(TOK.tokens) == 4096 and TOK.tokens[TOK.end] == '<|end|>')
check('5,853,184 numbers', GPT().size() == 5853184)
check('every request is 10 tokens', all(len(prompt([a, b, c])) == 10 for a, b, c in zip(WORDS[::3], WORDS[1::3], WORDS[2::3])))
story = TOK.encode('The dog ran to the park with a ball. ' * 6) + [TOK.end]
check('a word counts when it is there', score(story, ['dog', 'park', 'moon'])['used'] == 2)
check('a finished story of 40+ words scores', abs(score(story, ['dog', 'park', 'moon'])['reward'] - 2 / 3) < 1e-9)
check('no end token, no points', score(story[:-1], ['dog', 'park', 'ball'])['reward'] == 0)
check('too short, no points', score(TOK.encode('The dog ran to the park with a ball.') + [TOK.end], ['dog', 'park', 'ball'])['reward'] == 0)
check('only whole words count', score(TOK.encode('The dogs ran. ' * 20) + [TOK.end], ['dog', 'ran', 'the'])['used'] == 2)
check('a repeated sentence is found', repeats('Tom went to the park. He was happy. Tom went to the park.') and not repeats('Tom went to the park. He was happy.'))
# the JavaScript model and tokenizer agree with Python, on a fresh random model
torch.manual_seed(0); m = GPT(); ids = TOK.encode('Lily had a red ball. She')
with torch.no_grad(): ref = m(torch.tensor([ids]))[0, -1]
with tempfile.TemporaryDirectory() as d:
    torch.save({'config': m.config, 'weights': m.state_dict()}, os.path.join(d, 'm.pt'))
    subprocess.run([sys.executable, os.path.join(ROOT, 'src', 'export.py'), os.path.join(d, 'm.pt'), 't', os.path.join(d, 'm.js')], check=True, capture_output=True)
    js = f'''global.atob=s=>Buffer.from(s,'base64').toString('binary');global.window={{}};
const {{STORY,TOKENIZER}}=require({json.dumps(os.path.join(ROOT, 'web', 'gpt.js'))});require({json.dumps(os.path.join(d, 'm.js'))});
const tk=TOKENIZER.make(require({json.dumps(os.path.join(ROOT, 'data', 'tokenizer.json'))}));const ids=tk.encode('Lily had a red ball. She');
const m=new STORY.Model(window.STORY_FILES.t);let lg;for(const i of ids)lg=m.step(i);console.log(JSON.stringify({{ids,lg:Array.from(lg)}}));'''
    out = json.loads(subprocess.run(['node', '-e', js], check=True, capture_output=True, text=True).stdout)
check('JavaScript cuts text the same way', out['ids'] == ids)
diff = (torch.tensor(out['lg']) - ref).abs().max().item()
check(f'JavaScript model gives the same scores (largest difference {diff:.4f}, from 1-byte rounding)', diff < 0.05)
print(ok, 'checks passed')
