#!/usr/bin/env bash
# bash entregar.sh AAAA-MM-DD : prepara a entrega do dia -> videos/DATA/notas.md (lista com título, gênero e duração)
# e um zip dos roteiros. Os vídeos são entregues pelo app (SendUserFile): o GitHub não permite criar Releases
# nas sessões do Claude Code, e MP4 no git encheria o repositório.
set -uo pipefail
cd "$(dirname "$0")/.."; D="$1"
ls videos/"$D"/*.mp4 >/dev/null 2>&1 || { echo "sem vídeos em videos/$D"; exit 1; }
rm -f "videos/$D/roteiros-$D.zip"; (cd roteiros && zip -qr "../videos/$D/roteiros-$D.zip" "$D")
NOTES="videos/$D/notas.md"; echo "# Vídeos de $D" > "$NOTES"
for r in roteiros/"$D"/*.md; do
  b=$(basename "$r" .md); f="videos/$D/$b.mp4"
  t=$(grep -m1 '^# ' "$r" | sed 's/^# //'); g=$(grep -m1 -o '\*\*Gênero:\*\* [^·]*' "$r" | sed 's/\*\*Gênero:\*\* //; s/ *$//')
  if [ -f "$f" ]; then s=$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$f"); s=${s%.*}; printf -- "- %s · %s · %d:%02d\n" "$t" "$g" $((s/60)) $((s%60)) >> "$NOTES"
  else printf -- "- %s · %s · FALTOU (sem vídeo)\n" "$t" "$g" >> "$NOTES"; fi
done
cat "$NOTES"; ls videos/"$D"/*.mp4
