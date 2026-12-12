# Rotina diária (disparada pela tarefa agendada às 08:13 de Brasília)

DATA=$(TZ=America/Sao_Paulo date +%F)

1. **Preparar**: se a pasta do sistema não existir (contêiner novo), clonar o repositório `jhzinndogh/videos-diarios` em `/home/user/sistema`. Rodar `bash ferramentas/setup.sh`. `git pull`.
2. **Roteiros**: chamar o agente `roteirista` com "Lote de DATA". Conferir que existem 10 arquivos em `roteiros/DATA/` (2 por gênero) e que `historico/premissas.md` cresceu. Commit + push (`roteiros: DATA`).
3. **Vídeos**: chamar o agente `videomaker` uma vez por roteiro, **2 de cada vez** em paralelo (enquanto um renderiza, o outro planeja; a trava `motor/.lock` deixa um render por vez). Se um falhar, tentar de novo uma vez; se falhar de novo, seguir e anotar.
   Se às 16:30 ainda faltarem vídeos, deixar os que faltam para depois e entregar o que estiver pronto às 18:00, dizendo quais faltam.
4. **Pré-entrega**: `bash ferramentas/entregar.sh DATA` cria (ou atualiza) a Release `DATA` como rascunho, com os MP4 e um zip dos roteiros. Commit + push dos roteiros e do histórico.
5. **Entrega às 17:59-18:00** (segunda tarefa agendada): publicar a Release (`bash ferramentas/entregar.sh DATA publicar`), mandar uma notificação e os vídeos para o app, com o link da Release e a lista: título, gênero, duração.

Nunca trocar para 2D. Se o navegador do Remotion não baixar, parar e avisar.
