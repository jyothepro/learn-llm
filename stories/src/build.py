# Puts the guide together: the three parts in web/, filled with the measured results, and the model files.
#   python src/build.py collect   gathers every result from runs/ into results.json
#   python src/build.py page OUT  writes OUT/index.html and OUT/nets/*.js
import html, json, math, os, re, subprocess, sys
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(HERE); sys.path.insert(0, HERE)
N = lambda v: f'{v:,}'; P = lambda v, d=1: f'{100 * v:.{d}f}%'
def jl(p): return [json.loads(l) for l in open(p)] if os.path.exists(p) else []

def collect():
    from common import TOK, load
    R = json.load(open(os.path.join(ROOT, 'results.json'))) if os.path.exists(os.path.join(ROOT, 'results.json')) else {}
    runs = os.path.join(ROOT, 'runs'); d = json.load(open(os.path.join(ROOT, 'data', 'stories.json')))
    tok = json.load(open(os.path.join(ROOT, 'data', 'tokenizer.json')))
    R['data'] = {**R.get('data', {}), 'train': len(d['train']), 'test': len(d['test']), 'train_letters': sum(map(len, d['train'])),
                 'train_tokens': os.path.getsize(os.path.join(ROOT, 'data', 'train.bin')) // 2, 'test_tokens': os.path.getsize(os.path.join(ROOT, 'data', 'test.bin')) // 2,
                 'merges': tok['log'][:12], 'distinct_words': tok['words'], 'nwords': len(json.load(open(os.path.join(ROOT, 'data', 'words.json')))), 'sample': d['train'][3]}
    import statistics
    L = [len(TOK.encode(s)) + 1 for s in d['train'][:5000]]; R['data']['story_tokens'] = int(statistics.median(L)); R['data']['fit'] = sum(x + 10 <= 256 for x in L) / len(L)
    pt = jl(f'{runs}/pretrain/log.jsonl')
    if pt: R['pretrain'] = {'curve': [{k: r[k] for k in ('step', 'seen', 'test_loss', 'train_loss')} for r in pt], 'stories': [{k: r[k] for k in ('step', 'seen', 'test_loss', 'story')} for r in pt if 'story' in r], 'minutes': pt[-1]['minutes'], 'steps': pt[-1]['step']}
    ft = jl(f'{runs}/finetune/log.jsonl')
    if ft and os.path.exists(f'{runs}/finetune/final.pt'):
        _, info = load(f'{runs}/finetune/final.pt'); R['finetune'] = {'minutes': ft[-1]['minutes'], 'steps': info['steps'], 'examples': info['examples'], 'loss': ft[-1]['loss']}
    pr = jl(f'{runs}/practice/log.jsonl')
    if pr:
        sm = lambda key, k=10: [sum(r[key] for r in pr[max(0, i - k + 1):i + 1]) / len(pr[max(0, i - k + 1):i + 1]) for i in range(len(pr))]
        rw, a3 = sm('reward'), sm('all_three')
        R['practice'] = {'curve': [{'step': r['step'], 'reward': rw[i], 'all_three': a3[i]} for i, r in enumerate(pr)][::2], 'minutes': pr[-1]['minutes'], 'steps': len(pr),
                         'first': {k: sum(r[k] for r in pr[:10]) / 10 for k in ('reward', 'all_three', 'finished', 'length', 'kl')}, 'last': {k: sum(r[k] for r in pr[-10:]) / 10 for k in ('reward', 'all_three', 'finished', 'length', 'kl')},
                         'same': sum(r['same_score_groups'] for r in pr) / (16 * len(pr)), 'groups': [g for g in jl(f'{runs}/practice/stories.jsonl') if g['step'] in (0, 100, 200, 290)]}
    ev = {}
    for f in ('eval-012.json', 'eval-2.json', 'eval-3.json', 'eval-all.json'):
        if os.path.exists(f'{runs}/{f}'): ev.update(json.load(open(f'{runs}/{f}')))
    names = {'step-0.pt': 0, 'pretrain/final.pt': 1, 'finetune/final.pt': 2, 'practice/final.pt': 3}
    R['eval'] = {str(v): r for k, r in ev.items() for kk, v in names.items() if k.endswith(kk)}
    why = {}
    for name in ('base', 'no-attention', 'context-32', 'small', 'big', 'lr-0.0003', 'lr-0.003'):
        w = jl(f'{runs}/why/{name}/log.jsonl')
        if w and os.path.exists(f'{runs}/why/{name}/final.pt'):
            m, _ = load(f'{runs}/why/{name}/final.pt'); why[name] = {'loss': w[-1]['test_loss'], 'minutes': w[-1]['minutes'], 'size': m.size(), 'seen': w[-1]['seen']}
    R['why'] = why
    if os.path.exists(f'{runs}/eval-why.json'):
        we = json.load(open(f'{runs}/eval-why.json')); key = {'practice/step-100.pt': 'practice-100', 'practice-no-leash/final.pt': 'no-leash', 'practice-big-steps/final.pt': 'big-steps', 'finetune-1x/final.pt': 'sft-1x'}
        R['why_eval'] = {v: {'test_loss': r['test_loss'], **{kk: r['random words'][kk] for kk in ('all_three', 'words_used', 'repeats', 'mentions', 'finished')}} for k, r in we.items() for kk2, v in key.items() if k.endswith(kk2)}
        for name in ('practice-no-leash', 'practice-big-steps'):
            lg = jl(f'{runs}/why/{name}/log.jsonl')
            if lg: R['why_eval'][name.replace('practice-', '')]['log'] = {k: sum(r[k] for r in lg[-10:]) / 10 for k in ('reward', 'kl')}
        lg = jl(f'{runs}/practice/log.jsonl')[90:100]; R['why_eval']['practice-100']['log'] = {k: sum(r[k] for r in lg) / len(lg) for k in ('reward', 'kl')}
    if os.path.exists(f'{runs}/context-test.json'):
        ct = json.load(open(f'{runs}/context-test.json')); R['context_test'] = {('fair' if 'fair' in k else 'base'): v for k, v in ct.items()}
        if os.path.exists(f'{runs}/context-final.json'):
            cf = json.load(open(f'{runs}/context-final.json')); R['context_test']['final'] = [v for k, v in cf.items() if ':' not in k][0]; R['context_test']['final32'] = [v for k, v in cf.items() if k.endswith(':32')][0]
        cw = jl(f'{runs}/why/context-32-fair/log.jsonl'); R['context_test']['minutes'] = cw[-1]['minutes'] if cw else None
    if os.path.exists(f'{runs}/analysis.json'): R['analysis'] = json.load(open(f'{runs}/analysis.json'))
    json.dump(R, open(os.path.join(ROOT, 'results.json'), 'w'), indent=1); print('results.json written:', ', '.join(R))

