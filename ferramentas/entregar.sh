#!/usr/bin/env bash
# bash entregar.sh AAAA-MM-DD [publicar] : Release do dia no GitHub (rascunho; "publicar" tira do rascunho)
set -uo pipefail
cd "$(dirname "$0")/.."; D="$1"; REPO="${REPO:-jhzinndogh/videos-diarios}"
ls videos/"$D"/*.mp4 >/dev/null || { echo "sem vídeos em videos/$D"; exit 1; }
gh repo view "$REPO" >/dev/null 2>&1 || { echo "AVISO: repositório $REPO inacessível; entregue os arquivos pelo app"; exit 2; }
(cd roteiros && zip -qr "../videos/$D/roteiros-$D.zip" "$D")
NOTES="videos/$D/notas.md"; echo "# Vídeos de $D" > "$NOTES"
for f in videos/"$D"/*.mp4; do d=$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$f"); printf -- "- %s (%d:%02d)\n" "$(basename "$f")" $(( ${d%.*}/60 )) $(( ${d%.*}%60 )) >> "$NOTES"; done
if gh release view "$D" -R "$REPO" >/dev/null 2>&1; then gh release upload "$D" -R "$REPO" --clobber videos/"$D"/*.mp4 "videos/$D/roteiros-$D.zip"
else gh release create "$D" -R "$REPO" --draft --title "Vídeos de $D" --notes-file "$NOTES" videos/"$D"/*.mp4 "videos/$D/roteiros-$D.zip"; fi
[ "${2:-}" = publicar ] && gh release edit "$D" -R "$REPO" --draft=false --notes-file "$NOTES"
gh release view "$D" -R "$REPO" --json url -q .url
