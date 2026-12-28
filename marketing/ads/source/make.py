# Builds an ad from the filmed shots: python3 make.py rivalry|friends [stills]
# Picture: the card of game footage (cropped from each 960x1600 shot, following the game's own zoom), captions that pop
# in on the beat, the end card. Sound: one unbroken stretch of Chaos Bounce at one level with a last chord, and the
# game's own effects at the moments the game played them.
import json, re, subprocess, sys, numpy as np
from PIL import Image
name = sys.argv[1]; S = json.load(open('ads3.json')); A = S['ads'][name]; X, Y, W, H = S['card']
MU = A['music'] if isinstance(A.get('music'), dict) else None
BEAT, FPS, SR = 60 / (MU['bpm'] if MU else 116), 30, 48000
fb = lambda b: round(b * BEAT * FPS)
def when(shot, v):                             # a moment of a shot: ms, or a mark of its film and an offset ("out-40")
    if not isinstance(v, str): return v
    k, sg, off = re.match(r'(\w+?)([+-])(\d+)$', v).groups(); return json.load(open(f'shots/{shot}.json'))['marks'][k] + int(sg + off)
segs = [[s[0], when(s[0], s[1]), when(s[0], s[2]), s[3], s[4], s[5] if len(s) > 5 else {}] for s in A['segs']]; beats = [s[3] for s in segs]; starts = np.cumsum([0] + beats); story = float(starts[-1]); total_b = A['beats'] if MU else story + A['endBeats']
TAIL = 1.7 if MU else 1.9                                     # beats the last chord rings for
NF = fb(total_b + TAIL); FE = fb(story)
ease = lambda k: 0 if k <= 0 else 1 if k >= 1 else k * k * (3 - 2 * k)
B_Y, M_Y, W_Y = 98, 156, 0                    # the card's top on the page (css px): the board, a mini-game, the result
def crop_y(mk, t):
    y = B_Y
    if 'tap' in mk: y = B_Y + (M_Y - B_Y) * ease((t - mk['tap']) / 240)
    if 'out' in mk and t >= mk['out']: y = M_Y + (B_Y - M_Y) * ease((t - mk['out']) / 240)
    if 'result' in mk and t >= mk['result']: y = B_Y + (W_Y - B_Y) * ease((t - mk['result']) / 260)
    return int(round(y * 2.5))
def rgba(f): return np.asarray(Image.open(f).convert('RGBA'))
def layer(f):                                  # a transparent layer cut down to what it holds: (image, x, y)
    im = Image.open(f).convert('RGBA'); bb = im.getbbox(); return im.crop(bb), bb[0], bb[1]
