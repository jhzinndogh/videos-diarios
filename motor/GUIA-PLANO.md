# Guia do `plano.json` (motor 3D Remotion + three.js)

O motor é o template `hat-town` da skill **roblox-reels**, transformado num motor genérico: personagens de blocos com rosto desenhado, contorno preto fino, adesivos, câmera de jogador. Acabamento (dez/2026): materiais foscos com sol de sombra suave, luz de céu, névoa no horizonte, céu com nuvens fofas e sol; à noite lua, estrelas, postes acesos com halo e janelas iluminadas; cenários cheios (casas com telhado de duas águas, cercas, caixas de correio, árvores redondas, arbustos, morros e prédios ao fundo; interiores com luminária pendente acesa). Você não escreve código: escreve um `plano.json` ancorado nas palavras da narração.

**A voz é o relógio.** Todo tempo é o **índice global de uma palavra** (`[i]` em `palavras.txt`, gerado por `voz.py`). A tomada começa 2 quadros antes da palavra.

## Estrutura

```json
{
  "titulo": "...", "genero": "Comédia Absurda",
  "lugares": { "praca": { "tipo": "praca", "ceu": "dia", "placas": ["PADARIA","PREFEITURA","MERCADO"], "figurantes": 12 } },
  "elenco": { "eu": { "pele": "#c68a5e", "camisa": "#f2c230", "calca": "#2f3a56", "cabelo": "preto", "estilo": "curto", "bone": "#d63a3a" } },
  "figurantes": { "numero": [2, 95] },
  "tomadas": [ { "palavra": 0, "lugar": "praca", "plano": "close", "foco": "eu", "mov": "empurra", "atores": { "eu": { "pos": "A", "numero": "0", "cara": "convencido" } } } ],
  "eventos": [ { "palavra": 75, "ator": "prefeito", "pose": "maos_rosto" } ],
  "adesivos": [ { "palavra": 24, "texto": "0", "cor": "#ff5a4a", "em": "eu", "tam": 1.1 } ],
  "textos": [ { "palavra": 21, "texto": "O meu: zero" } ],
  "objetos": [ { "lugar": "padaria", "tipo": "caixa", "pos": [-3, 0.3, 1.8], "tam": [1.1, 0.5, 0.6], "cor": "#c98a3e", "de": 208, "anima": "cai" } ]
}
```

## Lugares (`tipo`) e marcas
Cada lugar é um cenário separado. Use poucos lugares e volte a eles ("um lugar, revisitado"): 3 a 5 por vídeo.
Coordenadas: x para a direita, z para a frente (onde a câmera costuma ficar), em unidades. Um personagem tem 5,3 de altura.
Marca `r=0` = de frente para +z. `pos` aceita uma marca (`"A"`) ou `[x, z]` (de frente para +z).

| tipo | o que é | marcas |
|---|---|---|
| `praca` | praça com chafariz (0,-12), 3 prédios com `placas`, banco em (-20,6) e (21,4) | A(0,0) B(4,-0.5) C(-4,-0.5) D(2.5,-5) E(-2.5,-5) F(8,2) G(-8,2) H(0,5) |
| `rua` | calçada, asfalto atrás (z -14..-6), ponto de ônibus em (9,-3), carros, prédios (placas 0 e 1) | A(0,0) B(4,0) C(-4,0) D(9,-2.6) E(-9,1) F(2,3.5) G(-2,3.5) H(13,0) |
| `sala_aula` | sala fechada, lousa com `placas[0]` em z=-11, carteiras 3x3 (alunos de costas para a câmera da frente, olhando a lousa) | A,B,C,D,E carteiras (sentado, olhando a lousa) · P(0,-7) e Q(4,-7.5) frente da sala, olhando +z · F(10,0) G(-10.5,1) H(0,11) |
| `padaria` | balcão com vitrine em z=-4, prateleiras de pão, placas 0 e 1 | A(-2,0.5) B(2,0.6) C(-5.5,0.8) clientes · D(-2,-7) E(3,-7) atrás do balcão · F(5.5,3.5) G(-8,3) H(1,7) |
| `onibus` | corredor ao longo de z, bancos dos dois lados olhando +z, paisagem passando, placa 0 = letreiro | A,B,C,D,E bancos (sentado) · F(0,3.5) G(0,-1) corredor em pé · H/P motorista |
| `casa` | sala de jantar: mesa (0,-1.5), cadeiras, sofá, TV | A(-2.5,-5.2) B(2.5,-5.2) sentados olhando +z · C(-6.4,-1.5) D(6.4,-1.5) cabeceiras · E(-3,4) F(3,4) em pé · G sofá · H(0,8) |
| `quintal` | churrasco: churrasqueira com fumaça (-8,-11), mesa e cadeiras, luzinhas, muro | A(0,0) B(4,0) C(-4,-1) D(-8,-8) churrasqueira · E(2.5,-6.2) F(7.5,-6.2) sentados · G(10,2) H(0,5) |
| `vazio` | chão escuro com grade roxa, estrelas, lua gigante. Terror cósmico, sonho, revelação | A(0,0) B(4,0) C(-4,0) D(0,-8) E(6,-5) F(-6,-5) G(10,2) H(0,6) |

