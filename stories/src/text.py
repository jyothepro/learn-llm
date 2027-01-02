# The sentences of the guide that depend on results. Run after `build.py collect`.
import json, os, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); R = json.load(open(os.path.join(ROOT, 'results.json')))
E_, W, pr = R['eval'], R['why'], R['practice']; ev = lambda s, k, part='random words': E_[str(s)][part].get(k, 0)
P = lambda v, d=0: f'{100 * v:.{d}f}%'
X = R.get('why_eval', {})
R['ft_example'] = {'words': ['climb', 'pond', 'happy'], 'story': 'Once there was a girl and her name was Daisy. Daisy wanted to reach the pond. She came to a hill and saw the pond.'}
R['show_index'] = 0
t = R['text'] = {}
t['ft_story_say'] = (f"It helped, but less than we hoped: words used went from {P(ev(1, 'words_used'))} to {P(ev(2, 'words_used'))}, and all three only {P(ev(2, 'all_three'), 1)} of the time. "
                     "Stage 2 did teach the form: nearly every story now starts like a real story and ends by itself. Here is its story for the first word set of the test:")
t['pr_caption'] = f"While practicing, at temperature 1.0, averaged over 10 steps. Each step is 128 stories. {pr['steps']} steps took {round(pr['minutes'])} minutes."
t['pr_say'] = (f"Practice more than doubled how often it uses the asked words, from {P(ev(2, 'words_used'))} to {P(ev(3, 'words_used'))}, and all three went from {P(ev(2, 'all_three'), 1)} to {P(ev(3, 'all_three'), 1)}. "
               f"For word sets taken from real test stories, which fit together better, all three went from {P(ev(2, 'all_three', 'test stories'), 1)} to {P(ev(3, 'all_three', 'test stories'), 1)}. "
               f"But look at how it did it. It says an asked word a little more often than before: an asked word that it used appeared {ev(2, 'mentions'):.1f} times per story after stage 2 and {ev(3, 'mentions'):.1f} times after stage 3, and sometimes far more: “The desk had many desks and many desks.” "
               "The score only checks that a word is there, so this is a small case of reward hacking. Without the leash it was a big one: see the tests. A better score would also check that the story makes sense, and big models get that from a reward model trained on people’s choices. "
               f"The test loss on plain stories rose a little, from {E_['2']['test_loss']:.2f} to {E_['3']['test_loss']:.2f}: it got better at the task and a bit worse at ordinary stories.")
t['pos_caption'] = (f"Averaged over 9 neighbouring positions. At position 100, the loss was {R['analysis']['position']['final'][99]:.2f} for our model, "
                    f"{R['analysis']['position']['base'][99]:.2f} for the short run with attention and {R['analysis']['position']['no-attention'][99]:.2f} for the short run without it.")
t['good_list'] = ''.join(f'<li>{x}</li>' for x in [
    'Its sentences are nearly always real English, with full stops, quotes and commas in the right places.',
    f"It knows how these stories go: someone wants something, there is a problem, and it ends. {P(ev(3, 'finished'), 1)} of its stories end by themselves.",
    'It keeps a name going: if the girl is Lily in the first line, she is usually still Lily later.',
    f"After stage 3 it uses {P(ev(3, 'words_used'))} of the asked words, and all three in {P(ev(3, 'all_three'))} of stories for random word sets."])
t['bad_list'] = ''.join(f'<li>{x}</li>' for x in [
    'Things happen without a reason, and people change: a little girl “became an adorable dress”, and a girl named Caren is suddenly called “he”.',
    f"It repeats the asked word too often, a side effect of the practice score. {P(ev(3, 'repeats'))} of its stories repeat a whole sentence.",
    'It forgets hard words. A set like “wearing, harmless, reward” is too much for it.',
    'It cannot follow anything but “Words:”. Ask it a question and it just writes a story.'])
why = R['why_text'] = {}
g = lambda k: W[k]['loss']
XE = R.get('why_eval', {})
why['attention'] = f"The same model with attention taken out, trained the same way, ended at a test loss of {g('no-attention'):.2f} against {g('base'):.2f}. It was faster ({W['no-attention']['minutes']:.0f} minutes against {W['base']['minutes']:.0f}), but it cannot link a word to anything before it."
C = R.get('context_test', {})
why['context'] = (f"All scores are on the same tokens: the 33rd to the 256th of each piece of test text. In a short run, a copy that can only see the last 32 tokens did better than ours: {C.get('fair', 0):.2f} against {C.get('base', 0):.2f}. Early in training, a model learns from the words just before first. "
                  f"But the finished model does use words further back: when we let it see only the last 32 tokens, its loss on the same tokens rose from {C.get('final', 0):.2f} to {C.get('final32', 0):.2f}. "
                  "A first try of this test gave the short copy 8 times more steps, so we threw that result away.") if C else ''

why['size'] = (f"With the same {W['base']['seen'] / 1e6:.1f} million tokens, the small model reached {g('small'):.2f} in {W['small']['minutes']:.0f} minutes, ours {g('base'):.2f} in {W['base']['minutes']:.0f}, and the big one {g('big'):.2f} in {W['big']['minutes']:.0f}. "
               "Bigger was better but slower. Ours was the biggest that trained 4 times through the stories in about an hour.")
why['lr'] = (f"0.0003 reached {g('lr-0.0003'):.2f}, 0.001 reached {g('base'):.2f}, and 0.003 reached {g('lr-0.003'):.2f}, in the same short run. So our 0.001 was not the best here. "
             "We ran this test after the real training, and we did not train again with 0.003. Big steps often win in short runs and can cause trouble in long ones, so we do not know if it would have won over 4 times through the stories.")
json.dump(R, open(os.path.join(ROOT, 'results.json'), 'w'), indent=1); print('text added')

if XE:
    why['sft'] = (f"Once through at 0.0003: asked words used {P(XE['sft-1x']['words_used'])}, all three {P(XE['sft-1x']['all_three'], 1)}, test loss {XE['sft-1x']['test_loss']:.2f}. "
                  f"3 times at 0.0005: {P(ev(2, 'words_used'))}, {P(ev(2, 'all_three'), 1)}, and test loss {E_['2']['test_loss']:.2f}. More training helped with the words, but the rising test loss shows it began to learn its stories by heart.")
    nl, pl, bs = XE['no-leash'], XE['practice-100'], XE['big-steps']
    why['leash'] = (f"Three runs of 100 practice steps from the same start. With the leash, words used went to {P(pl['words_used'])}. "
                    f"Without it, they went to {P(nl['words_used'])}, and all three to {P(nl['all_three'])}. That looks like a win, but read the stories: “He painted eyes and painted through stars. Then he painted broke his belt tight smoothly.” "
                    f"The test loss on plain stories jumped from {pl['test_loss']:.2f} to {nl['test_loss']:.2f}. It learned to stuff the words in and forgot how to write. That is reward hacking, and the leash is what stops it. "
                    f"With the leash and 4 times bigger steps: words used {P(bs['words_used'])}, test loss {bs['test_loss']:.2f}.")
    json.dump(R, open(os.path.join(ROOT, 'results.json'), 'w'), indent=1)
