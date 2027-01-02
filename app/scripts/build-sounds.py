"""Builds the game's sounds from real recordings (all CC0, see ../../sound-src/SOURCES.md).

Every take is a few recordings layered together, put in the same small room (a short reverb) and levelled.
Writes public/sounds/<name>-<n>.mp3 and src/data/sounds.json (how many takes each sound has).
Run (needs numpy and an ffmpeg):  python scripts/build-sounds.py <path to ffmpeg.exe> [name ...]
Names (attack, cast.R, ambient-innistrad) build only those sounds; without any, everything is built.
To change a sound, edit RECIPES: a layer is (file, dB, options); options: at (delay, s), start / len (trim, s),
rate (speed and pitch), lp / hp (low / high pass, Hz), fade (fade-out, s).
"""
import json, os, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, '..', '..', 'sound-src')
OUT = os.path.join(HERE, '..', 'public', 'sounds')
MANIFEST = os.path.join(HERE, '..', 'src', 'data', 'sounds.json')
SR = 44100
FF = sys.argv[1] if len(sys.argv) > 1 else 'ffmpeg'
ONLY = set(sys.argv[2:])

THUD = [f'punch_medium_{i}.wav' for i in range(5)]
HEAVY = [f'punch_heavy_{i}.wav' for i in range(5)]

