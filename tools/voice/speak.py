# Makes the recordings. Runs in its own environment: .cache/voice/env/bin/python tools/voice/speak.py <what> ...
#   design [voice ...]        a reference recording for every voice in voices.json, a few takes each, the clearest one is kept
#   speak <jobs.json> <dir>   jobs: [{ "id", "voice", "t" }]; writes <dir>/<id>.wav, skips what is there
#   hear <dir> [jobs.json]    listens to recordings and writes <dir>/heard.json: what a recogniser understood, and how well it fits
#   mend <dir> <jobs.json> [rounds]   makes again whatever was not understood, or is far too slow or too fast, and keeps the better one
import json, os, re, sys, time, unicodedata
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.abspath(os.path.join(HERE, '../../.cache/voice'))
os.environ.setdefault('HF_HOME', ROOT + '/models'); os.environ.setdefault('HF_HUB_OFFLINE', '1'); os.environ.setdefault('TOKENIZERS_PARALLELISM', 'false')
import numpy as np, soundfile as sf, torch
os.nice(5); torch.set_num_threads(4)
# the same card draws the user's screen: never take all of it
if torch.cuda.is_available(): torch.cuda.set_per_process_memory_fraction(float(os.environ.get('SHARE', '0.66')), 0)
TAKES = int(os.environ.get('TAKES', '2')); VOICES = json.load(open(HERE + '/voices.json')); REFS = ROOT + '/refs'

def local(name):
    """Where a downloaded model lies. Asking the hub by name would go online."""
    d = f"{os.environ['HF_HOME']}/hub/models--{name.replace('/', '--')}/snapshots"; return f'{d}/{sorted(os.listdir(d))[-1]}'
def model(kind):
    from qwen_tts import Qwen3TTSModel
    return quicken(Qwen3TTSModel.from_pretrained(local(f'Qwen/Qwen3-TTS-12Hz-1.7B-{kind}'), device_map='cuda:0', dtype=torch.bfloat16, attn_implementation='sdpa'))