`ceu`: `dia`, `tarde`, `noite` (o `vazio` já tem céu próprio). Interiores mantêm a câmera dentro das paredes sozinhos.
`ceu: "noite"` agora muda o cenário (janelas acesas, postes com halo, poça de luz quente perto do centro), então use-o de propósito. Exteriores com figurantes ganham sozinhos uma multidão de fundo (6-8 pessoas longe das marcas), que segue a regra global de `figurantes`; `figurantes: 0` desliga tudo.
Copas de árvore somem quando a câmera entra nelas. Fique a ~6 unidades de árvores/postes ao usar `cam` manual em exteriores.

## Elenco
Chaves livres (`eu`, `zeca`, `dona_odete`...). Use o MESMO `eu` como protagonista. Campos:
`pele`, `camisa`, `calca` (hex) · `cabelo` (`preto|castanho|ruivo|loiro|grisalho|branco` ou hex) · `estilo` (`curto|rabo|baguncado|careca|longo|coque`) · `bone`, `oculos` (`true` ou hex), `barba`, `gravata`, `saia`, `avental`, `faixa` (hex) · `chapeu` (cor dos blocos) · `escala` (1 = normal).
Dê ao protagonista uma cor forte e única (camisa + boné) e ao melhor amigo outra.

## Estado dos atores (em `tomadas[].atores` ou `eventos[]`)
O estado **fica** até mudar. Campos:
- `pos` marca ou `[x,z]`; mudar de marca no mesmo lugar = caminha (`dur` em s, padrão 1.2; `dur: 0` = teletransporte)
- `olha`: nome de outro ator, `"camera"`, ou ângulo em graus (0 = +z, 90 = +x)
- `cara`: `neutro sorriso convencido risada desconfiado orgulhoso chocado maravilhado nervoso entediado piscando preocupado triste bravo medo sono`
- `pose`: `parado bracos_cima comemora grita aponta aponta_cima acena pensando maos_rosto chora bracos_cruzados segura abraco ombros olha_cima olha_baixo treme pula danca deitado anda corre celular`
- `fala`: segundos de boca mexendo a partir daquele momento (só em falas citadas)
- `mao`: `celular livro pao xicara carta bola chave caixa flor microfone lanterna prato regua` ou `null` (`regua` com `pose: aponta` fica apontada para a frente: bom para medir)
- **A REGRA VISÍVEL** (o que faz a história se entender sem som):
  - `nuca`: número pequeno desenhado na nuca (`"1"`, `"7"`), `null` tira. Gira com a cabeça; o cabelo `longo` esconde, `curto`/`coque`/`careca` mostram (`rabo` cobre em parte). Para ver: câmera manual atrás da cabeça (pessoa em pé com `olha: 0` em `[x,z]`: `cam p [x+0.3, 4.45, z-2.3]`, `l [x, 4.15, z-0.6]`, fov ~34)
  - `numero`: texto curto num visor verde acima da cabeça (`"0"`, `"312"`, `"7h"`, `"R$5"`), `null` para tirar
  - `blocos`: n blocos empilhados no chapéu (até 30)
  - `brilho`: aura colorida (hex) ou `null`
  - `chapeu`: troca a cor dos blocos do chapéu a partir daquele momento (hex; `null` volta à cor do elenco). Precisa de `blocos` ≥ 1 para aparecer
  - `orelha`: tamanho das orelhas (1 = normal, 2-4 = orelhão, até ~8; `null` esconde, que é o padrão). Mudar o valor dá um POF (estoura e assenta). Cresce para cima e abre para os lados
  - `escala`: tamanho (0.5 = metade, 2 = gigante)
  - `flutua`: altura em unidades (flutuando com balanço)
  - `visivel: false` some
  - `sentado: true/false` força sentado/em pé
