# Motor de cálculo

Fica em `engine/`, em Rust e sem dependências. O mesmo código serve para dois usos:

- **no app:** compilado para WebAssembly, em um Web Worker, para cálculos leves;
- **offline:** para resolver jogos e publicar as soluções em JSON.

## Estado

| Fase | Situação |
| --- | --- |
| 2. Cartas e avaliador de mãos | feita |
| 3. Equity | feita |
| 4. Árvore de decisões e CFR | feita |
| 5. CFR+ e validação | não iniciada |
| 6 a 9. Multiagente, 9-Max, exportação, otimização | não iniciadas |

**Hoje o motor resolve só push/fold de 2 jogadores**, no conjunto MTT Heads-Up Push/Fold. O conjunto 3-Max veio do solver anterior, `solver/pushfold3.c`, mantido como referência independente.

## Módulos

| Módulo | O que faz |
| --- | --- |
| `cards` | 52 cartas (`rank * 4 + naipe`) e conjuntos de cartas em 64 bits |
| `hands` | 1.326 combinações, 169 classes na ordem da matriz, e a conversão nos dois sentidos |
| `evaluator` | Força do melhor jogo de cinco, com 5 a 7 cartas |
| `equity` | Equity exata entre classes e contra um range, a partir de uma tabela |
| `sampling` | Equity por sorteio contra 2 a 8 oponentes, com erro padrão |
| `random` | Sorteio determinístico: a mesma semente repete o resultado |
| `runouts` | Em quantos dos 2.118.760 bordos cada mão termina em cada jogo. Contagem exata |
| `table` | Stacks, blinds, ante (nenhum, do BB ou por jogador) e divisão do pote em principal e laterais |
| `betting` | Apostas pré-flop de 2 a 9 jogadores, com limp, raises e all-in configuráveis |
| `game` | Árvore de um jogo qualquer, com sorteios, decisões e conjuntos de informação |
| `cfr` | CFR original, com estratégia média |
| `best_response` | Ganho de cada jogador ao mudar sozinho, NashConv e valor do jogo |
| `toy_games` | Kuhn e Leduc, para conferir o CFR |
| `preflop` | Pré-flop de 2 jogadores com as 169 classes |
| `wasm` | Funções que o app chama |

A média por classe usa o peso de cada combinação. Uma classe toda bloqueada fica sem valor, e não com zero.

## Conferência

| Verificação | Resultado |
| --- | --- |
| 2.598.960 mãos de 5 cartas contra uma segunda implementação, escrita pelas regras | mesma ordem, com 7.462 forças distintas |
| 133.784.560 mãos de 7 cartas | contagem exata das nove categorias |
| 300.000 mãos de 6 e 7 cartas sorteadas | iguais ao melhor dos subconjuntos de 5 |
| Bordos das 169 classes, somados com os pesos 6, 4 e 12 | reproduzem a contagem de 7 cartas × 21 |
| 1.326 combinações do motor contra as da matriz | idênticas nas 169 células |

## Equity

**Contra um oponente, é exata.** `engine/data/equity-169.bin` guarda vitórias e empates das 14.365 duplas de classes, contados em todas as combinações compatíveis e em todos os bordos. Contra um range, cada classe pesa pela frequência com que é jogada e pelo número de combinações que não repetem carta.

**Contra dois ou mais, é uma estimativa.** São 500.000 distribuições sorteadas, descartando as que repetem carta, para que as mãos de todos influenciem umas às outras. O app mostra a margem de 95%.

Equity supõe que todos vão até o river. Não considera apostas, posição nem quem desiste: **não é EV e não indica como jogar**.

| Verificação | Resultado |
| --- | --- |
| Tabela contra contagem bordo a bordo, por outro método, em 12 duplas | iguais, unidade por unidade |
| Contra uma mão qualquer: AA, KK, AKs, 72o e 32o | iguais aos valores publicados, com duas casas |
| Sorteio contra o cálculo exato, em 338 casos | desvios compatíveis com o erro informado |
| Quatro mãos no mesmo pote e nove mãos quaisquer | as partes somam o pote inteiro |
| Solver anterior em C, 28.561 pares | maior diferença de 0,22 ponto, dentro do erro do sorteio dele |
| Solver anterior em C, 400 trios | desvio quadrático médio de 1,07 (1 é o esperado) |

O teste do motor refaz a tabela inteira e exige que seja igual à publicada. Depois de mudar o cálculo, rode `npm run engine:table`.

