# learn-llm

Learn how AI models work by building small ones that you can train, test and play against.

Big language models have billions of numbers inside, so nobody can follow one step by step. The models here are small enough to follow every number, but they learn with the same main ideas: weights, loss, gradients, pretraining, fine-tuning and reinforcement learning.

Each model has its own folder. You can read them in any order.

| Folder | What it learns | Size |
| --- | --- | --- |
| [tic-tac-toe](tic-tac-toe) | To pick a move, first by copying games, then from right answers, then by playing against itself | 1,353 numbers |
| [chess](chess) | To pick a move and say who is winning, first from a strong teacher, then by practicing against itself. It can also look ahead | 1,319,681 numbers |
| [stories](stories) | To write children’s stories one token at a time, with attention: first by reading 48,866 stories, then by following “Words:” requests, then by practicing with a score (GRPO) | 5,853,184 numbers |

## Play them against big models

The [arena](arena) is shared by all the games. It uses the Vercel AI SDK, so each small model here can play open models such as Llama, Qwen and DeepSeek.

## Adding the next model

Make a new folder next to `tic-tac-toe`, with a short name such as `checkers`. Give it the same things, so that every folder works the same way:

- **README.md**: what the model does, how it learns and how well it plays, in simple words
- **a lesson**: a page that explains how it learns, from zero
- **a lab**: one file to open, which trains the model and lets you try it. A language model needs PyTorch to train, so [stories](stories) trains with `train.py` instead
- **the data**: which examples are for training and which are for the test
- **arena.mjs**: a short file with the rules, so that the shared arena can play it ([how](arena#add-a-game)). Only for games: [stories](stories) has none
- **src/** and **test/**: the parts it is built from, and the checks

Then add a row to the table above.

## License

[MIT](LICENSE): you may use, change and share everything here, except the stories in [stories/data](stories/data), which come from TinyStories and are shared under [CDLA-Sharing 1.0](https://cdla.dev/sharing-1-0/).
