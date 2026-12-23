# Motor de cálculo

Fica em `engine/`, em Rust e sem dependências. O mesmo código serve para dois usos:

- **no app:** compilado para WebAssembly, em um Web Worker, para cálculos leves;
- **offline:** para as soluções pesadas, que serão publicadas em JSON a partir da fase 4.

## Estado

| Fase | Situação |
| --- | --- |
| 2. Cartas e avaliador de mãos | feita |
| 3. Equity | feita |
| 4. Árvore de decisões e CFR | não iniciada |
| 5. CFR+ e validação | não iniciada |
| 6 a 9. Multiagente, 9-Max, exportação, otimização | não iniciadas |

**Hoje o motor não calcula estratégia nenhuma.** O conjunto 3-Max veio do solver anterior, `solver/pushfold3.c`, mantido como referência independente.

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