def page(out):
    R = json.load(open(os.path.join(ROOT, 'results.json'))); D = R['data']; A = R.get('analysis', {}); E = R.get('eval', {})
    c = dict(vocab=4096, d=256, layers=6, heads=8, context=256); d, V, T, Ly = c['d'], c['vocab'], c['context'], c['layers']
    blk = {'qkv': d * 3 * d + 3 * d, 'out': d * d + d, 'up': d * 4 * d + 4 * d, 'down': 4 * d * d + d, 'ln': 4 * d}; block = sum(blk.values())
    size = V * d + T * d + Ly * block + 2 * d
    pt, ft, pr = R.get('pretrain', {}), R.get('finetune', {}), R.get('practice', {})
    q = lambda *keys, default='?': (lambda v: v)(_get(R, keys, default))
    ev = lambda st, key, s='random words': E.get(str(st), {}).get(s, {}).get(key)
    pt_loss = pt['curve'][-1]['test_loss'] if pt else float('nan')
    F = {
        'size': N(size), 'size_short': f'{size / 1e6:.1f} million', 'vocab': N(V), 'd': d, 'd3': 3 * d, 'ffn': N(4 * d), 'layers': Ly, 'heads': c['heads'], 'hd': d // c['heads'], 'context': T, 'd_minus': d - 1,
        'train': N(D['train']), 'test': N(D['test']), 'kept': N(D['train'] + D['test']), 'stories_in': '50,000', 'train_tokens': N(D['train_tokens']), 'train_letters': N(D['train_letters']),
        'lpt': f"{D['train_letters'] / D['train_tokens']:.1f}", 'letters': 95, 'nmerges': N(V - 97), 'distinct_words': N(D['distinct_words']), 'nwords': N(D['nwords']),
        'emb_size': N(V * d), 'story_tokens': D['story_tokens'], 'fit': P(D['fit'], 0), 'tokens_per_story': round(200 * 1.25 / 5) * 5,
        'dropped_repeat': D.get('dropped', {}).get('repeat', 100), 'dropped_odd': D.get('dropped', {}).get('odd letters', 22), 'dropped_short': D.get('dropped', {}).get('too short', 12),
        'c_tok': N(V * d), 'c_pos': N(T * d), 'c_qkv': N(blk['qkv']), 'c_out': N(blk['out']), 'c_up': N(blk['up']), 'c_down': N(blk['down']), 'c_ln': N(blk['ln']), 'c_block': N(block), 'c_blocks': N(Ly * block), 'c_lnf': N(2 * d),
        'c_attn_pc': P(Ly * (blk['qkv'] + blk['out']) / size, 0), 'c_ffn_pc': P(Ly * (blk['up'] + blk['down']) / size, 0), 'c_emb_pc': P((V + T) * d / size, 0),
        'even': f'{100 / V:.3f}%', 'ln_vocab': f'{math.log(V):.2f}', 'un_loss': f"{pt['curve'][0]['test_loss']:.2f}" if pt else '?', 'pt_loss': f'{pt_loss:.2f}',
        'pt_ppl': f'{math.exp(pt_loss):.1f}', 'pt_ppl_round': round(math.exp(pt_loss)), 'pt_train_loss': f"{pt['curve'][-1]['train_loss']:.2f}" if pt else '?',
        'epochs': 4, 'batch': 32, 'batch_tokens': N(32 * T), 'pt_steps': N(pt.get('steps', 0)), 'pt_minutes': round(pt.get('minutes', 0)), 'pt_speed': N(round(pt['curve'][-1]['seen'] / pt['minutes'] / 60, -2)) if pt else '?',
        'lr': '0.001', 'warmup': 200, 'ft_examples': N(ft.get('examples', 0)), 'ft_steps': N(ft.get('steps', 0)), 'ft_minutes': round(ft.get('minutes', 0)), 'ft_lr': '0.0005', 'plen': 10,
        'n_eval': 300, 'pr_prompts': 16, 'pr_batch': 128, 'pr_kl': '0.05', 'mb': f'{size * 4 / 1e6:.1f}',
        'q_full': f"{A.get('quant', {}).get('full', 0):.3f}", 'q_small': f"{A.get('quant', {}).get('small', 0):.3f}",
        'total_minutes': round(pt.get('minutes', 0) + ft.get('minutes', 0) + pr.get('minutes', 0)), 'why_tokens': N(R.get('why', {}).get('base', {}).get('seen', 0)),
        's3_all3': P(ev(3, 'all_three') or 0, 0), 's2_all3': P(ev(2, 'all_three') or 0, 0), 'n_show': 6,
    }
    F['sample_story'] = html.escape(D['sample'])
    F['merges'] = ''.join(f'<div><span>{i}. “{html.escape(a).replace(" ", "·")}” + “{html.escape(b).replace(" ", "·")}” → “{html.escape(a + b).replace(" ", "·")}”</span><span>{N(n)}</span></div>' for i, a, b, n in D['merges'][:10])
    F['neighbors'] = ''.join(f'<div><span>{w}</span><span>{", ".join(f"{x} {v:.2f}" for x, v in near)}</span></div>' for w, near in A.get('neighbors', []))
    for k, v in A.get('worked', {}).items(): F['W_' + k] = f'{float(v):,.1f}' if k in ('exp', 'total') else v if k in ('scores', 'top', 'softmax', 'mix', 'card', 'tokens') else html.escape(str(v))
    # the bars and the stage table
    def bar_rows(rows):
        top = max(v for _, v, _ in rows) or 1
        return ''.join(f'<div{" class=pick" if us else ""}><p style="margin:0">{n}</p><span><i style="width:{100 * v / top:.1f}%"></i></span><b>{P(v, 0)}</b></div>' for n, v, us in rows)
    F['bars_ft'] = bar_rows([('After stage 1', ev(1, 'all_three') or 0, 0), ('After stage 2', ev(2, 'all_three') or 0, 1)]) + '<p class="small" style="margin:6px 0 0">Stories that used all 3 words.</p>'
    names = ['Before training', 'Stage 1, pretraining', 'Stage 2, fine-tuning', 'Stage 3, practice']
    F['table_stages'] = ''.join(f'<tr><td>{names[s]}</td><td class="n">{P(ev(s, "all_three"), 0)}</td><td class="n">{P(ev(s, "words_used"), 0)}</td><td class="n">{P(ev(s, "finished"), 0)}</td><td class="n">{P(ev(s, "repeats"), 0)}</td><td class="n">{E[str(s)]["test_loss"]:.2f}</td></tr>' for s in range(4) if str(s) in E)
    ex = lambda st, i, s='random words': E.get(str(st), {}).get(s, {}).get('examples', [{}] * 8)[i]
    F['ft_example_words'] = ', '.join(R.get('ft_example', {}).get('words', ['?'])); F['ft_example_story'] = html.escape(R.get('ft_example', {}).get('story', '?'))
    e1 = ex(2, R.get('show_index', 0)); F['ft_show_words'] = ', '.join(e1.get('words', [])); F['ft_show_story'] = mark(e1.get('text', ''), e1.get('words', []))
    F['final_examples'] = ''.join(f'<div><b>{", ".join(e["words"])}</b> ({e["used"]} of 3{"" if e["finished"] else ", did not finish"})<br>{mark(e["text"], e["words"])}</div>' for e in E.get('3', {}).get('random words', {}).get('examples', [])[:6])
    for k, v in R.get('text', {}).items(): F[k] = v
    # tests
    W = R.get('why', {}); base = W.get('base', {}).get('loss')
    cards = R.get('why_text', {})
    def why_card(title, kind, text, rows, unit='Test loss, lower is better:', fmt=lambda v: f'{v:.2f}'):
        top = max(v for _, v, _ in rows) or 1
        bars = ''.join(f'<div{" class=pick" if us else ""}><p style="margin:0">{n}</p><span><i style="width:{100 * v / top:.1f}%"></i></span><b>{fmt(v)}</b></div>' for n, v, us in rows)
        return f'<div class="why"><h3>{title}</h3><p><span class="k {"p" if kind == "choice" else "m"}">{"Our choice" if kind == "choice" else "Measured"}</span> {text}</p><p class="small" style="margin-top:8px">{unit}</p><div class="bars">{bars}</div></div>'
    if base and len(W) == 7:
        g = lambda k: W[k]['loss']
        F['why_cards'] = ''.join([
            why_card('Does attention matter?', 'measured', cards.get('attention', ''), [('With attention', g('base'), 1), ('Without', g('no-attention'), 0)]),
            why_card('How far back should it look?', 'measured', cards.get('context', ''), [('Short run, 256', R['context_test']['base'], 1), ('Short run, 32', R['context_test']['fair'], 0), ('Finished, 256', R['context_test']['final'], 1), ('Finished, cut to 32', R['context_test']['final32'], 0)], 'Test loss on tokens 33 to 256 of each piece, lower is better:') if 'context_test' in R else '',
            why_card('How big should it be?', 'choice', cards.get('size', ''), [(f"{W['small']['size'] / 1e6:.1f} million", g('small'), 0), (f"{W['base']['size'] / 1e6:.1f} million", g('base'), 1), (f"{W['big']['size'] / 1e6:.1f} million", g('big'), 0)]),
            why_card('Which learning rate?', 'choice', cards.get('lr', ''), [('0.0003', g('lr-0.0003'), 0), ('0.001', g('base'), 1), ('0.003', g('lr-0.003'), 0)])])
        X = R.get('why_eval', {}); wu = lambda k: X[k]['words_used']; pct = lambda v: f'{100 * v:.0f}%'
        if len(X) >= 4:
            F['why_cards'] += why_card('Stage 2: once or 3 times through?', 'choice', cards.get('sft', ''), [('Once, 0.0003', wu('sft-1x'), 0), ('3 times, 0.0005', E['2']['random words']['words_used'], 1)], 'Asked words used, higher is better:', pct)
            card = why_card('Stage 3: does the leash matter?', 'measured', cards.get('leash', ''), [('With leash', wu('practice-100'), 1), ('No leash', wu('no-leash'), 0), ('Bigger steps', wu('big-steps'), 0)], 'Asked words used after 100 steps, higher is better:', pct)
            top = max(X[k]['test_loss'] for k in ('practice-100', 'no-leash', 'big-steps'))
            extra = '<p class="small" style="margin-top:8px">Test loss on plain stories, lower is better:</p><div class="bars">' + ''.join(f'<div{" class=pick" if us else ""}><p style="margin:0">{n}</p><span><i style="width:{100 * X[k]["test_loss"] / top:.1f}%"></i></span><b>{X[k]["test_loss"]:.2f}</b></div>' for n, k, us in (('With leash', 'practice-100', 1), ('No leash', 'no-leash', 0), ('Bigger steps', 'big-steps', 0))) + '</div>'
            F['why_cards'] += card[:-6] + extra + '</div>'
    else: F['why_cards'] = '<p>The tests are still running.</p>'
    pos = A.get('position', {}); cols = {'final': 'var(--teal)', 'base': '#8b85d6', 'no-attention': 'var(--coral)'}; label = {'final': 'our model', 'base': 'short run, with attention', 'no-attention': 'short run, no attention'}
    F['pos_caption'] = R.get('text', {}).get('pos_caption', 'Average loss of the token at each position of the text, on 600 test stories.')
    # lists
    F['good_list'] = R.get('text', {}).get('good_list', ''); F['bad_list'] = R.get('text', {}).get('bad_list', '')
    F['numbers_list'] = ''.join(f'<p><strong>{a}</strong> <span class="k {k}">{ {"c": "Counted", "m": "Measured", "p": "Our choice", "s": "From a source"}[k]}</span> {b}</p>' for a, k, b in numbers(F, R))
    body = ''.join(open(os.path.join(ROOT, 'web', n)).read() for n in ('lesson_a.html', 'lesson_b.html', 'lesson_c.html'))
    body = fill(body, F)
    terms = {}
    for dt, dd in re.findall(r'<dt>(.*?)</dt><dd>(.*?)</dd>', body): terms.setdefault(dt, dd)
    body = body.replace('{{words_list}}', ''.join(f'<p><strong>{k}</strong> {v}</p>' for k, v in sorted(terms.items(), key=lambda x: x[0].lower())))
    left = set(re.findall(r'\{\{(\w+)\}\}', body))
    if left: print('NOT FILLED:', sorted(left))
    data = {'words': json.load(open(os.path.join(ROOT, 'data', 'words.json'))), 'pretrain': {'stories': pt.get('stories', []), 'curve': pt.get('curve', [])},
            'practice': {'curve': pr.get('curve', []), 'groups': pr.get('groups', [])}, 'position': {'at': list(range(256)), 'series': []}}
    smooth = lambda v: [sum(v[max(0, i - 4):i + 5]) / len(v[max(0, i - 4):i + 5]) if i > 3 else v[i] for i in range(len(v))]
    data['position'] = [{'name': label[k], 'color': cols[k], 'loss': [round(x, 3) for x in smooth(v)]} for k, v in pos.items()]
    data['position'] = {'series': data['position']}
    tk = json.load(open(os.path.join(ROOT, 'data', 'tokenizer.json'))); tk = {'tokens': tk['tokens'], 'merges': tk['merges']}
    head = f'''<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><title>How a story-writing AI learns</title>
<meta name="claude:search" content="A learning guide to a small GPT that writes children's stories, built and trained from zero. You can type three words and watch it write, cut text into tokens, see attention between words, and follow the math of one token. It explains pretraining, fine-tuning and reinforcement learning with GRPO in simple words, with real measured results.">
<meta name="viewport" content="width=device-width, initial-scale=1">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Fredoka:wght@500;600&family=Nunito+Sans:wght@400;600;700&display=swap" rel="stylesheet">
<style>
{open(os.path.join(ROOT, 'web', 'style.css')).read()}</style></head><body>
<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs><marker id="ar" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0L10 5L0 10z" fill="currentColor"/></marker></defs></svg>
'''
    js = lambda s: s.replace('</', '<\\/')
    tail = f'''<script>window.LESSON={js(json.dumps(data))};window.TOKEN_FILE={js(json.dumps(tk))};</script>
<script>{js(open(os.path.join(ROOT, 'web', 'gpt.js')).read())}</script>
<script>{js(open(os.path.join(ROOT, 'web', 'page.js')).read())}</script>
</body></html>
'''
    os.makedirs(os.path.join(out, 'nets'), exist_ok=True)
    open(os.path.join(out, 'index.html'), 'w').write(head + body + tail)
    print('wrote', os.path.join(out, 'index.html'), len(head + body + tail) // 1024, 'KB')

def _get(R, keys, default):
    for k in keys:
        if not isinstance(R, dict) or k not in R: return default
        R = R[k]
    return R
def mark(text, words):
    t = html.escape(text)
    return re.sub(r'\b(' + '|'.join(map(re.escape, words)) + r')\b', r'<span class="w">\1</span>', t, flags=re.I) if words else t
def fill(s, F): return re.sub(r'\{\{(\w+)\}\}', lambda m: str(F[m.group(1)]) if m.group(1) in F else m.group(0), s)
def numbers(F, R):
    return [(F['size'] + ' numbers', 'c', f"{F['c_tok']} + {F['c_pos']} + {F['layers']} × {F['c_block']} + {F['c_lnf']}, counted in the section about the count."),
            (F['vocab'] + ' tokens', 'p', 'The size of the vocabulary: common words fit in one token, and the token table stays small.'),
            ('95 + 1 + 1 starting tokens', 'c', 'Every printable letter, digit and sign, a new line, and the end token. The other ' + F['nmerges'] + ' come from merges.'),
            (F['d'] + ' numbers per token', 'p', 'The width of the model. The tests compare a smaller and a bigger one.') if False else (f"{F['d']} numbers per token", 'p', 'The width of the model. The tests compare a smaller and a bigger one.'),
            (f"{F['layers']} layers, {F['heads']} heads", 'p', 'Common shapes for a model this size. Not tested one by one.'),
            (f"{F['context']} tokens of context", 'p', f"{F['fit']} of the training stories fit with the request. The tests show what a shorter context costs."),
            (F['ffn'], 'p', 'The wider middle of the feed-forward part, 4 × 256, as in the first GPT models.'),
            ('√' + str(F['hd']), 'c', 'Attention divides each total by the square root of the head size, so that softmax does not give everything to one token.'),
            ('50,000 stories', 's', 'A part of TinyStories (Eldan and Li, 2023), from a copy on GitHub.'),
            (F['test'] + ' test stories', 'p', 'Picked at random and never trained on.'),
            (F['train_tokens'] + ' training tokens', 'm', f"{F['train']} stories cut by our tokenizer: about {F['lpt']} letters per token."),
            (F['ln_vocab'], 'c', 'ln(4,096): the loss of a model that gives every token the same chance.'),
            (F['un_loss'] + ' → ' + F['pt_loss'], 'm', 'Test loss before training and after stage 1.'),
            ('4 epochs, batch of 32 × 256', 'p', 'Four times through the stories fit into about an hour. We did not test more.'),
            ('0.001, 200 warm-up steps', 'p', 'The learning rate of stage 1. The tests compare 0.0003 and 0.003.'),
            ('0.1 weight decay, clip at 1', 'p', 'Common settings. Not tested.'),
            ('0.0005, 3 times through', 'p', 'Stage 2. Once through at 0.0003 taught it almost nothing about the words. 3 times did better, but the test loss rose, a sign it began to learn the stories by heart.'),
            (F['nwords'] + ' words to ask for', 'c', 'Small letters, not a glue word, one token, in at least 100 training stories.'),
            ('16 × 8 stories per step', 'p', 'Stage 3: 16 sets of words, 8 stories each. 8 is enough to compare and fast enough on 4 cores.'),
            ('1 ÷ 3 point per word', 'p', 'The reward. 0 if the story does not end or has fewer than 40 words.'),
            ('0.05', 'p', 'The strength of the KL leash in stage 3.'),
            ('0.00005', 'p', 'The learning rate in stage 3, a sixth of stage 2. Practice changes a model that already writes, so the steps are small.'),
            ('0.8', 'p', 'The temperature for all results and for this page. Practice itself uses 1.0.'),
            (f"{F['mb']} MB", 'c', F['size'] + ' numbers × 4 bytes. The page uses 1 byte per weight.')] + R.get('extra_numbers', [])

if __name__ == '__main__':
    collect() if sys.argv[1] == 'collect' else page(sys.argv[2])
