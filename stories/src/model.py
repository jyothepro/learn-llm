# The story writer: a small GPT. Tokens go in, a chance for every possible next token comes out.
import math, torch, torch.nn as nn, torch.nn.functional as F

class Block(nn.Module):
    """One layer: attention (look back at earlier tokens), then a small network for each token."""
    def __init__(s, d, heads):
        super().__init__(); s.heads = heads
        s.ln1, s.ln2 = nn.LayerNorm(d), nn.LayerNorm(d)
        s.qkv, s.out = nn.Linear(d, 3 * d), nn.Linear(d, d)          # query, key, value; then mix the heads
        s.up, s.down = nn.Linear(d, 4 * d), nn.Linear(4 * d, d)      # the feed-forward network
    def attend(s, x, cache=None):
        B, T, D = x.shape; h = s.heads
        q, k, v = s.qkv(x).view(B, T, 3, h, D // h).permute(2, 0, 3, 1, 4)
        if cache is not None:
            if 'k' in cache: k, v = torch.cat([cache['k'], k], 2), torch.cat([cache['v'], v], 2)
            cache['k'], cache['v'] = k, v
        y = F.scaled_dot_product_attention(q, k, v, is_causal=cache is None or q.shape[2] > 1)
        return s.out(y.transpose(1, 2).reshape(B, T, D))
    def forward(s, x, cache=None):
        x = x + s.attend(s.ln1(x), cache)
        return x + s.down(F.gelu(s.up(s.ln2(x)), approximate='tanh'))

class GPT(nn.Module):
    def __init__(s, vocab=4096, d=256, layers=6, heads=8, context=256, attention=True):
        super().__init__(); s.context = context; s.config = dict(vocab=vocab, d=d, layers=layers, heads=heads, context=context, attention=attention)
        s.tok, s.pos = nn.Embedding(vocab, d), nn.Embedding(context, d)
        s.blocks = nn.ModuleList(Block(d, heads) for _ in range(layers))
        if not attention:
            for b in s.blocks: b.attend = lambda x, cache=None: torch.zeros_like(x)
        s.ln = nn.LayerNorm(d)
        s.apply(s._init)
        for b in s.blocks: nn.init.normal_(b.down.weight, std=0.02 / math.sqrt(2 * layers)); nn.init.normal_(b.out.weight, std=0.02 / math.sqrt(2 * layers))
    def _init(s, m):
        if isinstance(m, (nn.Linear, nn.Embedding)): nn.init.normal_(m.weight, std=0.02)
        if isinstance(m, nn.Linear) and m.bias is not None: nn.init.zeros_(m.bias)
    def forward(s, idx, start=0, caches=None):
        T = idx.shape[1]
        x = s.tok(idx) + s.pos(torch.arange(start, start + T))
        for i, b in enumerate(s.blocks): x = b(x, None if caches is None else caches[i])
        return s.ln(x) @ s.tok.weight.T                                # the same table turns vectors back into token scores
    def size(s): return sum(p.numel() for p in s.parameters())
