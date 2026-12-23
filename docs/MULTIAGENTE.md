# Pesquisa: solver com 3 a 9 jogadores

Fases 6 a 9 do motor: o método, o que foi medido e o resultado do 9-Max a 20 BB.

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

Conjunto **MTT 9-Max 20 BB (aproximado)**: as oito aberturas e 74 respostas a um raise ou all-in.

### O jogo resolvido

- Nove jogadores com 20 BB, ante de 1 BB do BB, open de 2,2 BB ou all-in. Só o SB pode dar limp.
- Contra um raise: fold, call ou all-in. No máximo 3 jogadores no pote; quem ainda não entrou só pode desistir.
- **Flop, turn e river com apostas:** check, 50% do pote ou all-in; contra uma aposta, fold, call ou all-in. Uma aposta que passe de dois terços do que resta vira all-in.
- 38.396 decisões. A solução é a média de quatro cálculos independentes, com 150 milhões de rodadas cada: 33 minutos em quatro núcleos.

### Mãos agrupadas depois do flop

Guardar cada mão em cada bordo não cabe na memória. `buckets` agrupa por duas medidas, contadas em todos os bordos possíveis:

- **força:** a fração das mãos que ela vence no river, em média;
- **potencial:** quanto essa fração varia com as cartas que faltam. Separa um draw de um par médio.

São 20 grupos de força × 3 de potencial no flop e no turn, e 40 de força no river, todos com quase a mesma quantidade de mãos. O jogador esquece a mão exata depois do flop, mas o pote é decidido com as cartas reais. Nenhum valor foi escolhido para produzir um range esperado.

### Por que o pós-flop importa

| | UTG | HJ | CO | BTN | BB desiste contra UTG | BB desiste contra BTN |
| --- | --- | --- | --- | --- | --- | --- |
| Flop sem apostas (versão anterior) | 12,0% | 19,6% | 24,5% | 32,1% | 0% | 0% |
| **Com apostas (publicada)** | 15,4% | 24,6% | 29,5% | 38,3% | 65% | 37% |
| Ninguém vê o flop | 16,9% | 27,0% | 30,8% | 43,6% | 86% | 71% |

Sem apostas, qualquer mão realiza toda a sua equity, o BB nunca desiste e o BTN prefere o all-in ao raise. Com apostas, o raise volta a ser a abertura principal.

### O que foi medido

Ganho possível de cada posição mudando **só o pré-flop**, em BB por mão, com 150 milhões de sorteios:

| | UTG | UTG+1 | UTG+2 | LJ | HJ | CO | BTN | SB | BB |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Menor estimativa | 0,0006 | 0,0008 | 0,0008 | 0,0009 | 0,0006 | 0,0010 | 0,0009 | 0,0010 | 0,0016 |
| Maior estimativa | 0,0014 | 0,0018 | 0,0022 | 0,0027 | 0,0033 | 0,0042 | 0,0053 | 0,0071 | 0,0099 |

**Em todas as ruas:** um adversário aprendeu durante 15 milhões de mãos contra a solução fixa, uma posição por vez, partindo da própria solução. Não conseguiu ganhar em nenhuma. É um teste fraco: ele também erra, e não achar um ganho não prova que não exista. No motor, o mesmo teste acha mais de 0,1 BB, somando os dois lados, contra uma solução pouco treinada de 2 jogadores.

**Trocando o modelo**, o total de mãos abertas de UTG a BTN muda menos de 1 ponto:

| Aberturas | UTG | HJ | CO | BTN |
| --- | --- | --- | --- | --- |
| Publicada | 15,4% | 24,6% | 29,5% | 38,3% |
| Outra semente | 15,3% | 24,7% | 29,7% | 38,6% |
| Apostas de 33%, 100% e all-in | 14,8% | 24,4% | 29,7% | 37,7% |
| Metade dos grupos de mãos | 15,2% | 24,4% | 29,7% | 38,4% |

### O que entra no app

Limites fixados na Fase 7 e mantidos desde então. Um cenário só é publicado se:

- outra semente muda a chance de jogar cada mão em até 4 pontos, em média;
- outro modelo muda o total de mãos jogadas em até 4 pontos;
- a situação ocorre com ao menos 3% das mãos de quem agiu antes.

| | Publicados | Fora |
| --- | --- | --- |
| RFI | 8 | 0 |
| Fora dos blinds, contra um raise | 21 | 0 |
| SB contra um raise | 7 | 0 |
| BB contra um raise | 8 | 0 |
| Contra uma abertura de all-in | 3 | 33: quase sempre porque essa abertura é rara demais |
| Quem abriu, contra o all-in | 35 | 1: SB contra BB, 5,5 pontos entre modelos |

