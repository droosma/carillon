# Cuts the stand-in name out of a recorded sentence, so that anybody's name can take its place.
#   .cache/voice/env/bin/python tools/voice/cut.py <dir> [jobs.json] [plan.json]
#   For every job with "cut": <id>.a.wav (before the name) and <id>.b.wav (after it); for the names themselves <id>.n.wav. Results in <dir>/cuts.json.
import json, os, re, sys
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.abspath(os.path.join(HERE, '../../.cache/voice')); os.environ.setdefault('TORCH_HOME', ROOT + '/models/torch')
import numpy as np, soundfile as sf, torch, torchaudio
import torchaudio.functional as F
os.nice(5); torch.set_num_threads(4)
if torch.cuda.is_available(): torch.cuda.set_per_process_memory_fraction(0.4, 0)
from speak import number  # the same words for the same figures

BUNDLE = torchaudio.pipelines.WAV2VEC2_ASR_BASE_960H; DEV = 'cuda:0' if torch.cuda.is_available() else 'cpu'; M = BUNDLE.get_model(dl_kwargs={'progress': False}).to(DEV).eval(); LAB = {c: i for i, c in enumerate(BUNDLE.get_labels())}
def letters(t):
    import unicodedata
    t = unicodedata.normalize('NFKD', t).encode('ascii', 'ignore').decode(); t = re.sub(r'\d+', lambda m: number(int(m[0])), t); t = re.sub(r"[^A-Za-z' ]+", ' ', t.replace('-', ' ')).upper(); return [w for w in t.split() if re.search('[A-Z]', w)]
def spans(x, sr, words):
    """Where each word begins and ends, in seconds, and how sure that is."""
    y = F.resample(torch.tensor(x), sr, 16000).to(DEV)[None]
    with torch.inference_mode(): e, _ = M(y); e = torch.log_softmax(e, -1)
    seq, at = [], []
    for w in words:
        if seq: seq.append(LAB['|'])
        at.append((len(seq), len(seq) + len(w))); seq += [LAB[c] for c in w]
    if e.shape[1] <= len(seq): return None
    a, s = F.forced_align(e, torch.tensor([seq], device=DEV), blank=0); t = F.merge_tokens(a[0], s[0].exp()); k = y.shape[1] / e.shape[1] / 16000
    return [(t[i].start * k, t[j - 1].end * k, float(np.mean([q.score for q in t[i:j]]))) for i, j in at] if len(t) == len(seq) else None
def quiet(x, sr, lo, hi):
    """The quietest moment between two times."""
    n = int(sr * 0.006); lo, hi = max(0, int(lo * sr)), min(len(x), int(hi * sr))
    if hi - lo < n * 2: return (lo + hi) // 2, 1.0
    e = np.convolve(x[lo:hi] ** 2, np.ones(n) / n, 'same'); i = int(np.argmin(e)); return lo + i, float(np.sqrt(e[i]))
def soft(x, sr, a=0.004, b=0.006):
    x = x.copy(); i, k = int(sr * a), int(sr * b)
    if len(x) > i + k: x[:i] *= np.linspace(0, 1, i); x[-k:] *= np.linspace(1, 0, k)
    return x
def trim(x, sr, level=0.003):
    on = np.where(np.abs(x) > level)[0]; return x[max(0, on[0] - int(sr * 0.003)): on[-1] + int(sr * 0.003)] if len(on) else x[:0]

def cut(x, sr, text, name):
    """Before the name, the name, after the name; with the pitch of the name and how clean the cuts are."""
    w, target = letters(text), letters(name); own = [target[0] + "'S"] if len(target) == 1 else []; s = spans(x, sr, w)
    if not s: return None
    i = next((k for k in range(len(w)) if w[k:k + len(target)] == target or w[k:k + 1] == own), None)
    if i is None: return None
    j = i + (1 if w[i:i + 1] == own else len(target)) - 1; before = s[i - 1][1] if i else 0.0; after = s[j + 1][0] if j + 1 < len(w) else len(x) / sr
    p, pe = quiet(x, sr, max(before - 0.02, s[i][0] - 0.09), s[i][0] + 0.02) if i else (0, 0.0); q, qe = quiet(x, sr, s[j][1] - 0.02, min(after + 0.03, s[j][1] + 0.16)) if j + 1 < len(w) else (len(x), 0.0)
    if w[i:i + 1] == own and target == ['KIT']: q, qe = quiet(x, sr, s[j][1] - 0.02, min(after + 0.03, s[j][1] + 0.16)) if j + 1 < len(w) else (len(x), 0.0)
    mid = x[p:q]; return dict(a=soft(trim(x[:p], sr), sr) if i else None, n=soft(trim(mid, sr), sr), b=soft(trim(x[q:], sr), sr) if j + 1 < len(w) else None, sure=s[i][2], leak=max(pe, qe), pitch=pitch(mid, sr))
def pitch(x, sr):
    """Middle pitch of the voiced part, by autocorrelation."""
    n, out = int(sr * 0.04), []
    for i in range(0, len(x) - n, n // 2):
        f = x[i:i + n] - np.mean(x[i:i + n]); e = np.sqrt(np.mean(f * f))
        if e < 0.02: continue
        c = np.correlate(f, f, 'full')[n - 1:]; lo, hi = sr // 320, sr // 60; k = lo + int(np.argmax(c[lo:hi]))
        if c[k] > 0.45 * c[0]: out.append(sr / k)
    return round(float(np.median(out)), 1) if out else 0.0

if __name__ == '__main__':
    d = sys.argv[1]; jobs = json.load(open(sys.argv[2] if len(sys.argv) > 2 else ROOT + '/jobs.json')); plan = json.load(open(sys.argv[3] if len(sys.argv) > 3 else ROOT + '/plan.json')); owner = {j: (k, n) for k, l in plan['names'].items() for n, j in enumerate(l)}; out = {}
    for j in jobs:
        f = f"{d}/{j['id']}.wav"
        if not j.get('cut') or not os.path.exists(f): continue
        x, sr = sf.read(f, dtype='float32'); r = cut(x, sr, j['t'], plan['spoken'][owner[j['id']][0]] if j['id'] in owner else 'Kit')
        if not r: out[j['id']] = dict(ok=False); continue
        for k in (['n'] if j['id'] in owner else ['a', 'b']):
            if r[k] is not None and len(r[k]) > sr * 0.05: sf.write(f"{d}/{j['id']}.{k}.wav", r[k], sr)
        out[j['id']] = dict(ok=r['sure'] > 0.25 and r['leak'] < 0.03, sure=round(r['sure'], 2), leak=round(r['leak'], 4), pitch=r['pitch'], name=owner.get(j['id'], [None])[0])
    json.dump(out, open(d + '/cuts.json', 'w'), indent=0); good = [r for r in out.values() if r['ok']]; print(f"{len(out)} cuts, {len(good)} clean; how sure {np.mean([r['sure'] for r in out.values() if 'sure' in r]):.2f}, leak {np.mean([r['leak'] for r in out.values() if 'leak' in r]):.4f}")
