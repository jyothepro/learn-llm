"""Use a model file from Python. It needs only NumPy, which shows that a model is nothing but numbers and a few sums.

    python read_model.py stage-3-self-play.safetensors "FEN" e2e4 d2d4 g1f3

It prints the score of the position (from -1 to +1, for the side to move) and the chance of each move that you name.
The chances are shared among the moves you name, so name all legal moves to get the same chances as in JavaScript.
"""
import json, sys
import numpy as np


def load(path):
    data = open(path, "rb").read()
    n = int.from_bytes(data[:8], "little")                     # 8 bytes: how long is the table of contents?
    table = json.loads(data[8:8 + n])
    table.pop("__metadata__")
    part = lambda t: np.frombuffer(data, "<f4", offset=8 + n + t["data_offsets"][0], count=int(np.prod(t["shape"]))).reshape(t["shape"])
    return {name: part(t) for name, t in table.items()}


def square(name):
    return "abcdefgh".index(name[0]) + 8 * (int(name[1]) - 1)


# Every "from, to" pair that a queen or a knight could play, in the same order as in src/model.js
MOVES = {}
for a in range(64):
    for b in range(64):
        f, r = abs(a % 8 - b % 8), abs(a // 8 - b // 8)
        if a != b and (f == 0 or r == 0 or f == r or {f, r} == {1, 2}):
            MOVES[a, b] = len(MOVES)


def encode(fen):
    rows, turn, rights, ep = fen.split()[:4]
    white = turn == "w"
    x = np.zeros(780, np.float32)
    for i, row in enumerate(rows.split("/")):
        s = 56 - 8 * i
        for c in row:
            if c.isdigit():
                s += int(c)
                continue
            mine = c.isupper() == white
            x[("PNBRQK".index(c.upper()) + (0 if mine else 6)) * 64 + (s if white else s ^ 56)] = 1
            s += 1
    for i, c in enumerate("KQkq" if white else "kqKQ"):
        x[768 + i] = c in rights
    if ep != "-":
        x[772 + "abcdefgh".index(ep[0])] = 1
    return x


def think(model, fen, moves):
    hidden = np.maximum(0, encode(fen) @ model["weights1"] + model["biases1"])
    turn = 0 if fen.split()[1] == "w" else 56
    ids = [MOVES[square(m[:2]) ^ turn, square(m[2:4]) ^ turn] for m in moves]
    z = model["move_weights"][ids] @ hidden + model["move_biases"][ids]
    p = np.exp(z - z.max())
    return float(np.tanh(model["score_weights"] @ hidden + model["score_bias"][0])), p / p.sum()


if __name__ == "__main__":
    model = load(sys.argv[1])
    print(f"{sum(w.size for w in model.values()):,} numbers")
    score, chances = think(model, sys.argv[2], sys.argv[3:])
    print(f"Score of the position: {score:+.4f}")
    for m, p in sorted(zip(sys.argv[3:], chances), key=lambda x: -x[1]):
        print(f"{m}  {100 * p:.2f}%")
