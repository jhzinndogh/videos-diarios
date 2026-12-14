# Som: voz + trilha (abaixa sob a voz) + efeitos sintetizados nos eventos visíveis do plano, master -14 LUFS.
# Uso: python mixar.py <plano.json> <palavras.json> <voz.wav> <saida.wav>
import sys, os, json, subprocess, numpy as np, soundfile as sf
from scipy.ndimage import maximum_filter1d, uniform_filter1d
from scipy.signal import butter, lfilter
plano, pal = json.load(open(sys.argv[1])), json.load(open(sys.argv[2]))
voz_p, out = sys.argv[3], sys.argv[4]
AUD = os.path.join(os.path.dirname(os.path.abspath(__file__)), "audio")
SR, FPS = 48000, 30
TOTAL = int(np.ceil((pal[-1]["e"] + 1.4) * FPS)); N = int(TOTAL / FPS * SR)
Wf = lambda i: round(pal[max(0, min(len(pal) - 1, i))]["s"] * FPS)
fr = lambda f: int(f / FPS * SR)
def ld(p):
    tmp = out + ".tmp.wav"; subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", p, "-ac", "2", "-ar", str(SR), tmp], check=True)
    y, _ = sf.read(tmp, always_2d=True); os.remove(tmp); return y
voice = ld(voz_p)[:, 0]; v = np.zeros(N); v[:min(N, len(voice))] = voice[:N]
bgm = ld(f"{AUD}/numbers-bgm.mp3"); reps = int(np.ceil(N / len(bgm))) + 1; m = np.tile(bgm, (reps, 1))[:N]
# música de fundo só até 58 s (direitos autorais: máx. 1 min) — fade de 1,5 s terminando em 58 s
BGM_FIM = 58.0; _e = min(N, int(BGM_FIM * SR)); _f = int(1.5 * SR)
m[_e:] = 0; m[max(0, _e - _f):_e] *= np.linspace(1, 0, _e - max(0, _e - _f))[:, None]
t = lambda d: np.arange(int(d * SR)) / SR
def env(n, a=0.004, d=0.12): x = np.arange(n) / SR; return np.minimum(1, x / a) * np.exp(-x / d)
def pop(): x = t(0.16); f = 900 * np.exp(-x * 9) + 380; return np.sin(2*np.pi*np.cumsum(f)/SR) * env(len(x), 0.002, 0.05)
def ding(p=1320): x = t(0.6); return (np.sin(2*np.pi*p*x) + 0.4*np.sin(2*np.pi*p*2.01*x)) * env(len(x), 0.002, 0.18) * 0.6
def thump(p=60): x = t(0.45); f = p * (1 + 2 * np.exp(-x * 30)); return np.sin(2*np.pi*np.cumsum(f)/SR) * env(len(x), 0.002, 0.14) * 1.2
def drone(d):
    x = t(d); s = sum(np.sin(2*np.pi*f0*x + k) for k, f0 in enumerate([55, 55.7, 82.4, 110.3])) / 4
    return s * np.minimum(1, x / 2) * np.minimum(1, (d - x) / 2) * 0.35
sfx = np.zeros((N, 2))
def put(sig, f, g=1.0):
    s = max(0, fr(f)); sig = np.stack([sig, sig], 1) if sig.ndim == 1 else sig
    e = min(N, s + len(sig)); 
    if e > s: sfx[s:e] += sig[:e - s] * g
huss1, huss3 = ld(f"{AUD}/in-this-town-huss.mp3"), ld(f"{AUD}/huss-huss-huss.mp3")
cues = []
def cue(n, f, sig, g): put(sig, f, g); cues.append(f"{f:5d} {f/FPS:7.2f}s {n}")
for a in plano.get("adesivos", []): cue("pop " + a["texto"], Wf(a["palavra"]), pop(), 0.8)
for i, s in enumerate(sorted(plano["tomadas"], key=lambda x: x["palavra"])):
    a = 0 if i == 0 else Wf(s["palavra"]) - 2
    if s.get("mov") in ("whip", "chicote"): cue("whoosh", a - 4, huss1, 0.55)
    if s.get("flash"): cue("impacto", a, thump(45), 1.0)
    elif s.get("tremor"): cue("soco", a, thump(70), 0.7)
last = -1e9
for x in sorted(plano.get("textos", []), key=lambda x: x["palavra"]):
    a = Wf(x["palavra"])
    if a - last >= 20 * FPS: cue("ding texto", a, ding(990), 0.5); last = a
gen = (plano.get("genero") or "").lower()
horror = "suspense" in gen or "terror" in gen
emo = "emocion" in gen
vin = np.abs(v); act = uniform_filter1d(maximum_filter1d((vin > 0.02).astype(float), int(0.25 * SR)), int(0.1 * SR))
base = -13 if horror else (-9 if emo else -7)
gain = 10 ** ((base - 6 * act) / 20)
fade = np.ones(N); fade[-fr(30):] = np.linspace(1, 0, fr(30)); fade[:fr(6)] = np.linspace(0, 1, fr(6))
mus = m * (gain * fade)[:, None] * 0.55
if horror:
    b, a = butter(2, 900 / (SR / 2)); mus = lfilter(b, a, mus, axis=0)  # trilha abafada
    d = drone(N / SR); mus += np.stack([d, d], 1)[:N]
mix = np.stack([v, v], 1) + mus + sfx * 0.5
sf.write(out.replace(".wav", "_raw.wav"), mix, SR)
subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", out.replace(".wav", "_raw.wav"), "-af", "loudnorm=I=-14:TP=-1.5:LRA=11", "-ar", str(SR), out], check=True)
os.remove(out.replace(".wav", "_raw.wav"))
open(out.replace(".wav", "_cues.txt"), "w").write("\n".join(cues) + "\n")
print(f"mix ok {N/SR:.1f}s, {len(cues)} efeitos")
