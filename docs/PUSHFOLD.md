# Push/fold 3-Max

## O jogo resolvido

- BTN, SB e BB com stacks iguais, de 3 a 15 BB.
- SB de 0,5 BB, BB de 1 BB e ante de 1 BB pago pelo BB, incluído no stack dele.
- Chip EV: cada ficha vale o mesmo. Não há ICM nem prêmio.
- Só all-in ou fold. Raise menor, limp e jogo pós-flop não existem aqui, e fazem mais falta quanto maior o stack.
- As cartas de todos contam, inclusive as de quem desistiu.

São seis decisões por stack: all-in do BTN, all-in do SB, SB contra BTN, BB contra BTN, BB contra SB e BB contra os dois.

## Como foi calculado

1. `solver/pushfold3.c` sorteia 6.000 mesas para cada trio de tipos de mão e guarda a parte do pote de cada um.
2. CFR+ com 80 rodadas encontra a estratégia em que ninguém ganha mudando sozinho.
3. As frequências são arredondadas para 0,1%.

## Como foi conferido

| Verificação | Resultado |
| --- | --- |
| Avaliador de mãos contra as 133.784.560 mãos de 7 cartas | contagem exata das nove categorias |
| Margem de erro: ganho de quem mudar sozinho para a melhor resposta, medido em outra tabela, com sorteios independentes | no máximo 0,0002 BB por mão |
| Simulador separado, em Python, jogando as mãos com a solução pronta | 8 milhões de mãos: o ganho de cada jogador bate com o calculado, com desvio máximo de 2,0 erros padrão em 24 comparações |

Com 3 jogadores pode haver mais de um equilíbrio. Este é um deles. Perto do limite entre jogar e desistir, a diferença de EV é quase nula, e outra ferramenta pode mostrar frequências um pouco diferentes.

## Refazer

```bash
gcc -Ofast -march=native -pthread solver/pushfold3.c -o /tmp/pushfold3 -lm
/tmp/pushfold3 conferir
/tmp/pushfold3 tabela 6000 11 /tmp/a.bin
/tmp/pushfold3 tabela 6000 22 /tmp/b.bin
/tmp/pushfold3 resolver /tmp/a.bin /tmp/b.bin 80 15 12 10 8 6 5 4 3 > /tmp/solucao.json
python3 solver/simular.py /tmp/solucao.json 250000
node scripts/generate-pushfold.mjs /tmp/solucao.json AAAA-MM-DD
```
