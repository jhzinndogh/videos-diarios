# Narração pt-BR (Piper, voz Faber pt_BR-faber-medium; ou Kokoro com --voz pm_alex) + tempos de cada palavra (faster-whisper, alinhado ao próprio texto).
# Uso: python voz.py <narracao.txt> <pasta_saida> [--voz pm_alex] [--vel 1.12]
# Saída: voz.wav (48 kHz, pausas aparadas), palavras.json [{i,w,line,s,e}], palavras.txt (índice, tempo, palavra), linhas.txt
# Garante a duração do roteiro: 80-160 s (ajusta a velocidade dentro de 0.85-1.35 e refaz se precisar).
import sys, os, re, json, difflib, unicodedata, subprocess, argparse
os.environ.setdefault("HF_HUB_DISABLE_XET", "1")
import numpy as np, soundfile as sf
from scipy.signal import resample_poly

ap = argparse.ArgumentParser(); ap.add_argument("txt"); ap.add_argument("out")
ap.add_argument("--voz", default="faber"); ap.add_argument("--vel", type=float, default=None)
ap.add_argument("--min", type=float, default=82); ap.add_argument("--max", type=float, default=158)
A = ap.parse_args(); os.makedirs(A.out, exist_ok=True)
txt = open(A.txt, encoding="utf-8").read().strip()
txt = re.sub(r"\s+", " ", txt.replace("—", ", ").replace("–", ", "))
lines = [s.strip() for s in re.split(r"(?<=[.!?…])\s+", txt) if s.strip()]
open(f"{A.out}/linhas.txt", "w").write("\n".join(lines) + "\n")

if A.voz == "faber":
    from piper_tts import PiperVoice, SynthesisConfig
    _m = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "modelos", "piper", "pt_BR-faber-medium.onnx")
    _pv = PiperVoice.load(_m); SR = _pv.config.sample_rate
    if A.vel is None: A.vel = 1.05
    def say(l, vel):
        return [c.audio_float_array.astype(np.float32) for c in _pv.synthesize(l, SynthesisConfig(length_scale=1.0 / vel))]
else:
    from kokoro import KPipeline
    pipe = KPipeline(lang_code="p", repo_id="hexgrad/Kokoro-82M"); SR = 24000
    if A.vel is None: A.vel = 1.12
    def say(l, vel): return [np.asarray(a, dtype=np.float32) for _, _, a in pipe(l, voice=A.voz, speed=vel)]
def synth(vel):
    ch = [np.zeros(int(SR * 0.08))]
    for l in lines:
        ch += say(l, vel)
        ch.append(np.zeros(int(SR * (0.38 if l.endswith(("...", "…", "?")) else 0.16))))
    y = np.concatenate(ch); return y / max(1e-6, np.abs(y).max()) * 0.89
def trimmed_len(y):
    sf.write(f"{A.out}/voz_raw.wav", y, SR)
    subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", f"{A.out}/voz_raw.wav", "-af",
        "silenceremove=stop_periods=-1:stop_duration=0.45:stop_threshold=-45dB:stop_silence=0.35", "-ar", "48000", f"{A.out}/voz.wav"], check=True)
    return sf.info(f"{A.out}/voz.wav").duration
vel = A.vel
for tent in range(4):
    d = trimmed_len(synth(vel)); print(f"vel {vel:.2f} -> {d:.1f} s")
    if d < A.min and vel > 0.86: vel = max(0.85, vel * d / (A.min + 3)); continue
    if d > A.max and vel < 1.34: vel = min(1.35, vel * d / (A.max - 3)); continue
    break
if not (A.min - 2 <= d <= A.max + 2): print(f"AVISO: duração {d:.1f} s fora de 80-160 s; o roteiro precisa de mais/menos texto")

from faster_whisper import WhisperModel
y, sr = sf.read(f"{A.out}/voz.wav"); y16 = resample_poly(y, 1, 3).astype(np.float32)
m = WhisperModel("small", device="cpu", compute_type="int8")
segs, _ = m.transcribe(y16, language="pt", word_timestamps=True, beam_size=5)
hw = [w for s in segs for w in s.words]
def norm(s):
    s = unicodedata.normalize("NFD", s.lower()); s = "".join(c for c in s if unicodedata.category(c) != "Mn")
    return re.sub(r"[^a-z0-9]", "", s)
sw = [(t, li) for li, l in enumerate(lines) for t in l.split()]
Aw = [norm(w) for w, _ in sw]; Bw = [norm(w.word) for w in hw]
times = [None] * len(Aw)
for tag, i1, i2, j1, j2 in difflib.SequenceMatcher(a=Aw, b=Bw, autojunk=False).get_opcodes():
    if tag == "equal" or (tag == "replace" and i2 - i1 == j2 - j1):
        for k in range(i2 - i1): times[i1 + k] = (hw[j1 + k].start, hw[j1 + k].end)
    elif tag == "replace":
        s, e = hw[j1].start, hw[j2 - 1].end; n = i2 - i1
        for k in range(n): times[i1 + k] = (s + (e - s) * k / n, s + (e - s) * (k + 1) / n)
miss = sum(t is None for t in times)
for i, t in enumerate(times):
    if t is None:
        p = next((times[j][1] for j in range(i - 1, -1, -1) if times[j]), 0.0)
        q = next((times[j][0] for j in range(i + 1, len(times)) if times[j]), p + 0.3)
        times[i] = (p, max(p + 0.05, min(q, p + 0.3)))
out = [{"i": k, "w": w, "line": li, "s": round(t[0], 3), "e": round(t[1], 3)} for k, ((w, li), t) in enumerate(zip(sw, times))]
json.dump(out, open(f"{A.out}/palavras.json", "w"), ensure_ascii=False, indent=0)
with open(f"{A.out}/palavras.txt", "w") as fh:
    for li in range(len(lines)):
        ws = [o for o in out if o["line"] == li]
        fh.write(f"# linha {li}  {ws[0]['s']:.2f}-{ws[-1]['e']:.2f}s\n" + "  ".join(f"[{o['i']}]{o['w']}@{o['s']:.1f}" for o in ws) + "\n")
print(f"palavras {len(out)}  sem_tempo {miss}  duracao {d:.1f}s  vel {vel:.2f}")
