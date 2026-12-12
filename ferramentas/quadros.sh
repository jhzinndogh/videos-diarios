#!/usr/bin/env bash
# Quadros de conferência antes do render: bash quadros.sh <pasta_trabalho> [quadros separados por vírgula]
# Sem lista: 1 quadro por tomada (meio da tomada). Saída: <pasta>/quadros/folha.jpg
set -euo pipefail
source "$(dirname "$0")/env.sh"
WK="$(cd "$1" && pwd)"; LIST="${2:-}"
exec 9>"$MOTOR/.lock"; flock 9
cp "$WK/plano.json" "$MOTOR/src/data/plano.json"; cp "$WK/palavras.json" "$MOTOR/src/data/palavras.json"
if [ -z "$LIST" ]; then
  LIST=$("$PY" - "$WK" <<'PY'
import json,sys,math
w=sys.argv[1]; p=json.load(open(w+"/plano.json")); pal=json.load(open(w+"/palavras.json"))
W=lambda i: round(pal[max(0,min(len(pal)-1,i))]["s"]*30)
T=sorted(p["tomadas"],key=lambda t:t["palavra"]); tot=math.ceil((pal[-1]["e"]+1.4)*30)
a=[0]+[max(0,W(t["palavra"])-2) for t in T[1:]]; b=a[1:]+[tot]
print(",".join(str((x+y)//2) for x,y in zip(a,b)))
PY
)
fi
rm -rf "$WK/quadros"; mkdir -p "$WK/quadros"
cd "$MOTOR" && node stills.mjs "$WK/quadros/q_" "$LIST" 0.35 2>&1 | tail -1
cd "$WK/quadros" && ls q_*.jpg | split -l 24 - lote_ && for l in lote_*; do montage_files=$(cat $l | tr '\n' ' '); bash "$SISTEMA/ferramentas/sheet.sh" "folha_${l#lote_}.jpg" $montage_files >/dev/null 2>&1 || true; done; rm -f lote_*
ls "$WK/quadros"/folha_*.jpg
