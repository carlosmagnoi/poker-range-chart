# Pesquisa: solver com 3 a 9 jogadores

Fase 6 do motor. Define o método da fase 7 e registra o que foi medido. **Nenhum range publicado mudou.**

## O que a teoria garante

- Com 2 jogadores e soma zero, o CFR converge para um equilíbrio. Com 3 ou mais, [essa garantia não existe](https://arxiv.org/pdf/1305.0034).
- Pode haver mais de um equilíbrio, com resultados diferentes. Mesmo jogando um deles, não há garantia de resultado se mais de um adversário fugir do plano.
- Na prática funciona: o Pluribus venceu profissionais em mesas de 6 com esses algoritmos, [também sem garantia de equilíbrio](https://ai.facebook.com/blog/pluribus-first-ai-to-beat-pros-in-6-player-poker).

Por isso, uma solução daqui só vale pelo que for **medido**: quanto cada jogador ganharia mudando sozinho. Quando todos os ganhos são pequenos, a estratégia é um equilíbrio aproximado, e não *o* equilíbrio.

## Método

**CFR por amostragem externa** (`mccfr`), com peso linear. Cada rodada sorteia as cartas de todos. Um jogador experimenta todas as ações e os outros seguem a estratégia atual. As cartas de quem desistiu e os potes laterais entram na conta.

A árvore guarda só as ações (`public`). Listar também as cartas de 9 jogadores seria impossível.

**Medida** (`deviation`): dois números por jogador.

- O **menor** escolhe a mudança com metade dos sorteios e avalia na outra. Pode ficar negativo por acaso.
- O **maior** escolhe e avalia nos mesmos sorteios, e por isso tende a exagerar.

A medida atual só serve para jogos em que cada um decide uma vez por mão, como o push/fold.

## Resultados

### Kuhn, 2 e 3 jogadores

A média de quatro sementes cai mais de 4 vezes entre 5 mil e 500 mil rodadas, até menos de 0,01, medida por melhor resposta exata.

### Push/fold de 3 jogadores contra o conjunto publicado

O conjunto MTT 3-Max veio de `solver/pushfold3.c`, outro programa, outro método e outra tabela de equity. Aqui, as duas estratégias foram medidas nas mesmas 24 milhões de distribuições. O motor usou 20 milhões de rodadas.

| Stack | Maior ganho, publicado | Maior ganho, motor | Resultado BTN / SB / BB, publicado | Motor |
| --- | --- | --- | --- | --- |
| 15 BB | 0,0005 | 0,0017 | +0,460 / +0,243 / −0,703 | +0,460 / +0,244 / −0,704 |
| 12 BB | 0,0004 | 0,0010 | +0,501 / +0,280 / −0,782 | +0,501 / +0,280 / −0,780 |
| 10 BB | 0,0002 | 0,0009 | +0,530 / +0,304 / −0,835 | +0,531 / +0,304 / −0,835 |
| 8 BB | 0,0004 | 0,0011 | +0,558 / +0,319 / −0,877 | +0,559 / +0,319 / −0,877 |
| 6 BB | 0,0002 | 0,0010 | +0,564 / +0,317 / −0,881 | +0,564 / +0,316 / −0,880 |
| 5 BB | 0,0002 | 0,0006 | +0,542 / +0,301 / −0,844 | +0,543 / +0,302 / −0,845 |
| 4 BB | 0,0002 | 0,0002 | +0,498 / +0,274 / −0,772 | +0,498 / +0,274 / −0,772 |
| 3 BB | 0,0002 | 0,0003 | +0,446 / +0,256 / −0,702 | +0,446 / +0,256 / −0,702 |

Ganhos em BB por mão, na estimativa que exagera. Os ranges diferem em até 1,6 ponto percentual.

**Conclusão:** o conjunto publicado é confirmado por um caminho independente e é mais preciso que a solução nova. Deve ficar como está. A ficha dele informa 0,0002. Esta medida fica entre 0,0002 e 0,0005 e não distingue os dois valores, porque o próprio sorteio tem erro dessa ordem.

### Mais jogadores, push/fold a 10 BB

Um núcleo por solução.

| Jogadores | Decisões | Rodadas | Tempo | Maior ganho, menor e maior estimativa | Diferença entre sementes |
| --- | --- | --- | --- | --- | --- |
| 4 | 14 | 10 milhões | 8 s | 0,001 a 0,005 | 1,8 ponto |
| 6 | 62 | 20 milhões | 30 s | 0,001 a 0,013 | 1,8 ponto |
| 9 | 510 | 8 milhões | 34 s | abaixo de 0 a 0,118 | 2,9 pontos |

O cálculo cabe em qualquer máquina. **A medida com 9 jogadores ainda não conclui nada:** com 1,5 milhão de sorteios, a distância entre as duas estimativas é grande demais. O problema está em situações raras, como o nono jogador depois de vários all-ins.

A diferença entre sementes é a média, nas 169 mãos, da frequência de fold do primeiro a agir.

### Árvore com raises, 9 jogadores e 100 BB

Tamanhos supostos só para contar: open 2,2, 3-bet 7, 4-bet 16 e all-in, sem limp. A 20 BB a quantidade é a mesma.

| Limite de jogadores no pote | Decisões | Chegadas ao flop | Memória |
| --- | --- | --- | --- |
| 2 | 260 | 108 | menos de 0,01 GB |
| 3 | 6.168 | 1.844 | 0,04 GB |
| 4 | 74.082 | 15.718 | 0,45 GB |
| sem limite | 14.023.264 | 1.195.347 | 80 GB |

## Recomendação para a fase 7

1. **CFR por amostragem externa, com peso linear.** Foi o melhor dos dois pesos em todos os testes de 3 jogadores.
2. **No máximo 3 jogadores no pote.** Quem ainda não entrou só pode desistir depois disso. É uma simplificação e precisa aparecer na ficha.
3. **Nova medida**, que aceite jogadores decidindo mais de uma vez, com mais sorteios nas situações raras.
4. **Selo "Solução aproximada" sempre.** Não há garantia de equilíbrio, e o valor do flop abaixo é um modelo.

### O ponto em aberto: quanto vale chegar ao flop

O push/fold acaba no all-in. Com open de 2,2 há call, e a mão segue com fichas para apostar. O valor dessa situação depende do jogo pós-flop, que o motor não resolve.

| Opção | O que é | Problema |
| --- | --- | --- |
| A. Equity pura | O pote é dividido como se todos fossem até o river sem apostar | Ignora posição e apostas. Supervaloriza mãos fracas, mais ainda com stacks altos |
| B. Fatores de realização | Equity ajustada por posição e tipo de mão | Os fatores seriam escolhidos por nós: heurística, vetada neste projeto |
| C. Pós-flop simplificado calculado | Resolver o flop com poucas apostas e mãos agrupadas, e usar o valor obtido | Muito mais trabalho e cálculo. Ainda é aproximação, mas vem de um jogo definido |

**Recomendado:** começar com 20 BB, onde o pós-flop pesa menos, na opção A e com a hipótese declarada, e medir quanto os ranges mudam antes de investir na C. **100 e 50 BB não devem ser publicados com a opção A.**

## Repetir as medições

```bash
cd engine
node ../scripts/export-3max.mjs | cargo run --release --bin research -- comparar 20000000 24000000
cargo run --release --bin research -- escala 9 8000000 1500000
cargo run --release --bin research -- arvore 100
```
