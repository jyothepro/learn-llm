# Write stories in a terminal.
#   python src/play.py                          asks for three words, with the model after stage 3
#   python src/play.py 1 "Once upon a time"     continues your text with the model after stage 1
import os, sys, torch
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import TOK, ROOT, generate
from tasks import prompt
from weights import load_stage
stage = int(sys.argv[1]) if len(sys.argv) > 1 else 3
m = load_stage(stage)
if len(sys.argv) > 2:
    ids = TOK.encode(sys.argv[2]); print(sys.argv[2] + TOK.decode(generate(m, [ids], 250, 0.8)[0])); sys.exit()
while True:
    try: words = input('\nThree words (or Enter for the end): ').replace(',', ' ').lower().split()
    except EOFError: break
    if not words: break
    ids = prompt(words) if len(words) == 3 and all(len(TOK.encode(' ' + w)) == 1 for w in words) else TOK.encode('Words: ' + ', '.join(words) + '\n')
    print('\n' + TOK.decode(generate(m, [ids], m.context - len(ids), 0.8)[0]))