def quicken(m):
    """The fifteen finer layers of every frame come from a small network of five blocks. The library starts a whole text generator for each frame;
    this runs the blocks directly and picks in the same way. The speech decoder takes one recording at a time, which keeps the memory low."""
    import torch.nn.functional as N
    talker = m.model.talker; cp = talker.code_predictor; net = cp.model; layers = list(net.layers); emb = net.get_input_embeddings(); cfg = cp.config; heads, kv = cfg.num_attention_heads, cfg.num_key_value_heads; dim = getattr(cfg, 'head_dim', None) or cfg.hidden_size // heads; steps = talker.config.num_code_groups - 1
    dev = next(net.parameters()).device; dt = next(net.parameters()).dtype
    with torch.no_grad(): cos, sin = net.rotary_emb(torch.zeros(1, 1, 1, device=dev, dtype=dt), torch.arange(steps + 1, device=dev)[None])
    cos, sin = cos[:, None], sin[:, None]
    def turn(x, a, b): h = dim // 2; r = torch.cat((-x[..., h:], x[..., :h]), -1); return x * cos[:, :, a:b] + r * sin[:, :, a:b]
    class Out: pass
    def run(inputs_embeds, noise, top_k, temperature):
        """All fifteen layers of one frame. Picking the largest of (score + noise) is the same as rolling dice with these odds."""
        x = cp.small_to_mtp_projection(inputs_embeds); B = x.shape[0]; K = [None] * len(layers); V = [None] * len(layers); out = []; at = 0
        for i in range(steps):
            T = x.shape[1]
            for n, l in enumerate(layers):
                s = l.self_attn; h = l.input_layernorm(x); q = turn(s.q_norm(s.q_proj(h).view(B, T, heads, dim)).transpose(1, 2), at, at + T); k = turn(s.k_norm(s.k_proj(h).view(B, T, kv, dim)).transpose(1, 2), at, at + T); v = s.v_proj(h).view(B, T, kv, dim).transpose(1, 2)
                if at: k, v = torch.cat((K[n], k), 2), torch.cat((V[n], v), 2)
                K[n], V[n] = k, v; g = heads // kv; a = N.scaled_dot_product_attention(q, k.repeat_interleave(g, 1), v.repeat_interleave(g, 1), is_causal=T > 1)
                x = x + s.o_proj(a.transpose(1, 2).reshape(B, T, heads * dim)); x = x + l.mlp(l.post_attention_layernorm(x))
            at += T; z = cp.lm_head[i](net.norm(x[:, -1])).float()
            if noise is not None: z = z / temperature; z = z.masked_fill(z < torch.topk(z, top_k)[0][:, -1:], -float('inf')) + noise[i]
            c = z.argmax(-1, keepdim=True)
            out.append(c); x = cp.small_to_mtp_projection(emb[i](c))
        return torch.cat(out, -1)
    # The card is handed thousands of tiny orders for every frame, one by one. Recorded once, they are a single order.
    tapes = {}
    @torch.no_grad()
    def generate(inputs_embeds, max_new_tokens=None, do_sample=True, top_p=1.0, top_k=50, temperature=0.9, **_):
        r = Out(); B = inputs_embeds.shape[0]; key = (B, do_sample, top_k, temperature)
        if key not in tapes:
            if len(tapes) > 12: tapes.clear(); torch.cuda.empty_cache()
            x = inputs_embeds.clone(); noise = torch.zeros(steps, B, cp.lm_head[0].out_features, device=dev) if do_sample else None; run(x, noise, top_k, temperature); torch.cuda.synchronize(); g = torch.cuda.CUDAGraph()
            with torch.cuda.graph(g): y = run(x, noise, top_k, temperature)
            tapes[key] = (x, noise, g, y)
        x, noise, g, y = tapes[key]; x.copy_(inputs_embeds)
        if noise is not None: noise.exponential_().clamp_(1e-12).log_().neg_()
        g.replay(); r.sequences = y.clone(); return r
    m.slow = cp.generate; cp.generate = generate; whole = m.model.speech_tokenizer.decode

    # ---- the large network, and one whole frame of speech as a single order ----
    big = talker.model; blocks = list(big.layers); tc = talker.config; H, HK = tc.num_attention_heads, tc.num_key_value_heads; D = getattr(tc, 'head_dim', None) or tc.hidden_size // H; voc = tc.vocab_size; G = H // HK; ROOM = 4096
    with torch.no_grad(): C, S = big.rotary_emb(torch.zeros(1, 1, 1, device=dev, dtype=dt), torch.arange(ROOM, device=dev)[None, None].expand(3, 1, -1)); C, S = C[0, 0], S[0, 0]
    def spin(x, c, s): h = D // 2; return x * c + torch.cat((-x[..., h:], x[..., :h]), -1) * s
    def through(x, pos, K, V, where, mask):
        """The large network over new moments x, with everything before them in K and V."""
        B, T = x.shape[:2]; c, s = C[pos][:, None].to(x.dtype), S[pos][:, None].to(x.dtype)
        for n, l in enumerate(blocks):
            a = l.self_attn; h = l.input_layernorm(x); q = spin(a.q_norm(a.q_proj(h).view(B, T, H, D)).transpose(1, 2), c, s); k = spin(a.k_norm(a.k_proj(h).view(B, T, HK, D)).transpose(1, 2), c, s); v = a.v_proj(h).view(B, T, HK, D).transpose(1, 2)
            K[n].index_copy_(2, where, k); V[n].index_copy_(2, where, v); o = N.scaled_dot_product_attention(q, K[n].repeat_interleave(G, 1), V[n].repeat_interleave(G, 1), attn_mask=mask); x = x + a.o_proj(o.transpose(1, 2).reshape(B, T, H * D)); x = x + l.mlp(l.post_attention_layernorm(x))
        return big.norm(x)
    reel = {}
    @torch.no_grad()
    def utter(inputs_embeds, attention_mask, trailing_text_hidden, tts_pad_embed, max_new_tokens, min_new_tokens=2, do_sample=True, top_k=50, top_p=1.0, temperature=0.9, subtalker_dosample=True, subtalker_top_k=50, subtalker_top_p=1.0, subtalker_temperature=0.9, eos_token_id=None, repetition_penalty=1.05, suppress_tokens=(), **_):
        B, L, W = inputs_embeds.shape; M = -(-(L + max_new_tokens + 1) // 128) * 128; key = (B, M, do_sample, top_k, temperature, subtalker_top_k, subtalker_temperature, repetition_penalty); E0 = talker.get_input_embeddings(); minus = -float('inf')
        def choose(z, w):
            z = z.float(); z = torch.where(w['seen'], torch.where(z < 0, z * repetition_penalty, z / repetition_penalty), z).masked_fill(w['never'], minus); z = torch.where(w['early'] & (w['step'] + 1 < min_new_tokens), torch.full_like(z, minus), z)
            if do_sample: z = z / temperature; z = z.masked_fill(z < torch.topk(z, top_k)[0][:, -1:], minus) + w['dice']
            t = z.argmax(-1, keepdim=True); t = torch.where(w['done'], torch.full_like(t, eos_token_id), t); w['seen'].scatter_(1, t, True); w['done'].logical_or_(t == eos_token_id); return t
        def frame(w):
            first = E0(w['tok']); fine = run(torch.cat((w['hid'], first), 1), w['fine'], subtalker_top_k, subtalker_temperature); x = first + sum(emb[i](fine[:, i:i + 1]) for i in range(steps)) + w['text'].index_select(1, torch.clamp(w['step'], max=w['last']))
            w['out'].index_copy_(1, w['step'], torch.cat((w['tok'], fine), 1)[:, None]); w['mask'].index_fill_(3, w['at'], True); h = through(x, w['base'] + w['step'][None], w['K'], w['V'], w['at'], w['mask']); w['step'].add_(1); t = choose(talker.codec_head(h)[:, -1], w); w['tok'].copy_(t); w['hid'].copy_(h); w['at'].add_(1)
        if key not in reel:
            reel.clear(); torch.cuda.empty_cache(); w = dict(K=[torch.zeros(B, HK, M, D, device=dev, dtype=dt) for _ in blocks], V=[torch.zeros(B, HK, M, D, device=dev, dtype=dt) for _ in blocks], mask=torch.zeros(B, 1, 1, M, dtype=torch.bool, device=dev), tok=torch.zeros(B, 1, dtype=torch.long, device=dev), hid=torch.zeros(B, 1, W, device=dev, dtype=dt), step=torch.zeros(1, dtype=torch.long, device=dev), at=torch.zeros(1, dtype=torch.long, device=dev), base=torch.zeros(B, 1, dtype=torch.long, device=dev), last=torch.zeros(1, dtype=torch.long, device=dev), text=torch.zeros(B, 512, W, device=dev, dtype=dt), out=torch.zeros(B, M, steps + 1, dtype=torch.long, device=dev), seen=torch.zeros(B, voc, dtype=torch.bool, device=dev), done=torch.zeros(B, 1, dtype=torch.bool, device=dev), never=torch.zeros(1, voc, dtype=torch.bool, device=dev), early=torch.zeros(1, voc, dtype=torch.bool, device=dev), dice=torch.zeros(B, voc, device=dev), fine=torch.zeros(steps, B, cp.lm_head[0].out_features, device=dev) if subtalker_dosample and do_sample else None)
            w['never'][0, list(suppress_tokens)] = True; w['early'][0, eos_token_id] = True; reel[key] = [w, None]
        w, g = reel[key]; am = attention_mask.bool(); pos = (attention_mask.long().cumsum(-1) - 1).clamp(min=0); Q = trailing_text_hidden.shape[1]
        def begin():
            for k in ('step', 'seen', 'done', 'mask'): w[k].zero_()
            w['mask'][:, 0, 0, :L] = am; w['at'].fill_(L); w['base'].copy_(attention_mask.long().sum(-1, keepdim=True)); w['text'][:, :Q].copy_(trailing_text_hidden); w['text'][:, Q:Q + 1].copy_(tts_pad_embed.view(1, 1, -1).expand(B, 1, -1)); w['last'].fill_(Q)
            full = torch.zeros(B, 1, L, M, dtype=torch.bool, device=dev); full[:, 0, :, :L] = torch.ones(L, L, dtype=torch.bool, device=dev).tril() & am[:, None]; full[:, 0, torch.arange(L), torch.arange(L)] = True
            h = through(inputs_embeds.to(dt), pos, w['K'], w['V'], torch.arange(L, device=dev), full); w['hid'].copy_(h[:, -1:]); w['step'].fill_(-1)
            if do_sample: w['dice'].exponential_().clamp_(1e-12).log_().neg_()
            w['step'].add_(1); keep = w['step'].clone(); w['step'].fill_(-1); w['tok'].copy_(choose(talker.codec_head(h)[:, -1], w)); w['step'].copy_(keep)
        begin()
        if g is None: # the first time: once to warm up, once for the tape, and then from the beginning
            frame(w); torch.cuda.synchronize(); g = torch.cuda.CUDAGraph()
            with torch.cuda.graph(g): frame(w)
            reel[key][1] = g; begin()
        n = 0
        while n < max_new_tokens - 1:
            if do_sample: w['dice'].exponential_().clamp_(1e-12).log_().neg_()
            if w['fine'] is not None: w['fine'].exponential_().clamp_(1e-12).log_().neg_()
            g.replay(); n += 1
            if n % 8 == 0 and bool(w['done'].all()): break
        r = Out(); codes = w['out'][:, :n].clone(); z = torch.zeros(B, 1, 1, device=dev); r.hidden_states = [((z,), codes[:, i]) for i in range(n)]; return r
    m.slow_talk = talker.generate; talker.generate = utter
    prefix = m.prefix = {}; FRAME = 1920 # samples in one step of speech
    def decode(e):
        if not isinstance(e, list): return whole(e)
        out = []
        for x in e:
            c = x['audio_codes']; skip = max(0, prefix.get('n', {}).get(c.shape[0] and int(c[:8].sum()), 0) - 25); w, sr = whole([dict(audio_codes=c[skip:])]); out.append(np.concatenate([np.zeros(skip * FRAME, dtype=np.float32), np.asarray(w[0], dtype=np.float32)]))
        return out, sr
    m.model.speech_tokenizer.decode = decode; return m

def tidy(w, sr):
    """No silence at the ends, one loudness for everybody, never clipped."""
    w = np.asarray(w, dtype=np.float32); n = int(sr * 0.01); e = np.sqrt(np.convolve(w * w, np.ones(n) / n, 'same')); on = np.where(e > max(0.004, e.max() * 0.02))[0]
    if len(on) == 0: return w
    w = w[max(0, on[0] - int(sr * 0.04)): min(len(w), on[-1] + int(sr * 0.12))]; f = int(sr * 0.012); w[:f] *= np.linspace(0, 1, f); w[-f:] *= np.linspace(1, 0, f)
    k = int(sr * 0.4); p = np.array([np.mean(w[i:i + k] ** 2) for i in range(0, max(1, len(w) - k), k // 2)] or [np.mean(w * w)]); loud = np.sqrt(np.mean(p[p > p.max() * 0.05])); w = w * (0.1 / max(1e-5, loud)); top = np.abs(w).max()
    return w * (0.97 / top) if top > 0.97 else w

ONES = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(); TENS = '_ _ twenty thirty forty fifty sixty seventy eighty ninety'.split()
def number(n):
    if n < 20: return ONES[n]
    if n < 100: return TENS[n // 10] + (' ' + ONES[n % 10] if n % 10 else '')
    if n < 1000: return ONES[n // 100] + ' hundred' + (' ' + number(n % 100) if n % 100 else '')
    return number(n // 1000) + ' thousand' + (' ' + number(n % 1000) if n % 1000 else '') if n < 1000000 else str(n)
def plain(t):
    t = unicodedata.normalize('NFKD', t).encode('ascii', 'ignore').decode().lower().replace('-', ' '); t = re.sub(r'\d+', lambda m: number(int(m[0])), t); t = re.sub(r"[^a-z' ]+", ' ', t).replace("'", ''); t = re.sub(r'\band\b', ' ', t); return t.split()
def miss(a, b):
    """Share of the words that were not understood. Compared as one string of letters, so that 'light years' and 'lightyears' are the same."""
    a, b = ''.join(plain(a)), ''.join(plain(b)); d = list(range(len(b) + 1))
    for i, x in enumerate(a, 1):
        p, d[0] = d[0], i
        for j, y in enumerate(b, 1): p, d[j] = d[j], min(d[j] + 1, d[j - 1] + 1, p + (x != y))
    return d[-1] / max(1, len(a))

def height(x, sr):
    """How high somebody speaks: the middle of all voiced moments, in hertz."""
    n, o = int(sr * 0.04), []
    for i in range(0, len(x) - n, n):
        f = x[i:i + n] - x[i:i + n].mean(); e = np.sqrt((f * f).mean())
        if e < 0.03: continue
        c = np.correlate(f, f, 'full')[n - 1:]; lo, hi = sr // 420, sr // 55; k = lo + int(np.argmax(c[lo:hi]))
        if c[k] > 0.5 * c[0]: o.append(sr / k)
    return float(np.median(o)) if o else 0.0

def ears():
    from transformers import WhisperForConditionalGeneration, WhisperProcessor
    name = local('openai/whisper-large-v3-turbo'); p = WhisperProcessor.from_pretrained(name); m = WhisperForConditionalGeneration.from_pretrained(name, dtype=torch.float16, attn_implementation='sdpa').to('cuda:0').eval()
    import torchaudio.functional as F
    def listen(waves, sr):
        x = [F.resample(torch.tensor(w), sr, 16000).numpy() for w in waves]; f = p(x, sampling_rate=16000, return_tensors='pt', return_attention_mask=True)
        with torch.inference_mode(): ids = m.generate(f.input_features.to('cuda:0', torch.float16), attention_mask=f.attention_mask.to('cuda:0'), language='en', task='transcribe', max_new_tokens=220)
        return [t.strip() for t in p.batch_decode(ids, skip_special_tokens=True)]
    return listen

def design(names):
    os.makedirs(REFS, exist_ok=True); m = model('VoiceDesign'); jobs = [(n, k) for n in names for k in range(TAKES)]; t0 = time.time(); made = 0.0; takes = {}
    for i in range(0, len(jobs), 6):
        b = jobs[i:i + 6]; torch.manual_seed(1000 + i); w, sr = m.generate_voice_design(text=[VOICES[n]['sample'] for n, _ in b], language=['English'] * len(b), instruct=[VOICES[n]['design'] for n, _ in b])
        for (n, k), x in zip(b, w): x = tidy(x, sr); takes[n, k] = x; made += len(x) / sr
    print(f'{made:.0f} s of speech in {time.time() - t0:.0f} s, memory {torch.cuda.max_memory_allocated() / 1e9:.1f} GB'); del m; torch.cuda.empty_cache(); listen = ears(); out = {}
    keys = list(takes); heard = []
    for i in range(0, len(keys), 12): heard += listen([takes[k] for k in keys[i:i + 12]], sr)
    for n in names:
        best = None
        for k in range(TAKES):
            x = takes[n, k]; h = heard[keys.index((n, k))]; bad = miss(VOICES[n]['sample'], h); rate = len(VOICES[n]['sample'].split()) / (len(x) / sr) * 60; hz = height(x, sr); aim = VOICES[n].get('hz'); score = bad + max(0, abs(rate - 150) - 50) / 400 + (abs(np.log2(hz / aim)) if aim and hz else 0)
            sf.write(f'{REFS}/{n}.{k}.wav', x, sr)
            if best is None or score < best[0]: best = (score, k, bad, rate, f'{hz:.0f} Hz  {h}')
        sf.write(f'{REFS}/{n}.wav', takes[n, best[1]], sr); out[n] = dict(take=best[1], miss=round(best[2], 3), rate=round(best[3])); print(f'{n:13s} take {best[1]}  missed {best[2]:.1%}  {best[3]:.0f} words a minute  {best[4][:70]}')
    old = json.load(open(REFS + '/refs.json')) if os.path.exists(REFS + '/refs.json') else {}; json.dump({**old, **out}, open(REFS + '/refs.json', 'w'), indent=1)

def speak(jobs, into, size=int(os.environ.get('BATCH', '10'))):
    os.makedirs(into, exist_ok=True); jobs = [j for j in jobs if not os.path.exists(f"{into}/{j['id']}.wav")]
    if not jobs: print('nothing to do'); return
    m = model('Base'); prompt = {}; t0 = time.time(); made = 0.0
    # equal lengths together, whoever is speaking: then one tape serves many batches
    jobs.sort(key=lambda j: len(j['t'])); groups = [jobs[i:i + size] for i in range(0, len(jobs), size)]
    for v in {j['voice'] for j in jobs}: x, sr = sf.read(f'{REFS}/{v}.wav', dtype='float32'); prompt[v] = m.create_voice_clone_prompt(ref_audio=(x, sr), ref_text=VOICES[v]['sample'])[0]
    m.prefix['n'] = {int(q.ref_code[:8].sum()): int(q.ref_code.shape[0]) for q in prompt.values()} # how much of every recording is only the example
    for g, b in enumerate(groups):
        torch.manual_seed(b[0].get('seed', 7) * 1000 + g); todo = [b]
        while todo:
            c = todo.pop(0); longest = max(len(j['t']) for j in c); real = len(c); c = c + [c[-1]] * (size - real if real > size // 2 else 0)
            try: w, sr = m.generate_voice_clone(text=[j['t'] for j in c], language=['English'] * len(c), voice_clone_prompt=[prompt[j['voice']] for j in c], max_new_tokens=int(-(-(50 + longest * 1.25) // 64) * 64), temperature=0.75, subtalker_temperature=0.75)
            except torch.OutOfMemoryError:
                torch.cuda.empty_cache()
                if len(c) == 1: print('too long for this card:', c[0]['id']); continue
                todo[:0] = [c[:real // 2], c[real // 2:real]]; continue
            for j, x in zip(c[:real], w): x = tidy(x, sr); made += len(x) / sr; sf.write(f"{into}/{j['id']}.wav", x, sr)
        if g % 5 == 0 or g == len(groups) - 1: e = time.time() - t0; print(f'{g + 1}/{len(groups)}  {made / 60:.1f} min of speech in {e / 60:.1f} min ({made / max(1, e):.1f}x)  memory {torch.cuda.max_memory_allocated() / 1e9:.1f} GB', flush=True)

def hear(into, jobs=None):
    want = {j['id']: j['t'] for j in jobs} if jobs else {}; names = sorted(f[:-4] for f in os.listdir(into) if f.endswith('.wav')); path = into + '/heard.json'; known = json.load(open(path)) if os.path.exists(path) else {}; names = [n for n in names if (not want or n in want) and (n not in known or known[n].get('size') != os.path.getsize(f'{into}/{n}.wav'))]
    if not names: print('nothing new'); return known
    listen = ears(); names.sort(key=lambda n: os.path.getsize(f'{into}/{n}.wav'))
    for i in range(0, len(names), 16):
        b = names[i:i + 16]; w = [sf.read(f'{into}/{n}.wav', dtype='float32') for n in b]
        for n, (x, sr), h in zip(b, w, listen([x for x, _ in w], w[0][1])): known[n] = dict(heard=h, miss=round(miss(want[n], h), 3) if n in want else None, seconds=round(len(x) / sr, 2), size=os.path.getsize(f'{into}/{n}.wav'))
    json.dump(known, open(path, 'w'), indent=0); return known

def worth(h, t):
    """0 is perfect: every word understood, at the speed people speak."""
    rate = len(plain(t)) / max(0.3, h['seconds'] - 0.15) * 60; n = len(plain(t)); return (h['miss'] or 0) + (max(0, 95 - rate) / 150 + max(0, rate - 235) / 200 if n > 3 else max(0, h['seconds'] - 1.2 - 0.6 * n) / 3)
def mend(into, jobs, rounds=2):
    want = {j['id']: j for j in jobs}; tmp = into + '/again'; known = hear(into, jobs); torch.cuda.empty_cache()
    for r in range(rounds):
        todo = [dict(want[k], seed=101 + r * 17 + r) for k, h in known.items() if k in want and worth(h, want[k]['t']) > 0.07]
        print(f'round {r + 1}: {len(todo)} to make again', flush=True)
        if not todo: break
        os.makedirs(tmp, exist_ok=True); [os.remove(f'{tmp}/{f}') for f in os.listdir(tmp)]; speak(todo, tmp); torch.cuda.empty_cache(); new = hear(tmp, todo); torch.cuda.empty_cache(); better = 0
        for k, h in new.items():
            if worth(h, want[k]['t']) < worth(known[k], want[k]['t']) - 0.005: os.replace(f'{tmp}/{k}.wav', f'{into}/{k}.wav'); known[k] = h; better += 1
        json.dump(known, open(into + '/heard.json', 'w'), indent=0); print(f'{better} became better', flush=True)
    v = [worth(h, want[k]['t']) for k, h in known.items() if k in want]; print(f'{len(v)} recordings; not perfect {sum(x > 0.07 for x in v)}, poor {sum(x > 0.2 for x in v)}')

if __name__ == '__main__':
    what, rest = sys.argv[1], sys.argv[2:]
    if what == 'design': design(rest or list(VOICES))
    elif what == 'speak': speak(json.load(open(rest[0])), rest[1])
    elif what == 'mend': mend(rest[0], json.load(open(rest[1])), int(rest[2]) if len(rest) > 2 else 2)
    elif what == 'hear': r = hear(rest[0], json.load(open(rest[1])) if len(rest) > 1 else None); v = [x['miss'] for x in r.values() if x['miss'] is not None]; print(len(r), 'heard;', f'missed on average {np.mean(v):.1%}, {sum(x > 0.12 for x in v)} above 12%' if v else '')
