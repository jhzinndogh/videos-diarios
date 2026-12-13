#!/usr/bin/env bash
# Prepara a máquina (idempotente): espeak-ng, Python 3.12 + Kokoro/faster-whisper, node_modules e o navegador do Remotion.
set -euo pipefail
cd "$(dirname "$0")/.."
command -v espeak-ng >/dev/null || (apt-get update -qq && apt-get install -y -qq espeak-ng ffmpeg)
command -v uv >/dev/null || pip install -q uv
if [ ! -x .venv/bin/python ]; then
  rm -rf .venv; uv venv -q -p 3.12 .venv
  VIRTUAL_ENV="$PWD/.venv" uv pip install -q kokoro piper-tts faster-whisper soundfile scipy numpy pillow
fi
source ferramentas/env.sh
(cd motor && [ -d node_modules ] || npm install --no-audit --no-fund --silent)
(cd motor && npx remotion browser ensure >/dev/null)
mkdir -p motor/src/data
[ -f motor/src/data/plano.json ] || cp trabalho/exemplo/plano.json motor/src/data/plano.json
[ -f motor/src/data/palavras.json ] || cp trabalho/exemplo/palavras.json motor/src/data/palavras.json
# baixa os modelos de voz e de transcrição uma vez
.venv/bin/python -c "from kokoro import KPipeline; KPipeline(lang_code='p', repo_id='hexgrad/Kokoro-82M')('teste', voice='pm_alex').__next__()" >/dev/null 2>&1
mkdir -p modelos/piper; for f in pt_BR-faber-medium.onnx pt_BR-faber-medium.onnx.json; do [ -s modelos/piper/$f ] || curl -sSfL -o modelos/piper/$f "https://huggingface.co/rhasspy/piper-voices/resolve/main/pt/pt_BR/faber/medium/$f"; done
.venv/bin/python -c "from faster_whisper import WhisperModel; WhisperModel('small', device='cpu', compute_type='int8')" >/dev/null 2>&1
echo "setup ok"
