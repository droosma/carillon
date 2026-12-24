# Puts the recordings into files the game can fetch: public/voice/<pack>.mp3 and public/voice/index.json.
#   .cache/voice/env/bin/python tools/voice/pack.py <dir with recordings>
# A pack is one long mp3 made of many short ones; the index says where each begins. Lines whose recording is missing or failed are left out: the
# game then shows the text and says nothing.
import json, os, sys, glob
import lameenc, numpy as np, soundfile as sf
HERE = os.path.dirname(os.path.abspath(__file__)); TOP = os.path.abspath(os.path.join(HERE, '../..')); ROOT = TOP + '/.cache/voice'; OUT = TOP + '/public/voice'; D = sys.argv[1]
RATE = int(os.environ.get('KBPS', '40')); AIM = 900_000 # bytes in a file, more or less
plan = json.load(open(ROOT + '/plan.json')); cuts = json.load(open(D + '/cuts.json')) if os.path.exists(D + '/cuts.json') else {}; heard = json.load(open(D + '/heard.json')) if os.path.exists(D + '/heard.json') else {}
bad = {k for k, v in heard.items() if (v.get('miss') or 0) > 0.2}; os.makedirs(OUT, exist_ok=True); [os.remove(f) for f in glob.glob(OUT + '/*.mp3')]

def mp3(name):
    f = f'{D}/{name}.wav'
    if not os.path.exists(f): return None
    x, sr = sf.read(f, dtype='float32'); pad = np.zeros(int(sr * 0.03), dtype=np.float32); x = np.concatenate([pad, x, pad]); e = lameenc.Encoder(); e.set_bit_rate(RATE); e.set_in_sample_rate(sr); e.set_channels(1); e.set_quality(2); e.silence()
    return bytes(e.encode((np.clip(x, -1, 1) * 32767).astype('<i2').tobytes()) + e.flush())
class Pack:
    def __init__(s, name): s.name, s.data, s.at = name, bytearray(), {}
    def put(s, name):
        if name in s.at: return s.at[name]
        b = mp3(name)
        if b is None: return None
        s.at[name] = [len(s.data), len(b)]; s.data += b; return s.at[name]
def fine(j): return j not in bad and os.path.exists(f'{D}/{j}.wav')
def items(p, steps):
    out = []
    for s in steps:
        if 'n' in s:
            c = cuts.get(s['j'])
            if not c or not c['ok'] or s['j'] in bad: return None
            e = dict(n=s['n'], at=s['at']); a, b = p.put(s['j'] + '.a'), p.put(s['j'] + '.b')
            if a: e['a'] = a
            if b: e['b'] = b
            if s.get('own'): e['own'] = 1
            out.append(e)
        elif 'w' in s:
            o = {k: p.put(j) for k, j in s['o'].items() if fine(j)}
            if not o: return None
            out.append(dict(w=s['w'], o=o))
        else:
            if not fine(s['j']): return None
            c = p.put(s['j']); out.append(dict(c=c, **({'v': s['v']} if 'v' in s else {})))
    return out
packs, lines, lost, seconds = [], {}, 0, 0; order = {}
for l in plan['plans']: order.setdefault(l['pack'], []).append(l)
now = None
for scene, group in order.items():
    if now is None or len(now.data) > AIM: now = Pack(f'v{len(packs) + 1:03d}'); packs.append(now)
    for l in group:
        r = items(now, l['steps'])
        if r: lines[l['key']] = [packs.index(now), r]
        else: lost += 1
names = Pack('names'); bank = {}
for k, js in plan['names'].items():
    got = [names.put(j + '.n') if cuts.get(j, {}).get('ok') else None for j in js]; first = next((g for g in got if g), None)
    if first: bank[k] = [g or first for g in got]
for p in packs + [names]: open(f'{OUT}/{p.name}.mp3', 'wb').write(p.data)
json.dump(dict(packs=[p.name for p in packs], lines=lines, names=bank), open(OUT + '/index.json', 'w'), separators=(',', ':'))
total = sum(len(p.data) for p in packs) + len(names.data); print(f'{len(lines)} lines in {len(packs)} files, {total / 1e6:.1f} MB, about {total * 8 / RATE / 1000 / 60:.0f} minutes; {lost} lines without a voice; {len(bank)} names; index {os.path.getsize(OUT + "/index.json") / 1000:.0f} KB')
