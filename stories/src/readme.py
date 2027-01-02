# Writes README.md and checkpoints/README.md from results.json, so the numbers match the lesson.
import json, os, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); out = sys.argv[1] if len(sys.argv) > 1 else ROOT
R = json.load(open(os.path.join(ROOT, 'results.json'))); E = R['eval']; W = R['why']; D = R['data']
P = lambda v, d=0: f'{100 * v:.{d}f}%'; N = lambda v: f'{v:,}'
ev = lambda s, k, part='random words': E[str(s)][part][k]
rows = '\n'.join(f"| {n} | {P(ev(s, 'all_three'), 1)} | {P(ev(s, 'words_used'))} | {P(ev(s, 'finished'))} | {E[str(s)]['test_loss']:.2f} |" for s, n in enumerate(['No training', 'Stage 1, pretraining', 'Stage 2, supervised fine-tuning', 'Stage 3, reinforcement learning (GRPO)']))
pt, ft, pr = R['pretrain'], R['finetune'], R['practice']
readme = f'''# Stories

A small AI that writes children's stories, one token at a time. It is a tiny GPT with {N(5853184)} numbers inside, small enough to train on a laptop without a graphics card. Give it three words, and it writes a story with them.

This is the step from games to language. The tic-tac-toe and chess models look at a board. This one reads text that gets longer with every step, so it needs **attention**: each token looks back at the tokens before it. Attention is the main idea inside ChatGPT and Claude.

## Read the lesson

Download this folder and open [lesson.html](lesson.html) in a browser. It starts from zero: tokens, embeddings, attention, layers, loss, one token worked through in full math, and all three stages of training. You can write stories with the model, see how it cuts text into tokens, and see which earlier words each word looks at. Keep the folder [nets](nets) beside it, because the lesson loads the models from there.

## Try it

With Python 3 and PyTorch (`pip install torch numpy safetensors`):

```
python src/play.py                            # asks for three words, then writes a story
python src/play.py 1 "Once upon a time"       # the model after stage 1 continues your text
```

## How the model works

Text → tokens → {N(4096)} token cards of 256 numbers, plus a card for each position → 6 blocks of attention (8 heads) and a feed-forward network → a score for each of the {N(4096)} tokens.

| Part | Numbers |
| --- | --- |
| Token table: 4,096 × 256 | 1,048,576 |
| Position table: 256 × 256 | 65,536 |
| 6 blocks × 789,760 (attention 263,168, feed-forward 525,568, layer norms 1,024) | 4,738,560 |
| Last layer norm | 512 |
| Scores for each token: the token table again (weight tying) | 0 |
| **All** | **5,853,184** |

The tokenizer is byte pair encoding, written out in [src/tokenizer.py](src/tokenizer.py): start from letters, and keep gluing the most common pair of neighbours until there are {N(4096)} tokens. A token is about {D['train_letters'] / D['train_tokens']:.1f} letters.

## The data

{N(D['train'])} training stories and {N(D['test'])} test stories from [TinyStories](https://arxiv.org/abs/2305.07759) (Eldan and Li, 2023): short stories that GPT-3.5 and GPT-4 wrote with words a 3- or 4-year-old knows. That is {N(D['train_tokens'])} tokens for training. The test stories were picked at random and never trained on.

We used 50,000 stories from a copy someone saved on GitHub, because Hugging Face could not be reached from the computer we trained on. We removed repeats and broken stories and fixed broken quote marks ([src/clean.py](src/clean.py)). [data/stories.json.gz](data) holds exactly the stories we used, split into train and test. [src/get_data.py](src/get_data.py) downloads TinyStories from Hugging Face if you want more.

The data is not covered by this repo's MIT license: TinyStories is shared under [CDLA-Sharing 1.0](https://cdla.dev/sharing-1-0/), and so is our cleaned copy.

## How it learns

| After | All 3 words | Words used | Story ends | Test loss |
| --- | --- | --- | --- | --- |
{rows}

Measured with 300 random sets of 3 words from the word list, one story each, at temperature 0.8. “Words used” counts each asked word. Test loss is on plain test stories.

1. **Pretraining.** Read all training stories 4 times and guess every next token. {pt['steps']:,} steps of 8,192 tokens, {round(pt['minutes'])} minutes on 4 cores. Test loss {pt['curve'][0]['test_loss']:.2f} → {pt['curve'][-1]['test_loss']:.2f}.
2. **Supervised fine-tuning.** The same stories with a request in front, `Words: climb, pond, happy`, with the loss counted only on the story. {N(ft['examples'])} examples, 3 times, {round(ft['minutes'])} minutes. It learned the form, but hardly learned to use the words.
3. **Reinforcement learning with GRPO.** For each set of words it writes 8 stories. Each gets a score: a third of a point per asked word, and zero if the story does not end or has fewer than 40 words. Stories above their group's average get pushed up, the others down, with a KL penalty that keeps it close to the stage 2 model. {pr['steps']} steps of 128 stories, {round(pr['minutes'])} minutes.

Practice more than doubled how often it uses the words. It also found a shortcut: it repeats an asked word more than before (“The desk had many desks”), because the score only checks that the word is there. That is a small case of reward hacking, and the lesson shows it.

## Tests

Short runs with {W['base']['seen'] / 1e6:.1f} million tokens each, one thing changed at a time. Test loss, lower is better:

| Change | Test loss |
| --- | --- |
| Our shape (5.9 million numbers, learning rate 0.001) | {W['base']['loss']:.2f} |
| No attention | {W['no-attention']['loss']:.2f} |
| Smaller, 1.4 million numbers | {W['small']['loss']:.2f} |
| Bigger, 11.3 million numbers (2.7 times as slow) | {W['big']['loss']:.2f} |
| Learning rate 0.0003 | {W['lr-0.0003']['loss']:.2f} |
| Learning rate 0.003 | {W['lr-0.003']['loss']:.2f} |

The learning rate of 0.003 did better than ours in this short test. We found that after the real training and did not train again with it.

Two more, in the lesson's test section:

- **How far back to look.** In a short run, a copy that sees only the last 32 tokens did better ({R['context_test']['fair']:.2f} against {R['context_test']['base']:.2f}), because early in training a model learns from the nearest words first. The finished model does use words further back: cut to the last 32 tokens, its loss on the same tokens rose from {R['context_test']['final']:.2f} to {R['context_test']['final32']:.2f}.
- **The leash in stage 3.** Without the KL penalty, 100 practice steps pushed asked words used to {P(R['why_eval']['no-leash']['words_used'])} (with it: {P(R['why_eval']['practice-100']['words_used'])}), but the stories turned into word soup and the test loss jumped from {R['why_eval']['practice-100']['test_loss']:.2f} to {R['why_eval']['no-leash']['test_loss']:.2f}. That is reward hacking.

## Model files

[checkpoints](checkpoints) has the model after each stage, in the safetensors format, with [a model card](checkpoints/README.md).

## Change it

```
python train.py all        # all three stages again, about 2.5 hours on 4 cores (faster on a Mac with a GPU backend added)
python src/build.py page . # put the lesson together again, into index.html
python test/test.py        # check the tokenizer, the size, the score and the JavaScript model
```

All settings are at the top of [src/pretrain.py](src/pretrain.py), [src/finetune.py](src/finetune.py) and [src/practice.py](src/practice.py). The model is in [src/model.py](src/model.py), and the same model in JavaScript for the lesson is in [web/gpt.js](web/gpt.js).

Training needs PyTorch, so there is no one-file lab that trains in the browser, as there is for the games. There is no arena file either, because this model does not play a game.
'''
card = f'''# Small story model, 5,853,184 numbers

A small GPT that writes children's stories in the style of TinyStories. It was made to learn how language models work, and it is explained in the [lesson](../lesson.html).

## The files

| File | After |
| --- | --- |
| stage-0-untrained.safetensors | Random numbers, before any training |
| stage-1-pretrained.safetensors | {N(D['train'])} stories, 4 times |
| stage-2-fine-tuned.safetensors | {N(ft['examples'])} stories with a “Words:” request, 3 times |
| stage-3-practiced.safetensors | {pr['steps']} steps of practice with GRPO. This is the finished model |

Each file holds 16-bit numbers (about 11.7 MB) in the safetensors format, with a table of contents and no code. [config.json](config.json) has the shape: 4,096 tokens, width 256, 6 layers, 8 heads, 256 tokens of context. The tokenizer is [../data/tokenizer.json](../data/tokenizer.json).

## Use it

```
python ../src/play.py 3
```

or in your own code:

```
import sys; sys.path.insert(0, '../src')
from weights import load_stage; from common import TOK, generate; from tasks import prompt
m = load_stage(3)
print(TOK.decode(generate(m, [prompt(['ball', 'moon', 'happy'])], 240, 0.8)[0]))
```

The request must be `Words: a, b, c` and a new line. Each word must be one of the {N(D['nwords'])} words in [../data/words.json](../data/words.json) for it to work well.

## How good is it?

{rows.replace('|', '|', 1) and ''}| After | All 3 words | Words used | Story ends | Test loss |
| --- | --- | --- | --- | --- |
{rows}

It writes simple, mostly grammatical stories. It mixes up names, makes odd jumps, and after stage 3 it repeats asked words too often. It cannot answer questions.

## License

The code that made it is MIT. It was trained on TinyStories, which is shared under CDLA-Sharing 1.0.
'''
open(os.path.join(out, 'README.md'), 'w').write(readme); os.makedirs(os.path.join(out, 'checkpoints'), exist_ok=True); open(os.path.join(out, 'checkpoints', 'README.md'), 'w').write(card)
print('READMEs written to', out)