# name: (level dB, reverb dB, reverb seconds, [take, take, ...]); a take is a list of layers
RECIPES = {
    # cards and table
    'draw': (-9, -26, .35, [[(f'card-slide-{n}.ogg', 0, dict(lp=7000))] for n in (4, 6, 7, 8)]),
    'reveal': (-9, -24, .4, [[(f'card-place-{n}.ogg', 0, dict(lp=7000))] for n in (2, 3, 4)]),
    'click': (-14, -30, .2, [[('item_wood_02.ogg', 0, dict(lp=4000))]]),
    'land': (-5, -22, .6, [
        [(f'card-place-{c}.ogg', 0, dict(lp=6000)), (THUD[t], -3, dict(at=.02, rate=.8, lp=900)), (r, -13, dict(at=.05, lp=3500))]
        for c, t, r in ((1, 0, 'stones_01.ogg'), (2, 1, 'rock_falling_08.ogg'), (4, 3, 'stones_04.ogg'))]),
    # quieter than the blows of a fight: it is heard far more often
    'summon': (-7, -19, .9, [
        [(f'card-place-{c}.ogg', -2, dict(lp=6000)), (HEAVY[t], -3, dict(at=.03, rate=.95, lp=2400, hp=90)), (k, -4, dict(at=.02, lp=4500))]
        for c, t, k in ((3, 0, 'cloth-heavy.wav'), (4, 2, 'cloth.wav'), (2, 4, 'cloth1.ogg'))]),
    # casting: a card pushed forward, then the breath of its colour's magic
    'cast': (-6, -18, 1.0, [[(f'card-shove-{n}.ogg', 0, dict(lp=6000)), ('ghostbreath.flac', -4, dict(at=.08, start=.9, len=1.2, lp=3000, fade=.7))] for n in (1, 2)]),
    'cast.W': (-6, -17, 1.2, [[(f'card-shove-{n}.ogg', -2, dict(lp=6000)), (f, -3, dict(at=.05, start=.05, lp=5500, fade=.6))] for n, f in ((1, 'heal_12.wav'), (2, 'heal_5.wav'))]),
    'cast.U': (-6, -17, 1.2, [[(f'card-shove-{n}.ogg', -2, dict(lp=6000)), (f, -2, dict(at=.05, start=.2, lp=4000, fade=.6))] for n, f in ((1, 'water_2.wav'), (2, 'water_5.wav'))]),
    'cast.B': (-6, -16, 1.4, [[(f'card-shove-{n}.ogg', -2, dict(lp=5000)), ('ghostbreath.flac', -1, dict(at=.05, start=s, len=1.3, rate=.75, lp=2500, fade=.8))] for n, s in ((1, .8), (3, 1.2))]),
    'cast.R': (-6, -19, .8, [[(f'card-shove-{n}.ogg', -2, dict(lp=6000)), (f, 0, dict(at=.05, lp=4500, fade=.5))] for n, f in ((1, 'spell_fire_03.ogg'), (2, 'spell_fire_04.ogg'))]),
    'cast.G': (-6, -18, .9, [[(f'card-shove-{n}.ogg', -2, dict(lp=6000)), ('bookFlip1.ogg', -7, dict(at=.0, rate=.7, lp=4000)), (f, -3, dict(at=.05, start=.2, lp=3500, fade=.6))] for n, f in ((1, 'plant_1.wav'), (2, 'plant_3.wav'))]),
    # combat
    # a body lunging: the air it moves, and a heavy swing under it. fx.ts lands the blow 110 ms after this starts, so
    # it has to peak before that
    'attack': (-5, -22, .5, [
        [(w, 0, dict(start=s, rate=r, lp=5000)), (k, -7, dict(at=a, rate=.9, lp=1500))]
        for w, s, r, k, a in (
            ('whoosh_427823.mp3', .12, .9, 'stick_swing_485271.mp3', .02),
            ('whoosh_60007.mp3', 0, .85, 'stick_swing_485278.mp3', 0),
            ('whoosh_60026.mp3', 0, .9, 'stick_swing_485279.mp3', .01))]),
    'block': (-5, -19, .8, [
        [(f'sword_clash.{n}.ogg', -4, dict(start=s, rate=.85, lp=5500)), (THUD[t], 0, dict(rate=.9, lp=1500))]
        for n, s, t in ((3, .08, 0), (6, .2, 2), (8, .13, 4))]),
    'damage': (-3, -22, .6, [
        [(HEAVY[t], 0, dict(lp=3200)), (THUD[u], -6, dict(at=.015)), (x, -13, dict(at=.01, lp=3500))]
        for t, u, x in ((0, 1, 'slam_05.ogg'), (1, 3, 'slam_01.ogg'), (3, 2, 'slam_05.ogg'))]),
    # (the breaking stone carries this one: small speakers don't play the thud)
    'destroy': (-3, -17, 1.2, [
        [(HEAVY[t], -3, dict(rate=.85, lp=2200, hp=70)), (r, -1, dict(at=.03, rate=.9, lp=5500)), (f, -10, dict(at=.15, rate=.8, lp=2500, fade=.6))]
        for t, r, f in ((0, 'rock_breaking_01.ogg', 'spell_fire_03.ogg'), (2, 'rock_breaking_02.ogg', 'spell_fire_01.ogg'), (4, 'rock_breaking_03.ogg', 'spell_fire_04.ogg'))]),
    'counter': (-5, -17, 1.2, [
        [(f, 0, dict(start=s, lp=4500, fade=.5)), (THUD[t], -6, dict(at=.12, rate=.8, lp=900))]
        for f, s, t in (('ice_4.wav', .25, 0), ('ice_5.wav', .05, 2), ('ice_1.wav', .4, 4))]),
    # life
    'gain': (-8, -16, 1.4, [[(f, 0, dict(start=s, lp=5000, fade=.6))] for f, s in (('heal_2.wav', .15), ('heal_4.wav', .15), ('heal_12.wav', .15))]),
    'lose': (-6, -20, .9, [[(HEAVY[t], 0, dict(rate=.65, lp=700)), (THUD[t], -7, dict(at=.19, rate=.6, lp=600)), ('cloth3.ogg', -12, dict(lp=1500))] for t in (1, 3)]),
    # rewards
    'pack': (-5, -24, .5, [[('cards-pack-open-1.ogg', 0, dict(start=.15, lp=7500)), ('paper_02.ogg', -4, dict(at=.12, lp=6000)), (f'cards-pack-take-out-{n}.ogg', -4, dict(at=.5, lp=6500))] for n in (1, 2)]),
    'rare': (-6, -15, 1.6, [[('card-place-3.ogg', 0, dict(start=.2, lp=6000)), ('heal_6.wav', -3, dict(at=.05, start=.3, lp=5500, fade=.8))]]),
    'mythic': (-3, -13, 2.2, [[('card-place-3.ogg', 0, dict(start=.2, lp=6000)), ('low_boom_0.wav', -1, dict(at=.05, hp=45)), ('heal_1.wav', -3, dict(at=.1, start=.3, lp=5500, fade=1.0))]]),
    'relic': (-5, -15, 1.6, [[('metalLatch.ogg', -4, dict(rate=.8, lp=5000)), ('dropLeather.ogg', -2, dict(at=.02)), ('heal_13.wav', -3, dict(at=.15, start=.2, lp=4500, fade=.8))]]),
    'bossRelic': (-3, -12, 2.4, [[('low_boom_0.wav', -4, dict(hp=60)), ('earth_1.wav', -1, dict(at=.05, start=.1, lp=4500, fade=.8)), ('gong_01.ogg', -6, dict(at=.25, rate=.55, lp=3200))]]),
    'victory': (-4, -13, 2.4, [[('low_boom_1.wav', -2, dict(hp=45)), ('gong_01.ogg', -8, dict(at=.05, rate=.5, lp=1800)), ('heal_6.wav', -3, dict(at=.35, start=.1, lp=5000, fade=1.0))]]),
    'defeat': (-4, -12, 2.8, [[('low_boom_0.wav', -5, dict(hp=60, rate=.9)), ('gong_02.ogg', -2, dict(at=.1, rate=.55, lp=2600)), ('ghostbreath.flac', -3, dict(at=.4, start=.9, len=1.5, rate=.75, lp=3200, fade=1.2))]]),
}
# ambience: (level dB, loop seconds, crossfade seconds, layers)
AMBIENT = {
    # ('zendikar' is made by scripts/build-ambience.mjs, which needs only ffmpeg)
    'innistrad': (-24, 80, 6, [('storm_arwen_2022.flac', 0, dict(start=8, hp=160, lp=2600)), ('wind1.wav', -9, dict(lp=1800))]),
}

