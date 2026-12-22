# Importar soluções do HRC

**Estado:** a leitura foi escrita sem um arquivo real e ainda precisa ser conferida. Até lá, tudo o que entra por aqui aparece como "Aproximado".

## Gerar a primeira solução

1. Confira na [licença do HRC](https://www.holdemresources.net/legal/eula/hrc_v4) se a sua versão permite distribuir os resultados. O repositório do app é público.
2. Monte a mão: 9 jogadores, todos com 20 BB, modelo Chip EV e o ante que você joga.
3. Use **um só tamanho** de open, de 3-bet e de 4-bet, além do all-in. O app guarda um tamanho por ação e deixa de fora as decisões com dois.
4. Confira se a árvore cabe no limite de nós da sua versão.
5. Calcule e anote: versão do HRC, data e a precisão que ele informa.
6. Exporte em **Hand: Export Strategies**, com a mão inteira, e guarde o `.zip` original sem alterar.
7. Tire capturas de tela de três decisões, com frequências e EV visíveis: UTG abrindo, BB contra BTN e CO contra 3-bet do BTN.

## Importar

Na Biblioteca, use **Importar JSON ou HRC** e escolha o `.zip`. O app mostra o que encontrou e pede o que o arquivo não informa.

Se a estrutura for diferente da esperada, nada é importado e o app mostra os nomes dos campos, sem valores, para adaptar a leitura.

## Como funciona

```
.zip  →  hrcReader  →  árvore em BB  →  convertTree  →  ranges  →  parseRangeSet
         só aqui há                     regras de                  169 mãos, somas,
         formato do HRC                 posição e situação         stack, mesa, ficha
```

| Decisão na árvore | Situação no app |
| --- | --- |
| Todos desistiram | RFI |
| Um raise, os outros desistiram | Facing Raise, Blind Defense ou SB vs BB |
| Quem abriu, contra um 3-bet | Facing 3-Bet ou SB vs BB |
| Depois de all-in, call, limp ou com três no pote | Sem lugar no app. Contada no relatório |

- A ordem em que os jogadores desistem até o SB define quem é cada posição.
- Frequências que não somam 100% deixam a decisão de fora. Nada é corrigido.
- Mão com peso zero vira `unreached`. Peso entre 0 e 1 vira `reach` e pondera as estatísticas.
- O EV só entra quando a unidade é informada.
- O nome e o SHA-256 do `.zip` ficam na procedência.

## Conferir o formato

Com o primeiro arquivo real: comparar as três capturas com o app, ajustar `hrcReader.ts` se preciso e só então mudar `HRC_FORMAT_CONFIRMED` para `true`.
