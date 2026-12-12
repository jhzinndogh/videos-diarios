#!/usr/bin/env bash
# Render final: bash render.sh <pasta_trabalho> <saida.mp4>
# Pasta de trabalho: plano.json, palavras.json, voz.wav (de voz.py). Faz mixagem, quadros 3D, encode e QA.
set -euo pipefail
source "$(dirname "$0")/env.sh"
WK="$(cd "$1" && pwd)"; mkdir -p "$(dirname "$2")"; OUT="$(cd "$(dirname "$2")" && pwd)/$(basename "$2")"
CONC="${CONCURRENCY:-$(nproc)}"
"$PY" "$SISTEMA/ferramentas/mixar.py" "$WK/plano.json" "$WK/palavras.json" "$WK/voz.wav" "$WK/mix.wav"
exec 9>"$MOTOR/.lock"; flock 9
cp "$WK/plano.json" "$MOTOR/src/data/plano.json"; cp "$WK/palavras.json" "$MOTOR/src/data/palavras.json"
rm -rf "$WK/frames"
cd "$MOTOR" && npx remotion render src/index.ts Video "$WK/frames" --sequence --image-format=jpeg --jpeg-quality=92 --gl=swangle --concurrency "$CONC" --timeout 240000 --log=error
flock -u 9
ffmpeg -y -v error -framerate 30 -i "$WK/frames/element-%04d.jpeg" -i "$WK/mix.wav" -map 0:v:0 -map 1:a:0 -c:v libx264 -crf 19 -preset medium -pix_fmt yuv420p -c:a aac -b:a 192k -shortest -movflags +faststart "$OUT"
rm -rf "$WK/frames"
"$PY" "$SISTEMA/ferramentas/short_qa.py" "$OUT" "$WK/qa" | head -8 | tee "$WK/qa.txt"
echo "pronto: $OUT"
