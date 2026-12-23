# Motor de cálculo

Fica em `engine/`, em Rust e sem dependências. O mesmo código serve para dois usos:

- **no app:** compilado para WebAssembly, em um Web Worker, para cálculos leves;
- **offline:** para as soluções pesadas, que serão publicadas em JSON a partir da fase 4.

## Estado

| Fase | Situação |
| --- | --- |
| 2. Cartas e avaliador de mãos | feita |
| 3. Equity | não iniciada |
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

## Integração com o app

```
HandDetails → useFinalHands → services/engineClient → engine/worker → engine/bindings → engine.wasm
NoData      → services/solutionService → domain/solutionQuery → conjuntos incluídos no app
```

- O motor só é baixado quando a pessoa abre "Jogo formado até o river". Funciona offline depois que o PWA guarda os arquivos.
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