- `figurantes` (global): `orelha [min,max]` (+ `orelhaPof: [palavras]`: cada palavra soma +1 na orelha de todos, com POF escalonado), `numero [min,max]`, `blocos [min,max]`, `brilho`, `escala [min,max]`, `flutua`, `cara` — a cidade inteira segue a regra.

## Tomadas (câmera)
Uma tomada a cada 2-4 s (corte na primeira palavra forte da frase). A primeira tomada mostra o protagonista grande, com a regra visível, no 1º segundo.
- `plano`: `close` (rosto + visor) · `detalhe` (bem perto; use `mira` 1.2 e `altura` 1 para mostrar o visor) · `medio` (cintura pra cima) · `aberto` · `aereo` · `baixo` (contra-plongée, herói) · `ombro` (por cima do ombro de `com`, mirando `foco`) · `dois` (os dois juntos; só para atores a menos de 6 unidades)
- `foco`, `com`: atores **presentes no lugar**
- `mov`: `creep` (padrão, empurra devagar) `empurra` `afasta` `orbita` `sobe` `desce` `whip` (chicote, para trocar de lugar ou de assunto) `fixo`
- `lado`: graus de giro em volta do foco (padrão alterna ±14). `dist`, `fov`, `altura`, `mira` (sobe o ponto mirado) para ajuste fino
- `tremor: true` (soco de zoom no impacto) · `flash: true` (clarão branco na revelação)
- `cam`/`cam2`: câmera manual `{ "p": [x,y,z], "l": [x,y,z], "fov": 50 }` em coordenadas do lugar (de `cam` para `cam2` ao longo da tomada). Use para insertos de objetos.

Quem fica entre a câmera e o foco some sozinho naquele quadro.

## Adesivos, textos e objetos
- `adesivos`: palavra curta que pula no ar na palavra exata (`"+1"`, `"0"`, `"???"`, `"!!!"`, `"BIP!"`), `em`: ator ou `[x,y,z]` + `lugar`. Um por momento, sem emoji.
- `textos` = **[TEXTO NA TELA] do roteiro**: poucos, só nos momentos importantes, **20 s ou mais entre eles** (o motor descarta os que vierem antes). Até ~25 caracteres.
- `objetos`: `tipo` `caixa|placa|bola|cilindro|cone`, `pos` [x,y,z] (y = altura do centro), `tam` [l,a,p], `cor`, `texto` (placa e caixa), `de`/`ate` (índices de palavra), `anima` `cai|cresce|pulsa|sobe|flutua|neve` (`neve`: floco cai em loop de `pos` até `queda` unidades abaixo, padrão 6; use bolas pequenas com `segue` para nevar só sobre alguém), `gira`, `brilho` (0-1), `rot` (rad), `segue` (ator: `pos` vira deslocamento acima da cabeça; bom para fumaça, coroa, nuvem).

## Erros que já aconteceram (confira na folha de quadros)
- Câmera dentro de banco, parede ou gente: tela de uma cor só. Troque `plano`/`lado` ou use `cam`.
- `dois` com atores longe: os dois nas bordas. Use `ombro` ou dois closes.
- `olha: "camera"` serve para quem NÃO é o foco olhar para a lente.
- Objeto atrás do protagonista: some atrás dele; ponha à frente (z maior).
- Sentado em ônibus/sala: prefira `close` ou `detalhe`; `medio` pega o encosto da frente.
