# Sistema diário de vídeos "Nesse mundo..." (3D, pt-BR)

Todo dia: 10 roteiros (2 por gênero) → 10 vídeos verticais 9:16 em 3D → entrega às 18:00 (horário de Brasília).

| Pasta | O quê |
|---|---|
| `.claude/agents/roteirista.md` | escreve os 10 roteiros do dia em `roteiros/AAAA-MM-DD/` |
| `.claude/agents/videomaker.md` | faz 1 vídeo por roteiro em `videos/AAAA-MM-DD/` |
| `motor/` | projeto Remotion + three.js (visual da skill roblox-reels) dirigido por `plano.json`; formato em `motor/GUIA-PLANO.md` |
| `ferramentas/` | `setup.sh`, `voz.py` (Piper voz Faber pt-BR + faster-whisper), `quadros.sh` (folha de conferência), `render.sh` (mix + render 3D + QA), `entregar.sh` (lista do dia; vídeos vão pelo app) |
| `trabalho/exemplo/` | plano completo e testado (vídeo de teste "o visor de um dígito") |
| `historico/premissas.md` | premissas já usadas (o roteirista não repete) |
| `ROTINA.md` | o que a tarefa agendada faz a cada dia |

Regras fixas: narração pt-BR a partir do BLOCO DE NARRAÇÃO LIMPO; abertura "Nesse mundo / Nessa cidade"; 1min20s a 2min40s; poucos textos na tela, ≥ 20 s entre eles; música de fundo só até 58 s (direitos autorais, `mixar.py` já corta); render 3D sempre (se o navegador do Remotion não baixar, parar e avisar; nunca trocar para 2D).

Máquina: 4 núcleos → ~2 quadros/s; um vídeo de 2 min ≈ 30-35 min de render. Só um render por vez (`motor/.lock`).
Rede: precisa de `remotion.media` (navegador) e dos hosts do Hugging Face (modelos), já liberados no ambiente. Node usa o proxy com `NODE_USE_ENV_PROXY=1` (em `ferramentas/env.sh`).

Limite de uso: se um agente parar por limite (5 h) ou reinício do processo, quando o limite voltar retome de onde parou — mande SendMessage ao mesmo agente (ou relance o videomaker apontando a pasta de trabalho existente), refaça só o passo interrompido (render cortado: renderize os quadros que faltam) e siga a fila. Nunca recomece do zero o que já está pronto.