def put(fr, im, x, y):                         # alpha blend a PIL RGBA onto the frame (numpy, uint8), clipped
    x0, y0 = max(0, x), max(0, y); x1, y1 = min(1080, x + im.width), min(1920, y + im.height)
    if x1 <= x0 or y1 <= y0: return
    a = np.asarray(im)[y0 - y:y1 - y, x0 - x:x1 - x].astype(np.uint16); al = a[..., 3:4]; d = fr[y0:y1, x0:x1].astype(np.uint16)
    fr[y0:y1, x0:x1] = ((a[..., :3] * al + d * (255 - al) + 127) // 255).astype(np.uint8)
POP = [0.62, 1.1, 1.05, 0.99]
def popped(L, k, rot=0):                       # a layer k frames after it appeared
    im, x, y = L
    if k >= len(POP): return im, x, y
    s = POP[k]; w, h = max(1, round(im.width * s)), max(1, round(im.height * s)); return im.resize((w, h), Image.BICUBIC), x + (im.width - w) // 2, y + (im.height - h) // 2
caps = [layer(f'art/{name}_c{i}.png') for i in range(len(A['caps']))]
E1, E2, E3 = (layer(f'art/{name}_e{i}.png') for i in (1, 2, 3))
bgc = {}
def bg(kind, i):
    k = (kind, i % 90)
    if k not in bgc: bgc[k] = np.asarray(Image.open(f'art/{kind}_{i % 90:03d}.png').convert('RGB'))
    return bgc[k]
def dims(shot):
    w, h = subprocess.run(['ffprobe', '-v', 'error', '-select_streams', 'v', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', f'shots/{shot}.mp4'], capture_output=True, text=True).stdout.strip().split(','); return int(w), int(h)
def footage(seg, n):                           # n frames of a shot's stretch, as the card shows it (seg[5]: its own window on the page, css px)
    shot, a, b = seg[:3]; mk = json.load(open(f'shots/{shot}.json'))['marks']; dur = (b - a) / 1000; fw, fh = dims(shot); k = fw / 384; own = seg[5].get('own'); fixed = {'W': W_Y, 'M': M_Y, 'B': B_Y}.get(seg[5].get('crop'))
    p = subprocess.Popen(['ffmpeg', '-v', 'error', '-ss', f'{a / 1000:.3f}', '-t', f'{dur + 0.1:.3f}', '-i', f'shots/{shot}.mp4', '-vf', f'setpts=(PTS-STARTPTS)*{n / FPS / dur:.6f},fps={FPS}', '-frames:v', str(n), '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], stdout=subprocess.PIPE)
    last = None
    for i in range(n):
        raw = p.stdout.read(fw * fh * 3)
        if len(raw) == fw * fh * 3: last = np.frombuffer(raw, np.uint8).reshape(fh, fw, 3)
        x, y = (round(own[0] * k), round(own[1] * k)) if own else (0, round((fixed * 2.5 if fixed is not None else crop_y(mk, a + (i + 0.5) / n * (b - a))) * k / 2.5))
        yield last[y:y + H, x:x + W]
    p.stdout.close(); p.wait()
def frames():
    f = 0; lastcap, capat = None, 0
    for si, seg in enumerate(segs):
        f0, f1 = fb(starts[si]), fb(starts[si + 1])
        for card in footage(seg, f1 - f0):
            fr = bg('bg', f).copy(); fr[Y:Y + H, X:X + W] = card
            if seg[4] != lastcap: lastcap, capat = seg[4], f
            put(fr, *popped(caps[seg[4]], f - capat)); yield fr; f += 1
    while f < NF:
        fr = bg('eb', f).copy(); k = f - FE
        put(fr, *popped(E1, k))
        if k >= fb(1): put(fr, *popped(E2, k - fb(1)))
        if k >= fb(2): put(fr, *popped(E3, k - fb(2)))
        yield fr; f += 1
# ---------------- sound ----------------
def rs(x, r0, r1=SR):                          # resample (linear is plenty for these)
    n = int(len(x) * r1 / r0); return np.interp(np.arange(n) * r0 / r1, np.arange(len(x)), x).astype(np.float32)
def sound():
    n = int((NF / FPS + 0.05) * SR); out = np.zeros((n, 2), np.float32)
    if MU:                                      # a real recording (music/): one unbroken stretch of it, from a bar line to its own ending
        raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', MU['file'], '-ac', '2', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True).stdout
        mus = np.frombuffer(raw, np.float32).reshape(-1, 2)[int(round((MU['first'] + MU['from'] * BEAT) * SR)):].copy() * MU.get('gain', 0.6)
        mus[:144] *= np.linspace(0, 1, 144)[:, None]; k = min(n, len(mus)); out[:k] += mus[:k]; return effects(out, n, {'winFanfare'})
    if A.get('music') == 'stomp':               # the new track (track.py), written to this ad's beats
        import track; mus = track.make(total_b, story) * 0.6; k = min(n, len(mus)); out[:k] += mus[:k]; return effects(out, n, {'winFanfare'})
    st = {k: np.fromfile(f'mus_{k}.f32', 'f4') for k in ('kL', 'kR', 'bL', 'bR')}; bar = 4 * BEAT * 32000
    a, b = int(round(A['bars'][0] * bar)), int(round(A['bars'][1] * bar))
    mus = np.stack([rs((st['kL'] + st['bL'])[a:b], 32000), rs((st['kR'] + st['bR'])[a:b], 32000)], 1) * MUS
    mus[:240] *= np.linspace(0, 1, 240)[:, None]; mus[-96:] *= np.linspace(1, 0, 96)[:, None]
    out[:len(mus)] += mus[:n]
    bt = rs(np.fromfile('button.f32', 'f4'), 32000) * 0.404 * MUS * 1.15; at = int(round(total_b * BEAT * SR)); m = min(len(bt), n - at)
    wet = np.zeros(len(bt) + SR, np.float32)   # a little room on the last chord, as the loop has
    for d, g in ((0.031, .22), (0.047, .18), (0.073, .14), (0.109, .1), (0.163, .07)): k = int(d * SR); wet[k:k + len(bt)] += bt * g
    out[at:at + m, 0] += bt[:m] + wet[:m]; out[at:at + m, 1] += bt[:m] + np.roll(wet, 331)[:m]
    return effects(out, n, set())
def effects(out, n, skip):
    ev = []
    for si, seg in enumerate(segs):
        shot, a, b = seg[:3]; t0 = starts[si] * BEAT; sp = (b - a) / 1000 / (beats[si] * BEAT)
        for e in json.load(open(f'shots/{shot}.json'))['snd']:
            if e['n'] in SKIP or e['n'] in skip or e.get('loop') or not (a - max(40, seg[5].get('pre', 0)) <= e['t'] < b - 30): continue
            ev.append((e['n'], t0 + max(0, e['t'] - a) / 1000 / sp, e.get('r', 1), e.get('v', 1)))
    ev.append(('stamp', story * BEAT, 1, .8))
    for nm, t, r, v in ev:
        x = rs(np.fromfile(f'sfx/{nm}.44100.f32', 'f4'), 44100 * r) * v * FX * GAIN.get(nm, 1); i = int(t * SR); m = min(len(x), n - i)
        if m > 0: out[i:i + m] += x[:m, None]
    out[-int(.12 * SR):] *= np.linspace(1, 0, int(.12 * SR))[:, None]
    return out, ev
def limit(x, ceil=0.89, look=int(.005 * SR), rel=0.08):   # a look-ahead limiter: the gain falls before a peak and recovers slowly
    pk = np.abs(x).max(1); need = np.minimum(1, ceil / np.maximum(pk, 1e-9))
    from numpy.lib.stride_tricks import sliding_window_view as sw
    g = np.concatenate([need, np.ones(look)]); g = sw(g, look + 1).min(1)      # the lowest gain needed over the next `look` samples
    k = np.exp(-1 / (rel * SR)); o = np.empty_like(g); c = 1.0
    for i in range(len(g)): c = g[i] if g[i] < c else 1 - (1 - c) * k; o[i] = c
    sm = np.convolve(np.concatenate([np.full(look // 2, o[0]), o, np.full(look // 2, o[-1])]), np.ones(look) / look, 'same')[look // 2:look // 2 + len(o)]
    return x * np.minimum(sm, o)[:, None], float(o.min())
MUS, FX = 0.62, 0.8; SKIP = {'tap', 'turn', 'yourTurn', 'go'}; GAIN = {'winFanfare': 0.8, 'stamp': 0.9, 'snkTurn': 0.6, 'mark': 0.8, 'bowlRoll': 0.9, 'thunk': 0.6, 'poolRail': 0.65, 'poolDrop': 0.8, 'bowlCrash': 0.85}
def wav(f, x):
    import wave
    w = wave.open(f, 'wb'); w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((np.clip(x, -1, 1) * 32767).astype('<i2').tobytes()); w.close()
def lufs(f):
    r = subprocess.run(['ffmpeg', '-nostats', '-i', f, '-af', 'ebur128=peak=true', '-f', 'null', '-'], capture_output=True, text=True).stderr
    return float(r.split('Integrated loudness:')[1].split('I:')[1].split('LUFS')[0])
if __name__ == '__main__':
    x, ev = sound(); wav(f'{name}_pre.wav', x * .5); l0 = lufs(f'{name}_pre.wav') + 6.02; g = 10 ** ((-14.0 - l0) / 20)
    y, low = limit(x * g); wav(f'{name}.wav', y)
    print(name, 'frames', NF, 'secs', round(NF / FPS, 2), 'end card at', round(FE / FPS, 2), '| LUFS before', l0, 'gain', round(g, 2), 'limiter low', round(low, 2), 'after', lufs(f'{name}.wav'))
    print('  effects:', ' '.join(f'{n}@{t:.2f}' for n, t, r, v in ev))
    if len(sys.argv) > 2 and sys.argv[2] == 'sound': sys.exit()
    stills = len(sys.argv) > 2 and sys.argv[2] == 'stills'
    if stills:
        every = max(1, NF // 40); tiles = [Image.fromarray(fr).resize((270, 480), Image.LANCZOS) for i, fr in enumerate(frames()) if i % every == every // 2]
        sheet = Image.new('RGB', (270 * 10, 480 * ((len(tiles) + 9) // 10)))
        for i, t in enumerate(tiles): sheet.paste(t, ((i % 10) * 270, (i // 10) * 480))
        sheet.save(f'{name}_sheet.jpg', quality=82); sys.exit()
    out = f"tic-tac-chaos-ad-{name}-{A.get('ver', 'v3')}.mp4"
    p = subprocess.Popen(['ffmpeg', '-y', '-v', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', '1080x1920', '-r', str(FPS), '-i', '-', '-i', f'{name}.wav',
        '-vf', 'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p', '-c:v', 'libx264', '-profile:v', 'high', '-preset', 'slow', '-crf', '17', '-g', '60',
        '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv', '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-shortest', '-movflags', '+faststart', out], stdin=subprocess.PIPE)
    for fr in frames(): p.stdin.write(fr.tobytes())
    p.stdin.close(); p.wait(); print('wrote', out)