## CFR e validação

O CFR joga contra si mesmo e corrige cada decisão pelo arrependimento. A solução é a **média** das rodadas. Produzir frequências não prova convergência: quem prova é a melhor resposta.

- **Ganho de um jogador:** quanto ele melhora trocando sozinho para a melhor resposta possível, calculada na árvore inteira.
- **NashConv:** soma dos ganhos. Zero é um equilíbrio de Nash.
- **Exploitability:** metade do NashConv. Só faz sentido com 2 jogadores e soma zero.

| Verificação | Resultado |
| --- | --- |
| Conjuntos de informação de Kuhn e Leduc | 12 e 288 |
| NashConv da estratégia uniforme em Kuhn e Leduc | 0,91667 e 4,74722, os valores conhecidos |
| Equilíbrio exato de Kuhn, escrito à mão | erro zero e valor de −1/18 |
| CFR em Kuhn, 100 mil rodadas | NashConv de 0,0014, caindo com 1/√rodadas, a taxa prevista |
| CFR em Leduc, 10 mil rodadas | NashConv de 0,021, na mesma taxa, com o valor do jogo (−0,085606) dentro do erro |

## Push/fold de 2 jogadores

SB e BB com stacks iguais de 3 a 15 BB, SB de 0,5, ante de 1 BB pago pelo BB e Chip EV. O SB só vai all-in ou desiste; o BB só paga ou desiste. Limp e raise menor não existem no jogo resolvido e fazem mais falta quanto maior o stack.

- 3.000 rodadas por stack, cerca de 25 segundos no total em quatro núcleos.
- Exploitability de até **0,00017 BB por mão**, medida depois de arredondar as frequências para 0,1%.
- Um teste do app recalcula essa medida em TypeScript, pelas fórmulas do push/fold e sem usar a árvore, o CFR ou a melhor resposta do motor.
- Contra o solver em C, no 3-Max depois que o BTN desiste, os ranges diferem em até 3,6 pontos. Não são o mesmo jogo: lá, as cartas de quem desistiu saíram do baralho.

O selo é **Aproximado** até a fase 5 comparar o resultado com CFR+. Além de conferida, a solução precisa ter exploitability de até 0,0005 BB (`MAX_EXPLOITABILITY`).

```bash
npm run -s engine:solve -- 3000 15 12 10 8 6 5 4 3 > /tmp/solucao-hu.json
node scripts/generate-headsup.mjs /tmp/solucao-hu.json AAAA-MM-DD
```

## O que ainda não existe

- **Flop com fichas para apostar.** `preflop` recusa qualquer árvore que chegue lá, em vez de estimar um valor.
- **Mais de 2 jogadores no pré-flop.** As apostas já aceitam até 9, mas o cálculo do showdown e a solução não.
- **Raise mínimo.** Os tamanhos vêm do cardápio, sem conferir a regra do reraise.

## Integração com o app

```
HandDetails → useEngine → services/engineClient → engine/worker → engine/bindings → engine.wasm
NoData      → services/solutionService → domain/solutionQuery → conjuntos incluídos no app
```

- O motor só é baixado quando a pessoa abre "Equity" ou "Jogo formado até o river". Funciona offline depois que o PWA guarda os arquivos.
- `requestSolution` procura pelos parâmetros exatos: modalidade, jogadores, modelo, ante, raise inicial e cenário. Sem correspondência completa, responde "indisponível", nunca a solução mais parecida.
- As combinações da matriz continuam em `domain/hands.ts`, porque a tela precisa delas na hora. Um teste exige que sejam iguais às do motor.

## Alterar o motor

Requer [Rust](https://rustup.rs). A versão certa é instalada sozinha, por `engine/rust-toolchain.toml`.

```bash
npm run engine:test
npm run engine:build
```

`engine:build` atualiza `src/engine/engine.wasm`, que fica no repositório: Vercel e GitHub Pages não precisam de Rust. O CI recompila e exige bytes idênticos.

## Decisões

- **Rust:** velocidade de C, memória segura e um só código para os dois usos.
- **Sem dependências:** a ponte com o app troca só números inteiros.
- **Política de segurança:** `vercel.json` libera `'wasm-unsafe-eval'`, que permite WebAssembly e continua proibindo `eval`.
- **Caminhos relativos:** o mesmo build serve na raiz e em subpasta. O GitHub Pages não aplica os cabeçalhos de `vercel.json`.
