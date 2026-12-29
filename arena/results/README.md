# The 70 games against GLM 5.4

Every tic-tac-toe game that our AI played against `zai/glm-5.4` in December 2026, exactly as the arena saved it. Nothing is left out: these are all 7 runs.

| Folder | Limit for one answer | Our AI wins | Draws | GLM wins | Not finished |
| --- | --- | --- | --- | --- | --- |
| [05-29-16](2026-12-29T05-29-16_tic-tac-toe) | None | 1 | 9 | 0 | 0 |
| [05-39-30](2026-12-29T05-39-30_tic-tac-toe) | 200 tokens | 0 | 10 | 0 | 0 |
| [05-45-15](2026-12-29T05-45-15_tic-tac-toe) | 1 second | 0 | 10 | 0 | 0 |
| [05-45-46](2026-12-29T05-45-46_tic-tac-toe) | 5 seconds | 0 | 10 | 0 | 0 |
| [05-46-07](2026-12-29T05-46-07_tic-tac-toe) | 3 seconds | 0 | 10 | 0 | 0 |
| [05-46-27](2026-12-29T05-46-27_tic-tac-toe) | 2 seconds | 0 | 9 | 0 | 1 |
| [05-46-44](2026-12-29T05-46-44_tic-tac-toe) | 1 second | 1 | 8 | 0 | 1 |
| **All** | | **2** | **66** | **0** | **2** |

GLM's thinking was set to `none` in every run. It still wrote short notes sometimes, and they are saved as `thoughts`.

Each folder has `games.jsonl`, with every move and result, and `answers.jsonl`, with every question GLM got and every answer it gave. Saved moves count from 0, so square 9 is move 8. The [arena README](../README.md#the-data) says more.

## Check it yourself

```
node arena/results/check.mjs
```

It plays all 70 games again by the rules, checks each result, and checks that GLM's moves are the ones in its answers. It needs no key and no packages.
