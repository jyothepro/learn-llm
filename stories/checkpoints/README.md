# Small story model, 5,853,184 numbers

A small GPT that writes children's stories in the style of TinyStories. It was made to learn how language models work, and it is explained in the [lesson](../lesson.html).

## The files

| File | After |
| --- | --- |
| stage-0-untrained.safetensors | Random numbers, before any training |
| stage-1-pretrained.safetensors | 48,866 stories, 4 times |
| stage-2-fine-tuned.safetensors | 38,580 stories with a “Words:” request, 3 times |
| stage-3-practiced.safetensors | 300 steps of practice with GRPO. This is the finished model |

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

The request must be `Words: a, b, c` and a new line. Each word must be one of the 1,709 words in [../data/words.json](../data/words.json) for it to work well.

## How good is it?

| After | All 3 words | Words used | Story ends | Test loss |
| --- | --- | --- | --- | --- |
| No training | 0.0% | 3% | 5% | 8.35 |
| Stage 1, pretraining | 0.0% | 10% | 86% | 1.98 |
| Stage 2, supervised fine-tuning | 0.7% | 20% | 100% | 2.19 |
| Stage 3, reinforcement learning (GRPO) | 8.0% | 44% | 100% | 2.22 |

It writes simple, mostly grammatical stories. It mixes up names, makes odd jumps, and after stage 3 it repeats asked words too often. It cannot answer questions.

## License

The code that made it is MIT. It was trained on TinyStories, which is shared under CDLA-Sharing 1.0.
