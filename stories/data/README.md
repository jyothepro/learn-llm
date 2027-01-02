# Data

| File | What it is |
| --- | --- |
| stories.json.gz | The 49,866 stories we used, as {"train": [...], "test": [...]}: 48,866 for training and 1,000 for the test |
| tokenizer.json | The 4,096 tokens and the 3,999 merges that made them, from src/tokenizer.py |
| words.json | The 1,709 words that a “Words:” request may use, from src/words.py |

The stories come from [TinyStories](https://huggingface.co/datasets/roneneldan/TinyStories) by Ronen Eldan and Yuanzhi Li, through a copy of 50,000 of its stories that someone saved on GitHub. We cleaned them with src/clean.py: fixed broken quote marks, removed 100 repeats, 22 stories with broken letters and 12 very short ones, and picked the 1,000 test stories at random.

**License:** TinyStories is shared under the [Community Data License Agreement – Sharing, Version 1.0](https://cdla.dev/sharing-1-0/). Our cleaned copy in this folder is shared under the same license. It is not covered by the MIT license of the code in this repo.
