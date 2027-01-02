# The "Words:" task used in stages 2 and 3, and the score (reward) for a story.
import json, random, re
from common import TOK, ROOT, os
WORDS = json.load(open(os.path.join(ROOT, 'data', 'words.json'))); LISTED = set(WORDS)
def prompt(words): return TOK.encode('Words: ' + ', '.join(words) + '\n')        # always 10 tokens, because every listed word is one token
def words_in(story): return set(re.findall(r"[a-z]+", story.lower()))
def pick_from(story, rng):
    """Three listed words that really are in the story, in a random order. None if there are fewer than 3."""
    have = sorted(words_in(story) & LISTED)
    return rng.sample(have, 3) if len(have) >= 3 else None
def random_words(rng): return rng.sample(WORDS, 3)

def score(story_ids, words, finished=None):
    """The reward. One third of a point for each asked word that is in the story.
    Zero if the story never ends (no end token) or has fewer than 40 words, so it cannot win by cheating."""
    if finished is None: finished = len(story_ids) > 0 and story_ids[-1] == TOK.end
    text = TOK.decode(story_ids); n = len(text.split())
    used = sum(w in words_in(text) for w in words)
    return {'reward': used / 3 if finished and n >= 40 else 0.0, 'used': used, 'finished': bool(finished), 'length': n, 'text': text}

def repeats(text):
    """True if some sentence of 4 or more words appears twice. Small models often loop like this."""
    s = [x.strip().lower() for x in re.split(r'[.!?\n]', text) if len(x.split()) >= 4]
    return len(s) != len(set(s))