_cache = {}
def load(name):
    if name not in _cache:
        r = subprocess.run([FF, '-v', 'error', '-i', os.path.join(SRC, name), '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True)
        if r.returncode: raise SystemExit(f'{name}: {r.stderr.decode()}')
        _cache[name] = np.frombuffer(r.stdout, np.float32).astype(np.float64)
    return _cache[name]

def shape(x, fn):
    """Filter by a frequency curve (zero phase)."""
    n = len(x) + SR // 4
    return np.fft.irfft(np.fft.rfft(x, n) * fn(np.fft.rfftfreq(n, 1 / SR)), n)[:len(x)]
lowpass = lambda x, fc: shape(x, lambda f: 1 / np.sqrt(1 + (f / fc) ** 4))
highpass = lambda x, fc: shape(x, lambda f: (f / fc) ** 2 / np.sqrt(1 + (f / fc) ** 4))

def loudness(x):
    """The loudest 200 ms as the ear weighs it: little bass, a bit more presence (dB)."""
    y = shape(x, lambda f: (f / 100) ** 2 / (1 + (f / 100) ** 2) * (1 + .6 * f ** 2 / (f ** 2 + 1500 ** 2)))
    w = min(len(y), SR // 5)
    c = np.cumsum(np.concatenate([[0], y ** 2]))
    return 10 * np.log10(((c[w:] - c[:-w]) / w).max() + 1e-12)
db = lambda v: 10 ** (v / 20)

def layer(name, gain, o):
    x = load(name)
    if 'start' in o: x = x[int(o['start'] * SR):]
    if 'len' in o: x = x[:int(o['len'] * SR)]
    if 'rate' in o: x = np.interp(np.arange(0, len(x) - 1, o['rate']), np.arange(len(x)), x)
    x = x.copy()
    if 'lp' in o: x = lowpass(x, o['lp'])
    if 'hp' in o: x = highpass(x, o['hp'])
    k = min(len(x) // 4, int(.004 * SR)); x[:k] *= np.linspace(0, 1, k)
    k = min(len(x), int(o.get('fade', .03) * SR)); x[-k:] *= np.linspace(1, 0, k) ** 2
    return np.concatenate([np.zeros(int(o.get('at', 0) * SR)), x * db(gain - loudness(x))])

def mix(layers):
    ls = [layer(*l) for l in layers]
    out = np.zeros(max(map(len, ls)))
    for l in ls: out[:len(l)] += l
    return out

def room(x, wet, secs):
    """A small dark room: decaying noise, different in each ear."""
    rng = np.random.default_rng(7)
    n = int(secs * SR); t = np.arange(n) / SR
    y = np.concatenate([x, np.zeros(n)])
    chans = []
    for _ in range(2):
        ir = lowpass(rng.standard_normal(n) * np.exp(-6.9 * t / secs) * np.minimum(1, t / .012), 3200)
        N = len(y) + n
        w = np.fft.irfft(np.fft.rfft(x, N) * np.fft.rfft(ir, N), N)[:len(y)]
        chans.append(y + w * db(wet + 10 - loudness(w) + loudness(x)))
    return np.stack(chans, 1)

def finish(s, level):
    s = s * db(level - 20 - loudness(s.mean(1)))  # leaves headroom, so sharp card snaps are not squashed
    s = np.where(np.abs(s) > .6, np.sign(s) * (.6 + .35 * np.tanh((np.abs(s) - .6) / .35)), s)  # soft ceiling
    quiet = np.where(np.abs(s).max(1) > db(-62))[0]
    s = s[:quiet[-1] + 1]
    k = min(len(s), int(.05 * SR)); s[-k:] *= np.linspace(1, 0, k)[:, None]
    return s

def save(name, s, rate):
    subprocess.run([FF, '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', '-', '-c:a', 'libmp3lame', '-b:a', rate,
                    os.path.join(OUT, name + '.mp3')], input=s.astype(np.float32).tobytes(), check=True)

def build_take(job):
    name, i, level, wet, secs, layers = job
    s = finish(room(mix(layers), wet, secs), level)
    save(f'{name}-{i}', s, '128k')
    return f'{name}-{i}: {len(s) / SR:.2f}s peak {np.abs(s).max():.2f}'

def build_ambient(name):
    level, secs, xf, layers = AMBIENT[name]
    n, k = int(secs * SR), int(xf * SR)
    chans = []
    for shift in (0, 4):  # each ear hears another moment of the same wind: wide, and no single source
        out = np.zeros(n)
        for f, g, o in layers:
            x = load(f)[int((o.get('start', 0) + shift) * SR):]
            need = n + k
            while len(x) < need:  # a short recording is repeated with a crossfade
                a = min(k, len(x) // 3); r = np.sqrt(np.linspace(0, 1, a))
                x = np.concatenate([x[:-a], x[-a:] * r[::-1] + x[:a] * r, x[a:]])
            x = x[:need].copy()
            if 'lp' in o: x = lowpass(x, o['lp'])
            if 'hp' in o: x = highpass(x, o['hp'])
            r = np.sqrt(np.linspace(0, 1, k))
            y = x[:n].copy(); y[:k] = y[:k] * r + x[n:n + k] * r[::-1]  # the end flows into the start
            out += y * db(g - loudness(y))
        chans.append(out)
    s = np.stack(chans, 1); s *= db(level - loudness(s.mean(1)))
    save('ambient-' + name, s, '96k')
    return f'ambient-{name}: {secs}s peak {np.abs(s).max():.2f}'

if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    recipes = {n: r for n, r in RECIPES.items() if not ONLY or n in ONLY}
    ambient = {n: a for n, a in AMBIENT.items() if not ONLY or 'ambient-' + n in ONLY}
    unknown = ONLY - set(recipes) - {'ambient-' + n for n in ambient}
    if unknown: raise SystemExit(f'no such sound: {sorted(unknown)}')
    names = {l[0] for r in recipes.values() for t in r[3] for l in t} | {l[0] for a in ambient.values() for l in a[3]}
    with ThreadPoolExecutor(4) as ex:
        list(ex.map(load, sorted(names)))
        jobs = [(n, i, lv, w, sec, t) for n, (lv, w, sec, takes) in recipes.items() for i, t in enumerate(takes)]
        for line in ex.map(build_take, jobs): print(line)
        for line in ex.map(build_ambient, ambient): print(line)
    with open(MANIFEST, 'w', encoding='utf-8') as f:
        json.dump({n: len(r[3]) for n, r in RECIPES.items()}, f, indent=2)
