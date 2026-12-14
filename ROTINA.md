# Rotina diária (tarefa agendada às 08:13 de Brasília, numa sessão nova a cada dia)

DATA=$(TZ=America/Sao_Paulo date +%F)

1. **Preparar**: se a pasta do sistema não existir (contêiner novo), clonar `jhzinndogh/videos-diarios` em `/home/user/videos-diarios` e criar o link `/home/user/sistema` → ele. Rodar `bash ferramentas/setup.sh`. `git pull`.
2. **Roteiros**: chamar o agente `roteirista` com "Lote de DATA". Conferir que existem 10 arquivos em `roteiros/DATA/` (2 por gênero) e que `historico/premissas.md` cresceu. Commit + push (`roteiros: DATA`).
3. **Vídeos**: chamar o agente `videomaker` uma vez por roteiro, **2 de cada vez** em paralelo (enquanto um renderiza, o outro planeja; a trava `motor/.lock` deixa um render por vez). Se um falhar, tentar de novo uma vez; se falhar de novo, seguir e anotar.
   Se às 16:30 ainda faltarem vídeos, deixar os que faltam para depois e entregar o que estiver pronto às 18:00, dizendo quais faltam.
4. **Pré-entrega**: `bash ferramentas/entregar.sh DATA` gera `videos/DATA/notas.md` (título, gênero, duração; marca o que faltou) e o zip dos roteiros. Commit + push dos roteiros e do histórico (os MP4 não vão para o git).
5. **Entrega às 17:59-18:00** (a própria sessão agenda com send_later no início): `bash ferramentas/entregar.sh DATA`, depois enviar ao usuário pelo app (SendUserFile) os MP4 de `videos/DATA/` e o zip, com a lista de `notas.md`, e uma notificação push. O GitHub não permite Releases nesta sessão.

Nunca trocar para 2D. Se o navegador do Remotion não baixar, parar e avisar.
