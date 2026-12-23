# GTO MTT 9-Max

**Estado:** nenhuma solução publicada. O app mostra "Dados GTO indisponíveis" em todos os cenários deste conjunto.

## Parâmetros

| Parâmetro | Valor |
| --- | --- |
| Mesa | 9 jogadores: UTG, UTG+1, UTG+2, LJ, HJ, CO, BTN, SB, BB |
| Modelo | Chip EV |
| Ante | 1 BB, pago pelo BB |
| Raise inicial | 2,2 BB |
| Stacks | 100, 50, 30 e 20 BB |

Ficam em `src/config/gto.ts`. Uma solução com valor diferente é recusada. Os conjuntos **MTT 9-Max 20 BB** e **30 BB (aproximado)** são outros: resolvem um jogo simplificado e não entram aqui.

O primeiro objetivo é RFI: 8 posições em 4 stacks, 32 cenários. O BB não abre o pote.

## O que cada solução precisa ter

- Origem `solver` com a ficha completa: fonte, solver, método, precisão, data, licença, nome e SHA-256 do arquivo original.
- As 169 mãos, com as frequências do solver. Sem arredondar, normalizar ou juntar ações.
- `exact: true` e `checked: true`, depois de comparar com a tela do solver.
- `open` igual a 2.2 na ficha e `sizes.raise` igual a 2.2 em RFI.
- Só os stacks realmente resolvidos. Nunca adaptar uma profundidade a outra.
- Licença que permita distribuir os dados em um repositório público.

## Formato

Um arquivo por stack em `public/gto`, no formato JSON dos conjuntos, com a ficha em `source`:

```json
"source": {
  "kind": "solver",
  "label": "Nome da solução",
  "solution": {
    "source": "Quem calculou",
    "solver": "Nome e versão",
    "method": "Como foi resolvida e o que o solver simplifica",
    "game": "mtt",
    "players": 9,
    "stacks": [20],
    "ante": { "type": "big-blind", "amount": 1 },
    "open": 2.2,
    "raiseSizes": "Todos os tamanhos da árvore",
    "model": "chip-ev",
    "accuracy": "Valor e unidade informados pelo solver",
    "exact": true,
    "solvedAt": "AAAA-MM-DD",
    "license": "Licença ou autorização",
    "original": { "file": "arquivo.zip", "sha256": "..." },
    "checked": true
  }
}
```

## Publicar ou atualizar

1. Coloque o JSON em `public/gto`.
2. Registre em `public/gto/index.json` o nome, a versão e o SHA-256 do JSON:

```json
{ "file": "mtt-9max-20bb.json", "version": "1", "sha256": "..." }
```

3. Rode `npm run validate:gto`. O CI repete a mesma verificação.
4. Envie para `main`. Nenhum código muda, e quem já usa o app recebe o aviso de atualização.

A cada mudança no arquivo, aumente a versão. Ela aparece na ficha, em "Procedência e validação".

## Limite do termo "GTO"

Nenhum solver resolve exatamente uma mesa de 9 com pós-flop: todos simplificam o jogo depois do flop, e pode haver mais de um equilíbrio. Por isso o selo "Solução validada" se refere ao jogo descrito na ficha, e o método e a precisão ficam visíveis.
