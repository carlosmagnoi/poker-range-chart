# Pesquisa: solver com 3 a 9 jogadores

Fases 6 e 7 do motor: o método escolhido, o que foi medido e o resultado do 9-Max a 20 BB.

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

A melhor resposta é montada de trás para a frente, e por isso vale também para quem decide mais de uma vez na mão. Em Kuhn, com 2 e 3 jogadores, reproduz o ganho exato.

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

## 9-Max a 20 BB

Conjunto **MTT 9-Max 20 BB (aproximado)**: RFI das oito posições que abrem o pote.

### O jogo resolvido

- Nove jogadores com 20 BB, ante de 1 BB do BB, open de 2,2 BB ou all-in. Só o SB pode dar limp.
- Contra um raise: fold, call ou all-in. No máximo 3 jogadores no pote; quem ainda não entrou só pode desistir.
- **No flop, ninguém aposta mais.** O pote vai para a melhor mão no river.
- 764 decisões, das quais 150 levam ao flop. 150 milhões de rodadas, cerca de 20 minutos em um núcleo.

### Neste jogo, a solução é boa

| | UTG | UTG+1 | UTG+2 | LJ | HJ | CO | BTN | SB | BB |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Ganho possível, menor estimativa | 0,0005 | 0,0007 | 0,0008 | 0,0008 | 0,0010 | 0,0011 | 0,0013 | 0,0017 | 0,0012 |
| Maior estimativa | 0,0013 | 0,0014 | 0,0017 | 0,0017 | 0,0023 | 0,0027 | 0,0035 | 0,0043 | 0,0038 |

Em BB por mão, com 200 milhões de sorteios. Com outra semente, as aberturas mudam menos de 1 ponto.

### Mas o jogo é diferente do real

Cada hipótese foi trocada para medir quanto ela pesa. A diferença é a média, por posição, da chance de jogar a mão.

| Mudança | Diferença nas aberturas, de UTG a BTN |
| --- | --- |
| Até 4 jogadores no pote, em vez de 3 | 0,9 a 2,2 pontos |
| Com 3-bet de 5 BB, além do all-in | 0,4 a 1,8 ponto |
| Só outra semente, com as mesmas 30 milhões de rodadas | 0,4 a 1,8 ponto |
| **Sem call no raise e sem limp: ninguém vê o flop** | **7 a 17 pontos** |

As três primeiras quase não importam. **O flop decide o resultado:**

| Mãos jogadas | UTG | UTG+1 | UTG+2 | LJ | HJ | CO | BTN |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Publicado: flop sem apostas | 12,0% | 13,3% | 14,7% | 16,5% | 19,6% | 24,5% | 32,1% |
| Jogo sem flop | 16,9% | 18,5% | 20,8% | 23,2% | 27,0% | 30,8% | 43,6% |

Muda também a escolha: no publicado, o BTN vai all-in com 24,5% das mãos e faz raise com 7,7%. No jogo sem flop, 1,7% e 41,9%.

A causa é visível na defesa. Sem apostas depois do flop, qualquer mão realiza toda a sua equity. Pagar 1,2 BB para disputar 5,9 BB exige 20%, e até as piores mãos têm isso. **O BB nunca desiste contra um open de 2,2**, nem contra o UTG. Roubar os blinds com raise rende menos, e o all-in ocupa o lugar.

Por isso:

- o selo é sempre "Solução aproximada", e a ficha avisa que não é referência de jogo;
- as respostas ao raise **não foram publicadas**: aparecem como indisponíveis;
- 30, 50 e 100 BB continuam indisponíveis, porque o flop pesa ainda mais.

### Árvores com raises, 9 jogadores

| Raises, além do all-in | Limite no pote | Decisões | Chegadas ao flop |
| --- | --- | --- | --- |
| 2,2 | 3 | 764 | 150 |
| 2,2 | 4 | 3.326 | 500 |
| 2,2 e 5 | 3 | 2.406 | 635 |
| 2,2, 7 e 16 | 3 | 6.176 | 1.848 |
| 2,2, 7 e 16 | 4 | 74.090 | 15.722 |

Sem limite no pote, a última passaria de 14 milhões de decisões e de 80 GB.

## O ponto em aberto: quanto vale chegar ao flop

O push/fold acaba no all-in. Com open de 2,2 há call, e a mão segue com fichas para apostar. O valor dessa situação depende do jogo pós-flop, que o motor não resolve.

| Opção | O que é | Problema |
| --- | --- | --- |
| A. Equity pura | O pote é dividido como se todos fossem até o river sem apostar | Ignora posição e apostas. Supervaloriza mãos fracas, mais ainda com stacks altos |
| B. Fatores de realização | Equity ajustada por posição e tipo de mão | Os fatores seriam escolhidos por nós: heurística, vetada neste projeto |
| C. Pós-flop simplificado calculado | Resolver o flop com poucas apostas e mãos agrupadas, e usar o valor obtido | Muito mais trabalho e cálculo. Ainda é aproximação, mas vem de um jogo definido |

A fase 7 usou a opção A e mediu o seu efeito: ela não serve como referência. **Recomendado:** a opção C, começando por potes de 2 jogadores a 20 BB, antes de resolver stacks maiores.

## Repetir as medições

```bash
cd engine
node ../scripts/export-3max.mjs | cargo run --release --bin research -- comparar 20000000 24000000
cargo run --release --bin research -- escala 9 8000000 1500000
cargo run --release --bin research -- arvore 20

# 9-Max: solução, outra semente e jogo sem flop
cargo run --release --bin solve-9max -- 20 150 200 1 3 > a.json
cargo run --release --bin solve-9max -- 20 150 60 2 3 > b.json
cargo run --release --bin solve-9max -- 20 40 60 1 3 0 > c.json
node ../scripts/generate-9max.mjs a.json b.json c.json AAAA-MM-DD
```
