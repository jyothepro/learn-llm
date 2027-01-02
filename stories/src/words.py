# Makes the word list for the "Words:" prompts. A word is on the list if it is one token (with its space),
# written in small letters, not a small glue word like "the", and found in at least 100 training stories.
import collections, json, re, sys
sys.path.insert(0, __file__.rsplit('/', 1)[0]); from tokenizer import Tokenizer
GLUE = set('''a an the and or but so if then than that this these those there here it its it's is was were are be been being am do does did done have has had
he she they we you i me him her them us my your his their our mine yours hers theirs ours who what when where why how which whom
to of in on at by for with from up down out over under into onto off about after before again all any each every some no not nor
very too also just only can could will would shall should may might must said says say told one two three four five first next last
yes oh okay ok now then once upon time day days away back around because while until as let lets get got go went gone come came'''.split())
t = Tokenizer(sys.argv[2]); stories = json.load(open(sys.argv[1]))['train']
small, big, where = collections.Counter(), collections.Counter(), collections.Counter()
for s in stories:
    found = re.findall(r"[A-Za-z]+", s)
    for w in found: (small if w.islower() else big)[w.lower()] += 1
    for w in set(x for x in found if x.islower()): where[w] += 1
words = sorted(w for w in where if where[w] >= 100 and w not in GLUE and len(w) >= 3
               and small[w] > 4 * big[w] and len(t.encode(' ' + w)) == 1)
json.dump(words, open(sys.argv[3], 'w'))
print(len(words), 'words, for example', words[::len(words) // 20])