**A defesa do BB** ficou de fora na Fase 7. Com seis vezes mais rodadas, passou nos mesmos limites:

| Diferença média entre sementes | UTG | UTG+1 | UTG+2 | LJ | HJ | CO | BTN | SB |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 100 milhões de rodadas | 4,2 | 4,6 | 5,0 | 7,5 | 6,0 | 5,0 | 4,1 | 5,1 |
| Quatro vezes 150 milhões | 2,6 | 1,8 | 2,6 | 3,1 | 2,6 | 2,6 | 1,7 | 2,9 |
| Mãos defendidas pelo BB | 34,9% | 37,5% | 41,4% | 47,4% | 54,8% | 60,7% | 62,6% | 81,5% |

**Esse limite é uma média.** O total defendido muda no máximo 0,7 ponto entre sementes, mas mãos isoladas, na fronteira entre pagar e desistir, mudam muito: J2s contra o LJ e A6o contra o UTG, 54 pontos. No conjunto todo, 419 das 9.600 mãos mudam mais de 10 pontos e 44 mudam mais de 30. Nelas, a frequência exata não deve ser levada ao pé da letra.

**Quem abriu, contra o all-in**, parecia oscilar de 8,5 a 22 pontos, e mais rodadas não ajudavam. A Fase 9 achou a causa: quase tudo vinha de mãos que o jogador nunca abre. O motor não as treina ali, e a frequência delas é acaso. No HJ contra o all-in do BTN, a oscilação é de 30,7 pontos nas mãos que ele não abre e de 1,5 nas que abre.

A medida foi corrigida, sem mudar os limites:

- nas respostas de quem já abriu, cada mão pesa o quanto é aberta;
- uma mão aberta em menos de 1% das vezes não tem resposta publicada. O arquivo a lista em `unreached`, e o app mostra que ela não chega ali.

Assim, 35 dos 36 cenários passam. A mesma correção reprovou o SB contra o all-in do BB, que a versão 1.10.0 publicava. Os outros 47 cenários daquela versão não mudaram.

### Limites

- **Não é GTO** e o selo é sempre "Solução aproximada": mãos agrupadas, poucas apostas, no máximo 3 no pote.
- O ganho medido vale dentro do jogo simplificado. No pôquer completo, seria maior.
- Não foi comparado a um solver externo.
- 30, 50 e 100 BB continuam indisponíveis: precisam de 3-bets menores e mais tamanhos de aposta.

### Quanto custaria 30 BB

Medido com um 3-bet de 6 BB além do all-in, em 5 milhões de rodadas:

| | Decisões | Frequências | Tempo por rodada |
| --- | --- | --- | --- |
| 20 BB, como publicado | 38.396 | 4,4 milhões | 1 |
| 30 BB, com 3-bet | 154.686 | 17,1 milhões | 1,6 vez |

Com as mesmas rodadas, cada solução levaria cerca de uma hora em quatro núcleos, e o conjunto com as conferências, perto de 3 horas. É uma estimativa: com quatro vezes mais frequências, pode ser preciso mais rodadas para passar nos limites.

### Árvores com raises, 9 jogadores

| Raises, além do all-in | Limite no pote | Decisões | Chegadas ao flop |
| --- | --- | --- | --- |
| 2,2 | 3 | 764 | 150 |
| 2,2 | 4 | 3.326 | 500 |
| 2,2 e 5 | 3 | 2.406 | 635 |
| 2,2, 7 e 16 | 3 | 6.176 | 1.848 |
| 2,2, 7 e 16 | 4 | 74.090 | 15.722 |

Sem limite no pote, a última passaria de 14 milhões de decisões e de 80 GB.

## Repetir as medições

```bash
cd engine
node ../scripts/export-3max.mjs | cargo run --release --bin research -- comparar 20000000 24000000
cargo run --release --bin research -- escala 9 8000000 1500000
cargo run --release --bin research -- arvore 20

# 9-Max: solução, outra semente e duas variantes do modelo
alias resolver='cargo run --release --bin solve-9max --'
resolver rodadas=150 partes=4 semente=11 sorteios=150 treino=15 > a.json
resolver rodadas=150 partes=4 semente=12 sorteios=20 treino=0 > b.json
resolver rodadas=60 sorteios=20 treino=0 aposta=33 aposta2=100 > c.json
resolver rodadas=60 sorteios=20 treino=0 grupos=10 semente=3 > d.json
node ../scripts/generate-9max.mjs a.json b.json AAAA-MM-DD c.json d.json
```
