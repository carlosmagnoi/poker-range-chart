# Poker Range Chart

Consulta e estudo de ranges pré-flop para Texas Hold'em MTT. React, TypeScript e Vite, sem backend.

- Matriz 13x13 interativa, com frequências por cor.
- Filtros de situação, posição, oponente e stack.
- Editor com seleção múltipla, cópia entre posições, desfazer e refazer.
- Biblioteca de conjuntos, com importação e exportação em JSON.
- Equity de cada mão contra uma mão, um range ou vários oponentes.
- Estatísticas sobre as 1.326 combinações.
- Instalável e disponível sem internet.

O app traz cinco conjuntos e abre no primeiro:

| Conjunto | O que é |
| --- | --- |
| MTT 3-Max Push/Fold | Equilíbrio calculado de all-in ou fold, de 3 a 15 BB, em Chip EV. [Como foi feito e conferido](docs/PUSHFOLD.md) |
| MTT Heads-Up Push/Fold | All-in ou fold com 2 jogadores, de 3 a 15 BB, resolvido e validado pelo motor do app. [Como foi feito](docs/MOTOR.md#pushfold-de-2-jogadores) |
| MTT 9-Max 20 BB (aproximado) | Quem abre o pote com 9 jogadores e 20 BB, as respostas ao raise, incluindo a defesa dos blinds, e as de quem abriu a um all-in. Calculado com um pós-flop simplificado: é uma aproximação, não GTO. [Método e limites](docs/MULTIAGENTE.md#9-max-a-20-bb) |
| MTT 9-Max 30 BB (aproximado) | O mesmo a 30 BB, com um 3-bet de 6 BB além do all-in. Só 9 das 36 respostas de quem abriu ao 3-bet ficaram estáveis o bastante; as outras aparecem como indisponíveis. [Método e limites](docs/MULTIAGENTE.md#9-max-a-30-bb) |
| GTO MTT 9-Max | Soluções de solver em Chip EV, com raise de 2,2 BB e ante de 1 BB. **Ainda sem nenhuma solução publicada.** [Requisitos e formato](docs/GTO-9MAX.md) |
| MTT 6-Max (exemplo) | Valores gerados por fórmula. Não são GTO nem recomendação de jogo |

## Executar

Requer Node 22.

```bash
npm install
npm run dev
```

| Comando | O que faz |
| --- | --- |
| `npm run build` | Verifica os tipos e gera `dist/` |
| `npm run preview` | Serve a versão de produção |
| `npm test` | Testa a matriz, as combinações, os cenários, a edição, a biblioteca, as estatísticas e a validação dos ranges |
| `npm run validate:gto` | Confere as soluções de `public/gto` |
| `npm run engine:test` | Testa o motor de cálculo (requer Rust) |
| `npm run engine:table` | Refaz a tabela de equities (requer Rust) |
| `npm run engine:solve` | Resolve o push/fold de 2 jogadores (requer Rust) |
| `npm run engine:build` | Recompila o motor para WebAssembly (requer Rust) |
| `npm run demo` | Regera os ranges de exemplo |
| `npm run icons` | Regera os ícones a partir de `favicon.svg` (requer Playwright) |
| `npm run lint` | Verifica o código |

## Publicar na Vercel

1. Em [vercel.com/new](https://vercel.com/new), importe este repositório.
2. Mantenha as opções detectadas (`vercel.json` já define build e pasta de saída) e clique em **Deploy**. Não há variáveis de ambiente.

Depois disso, cada push em `main` publica uma versão nova, e cada pull request ganha um endereço de teste. Quem já usa o app recebe o aviso de atualização.

Os ranges salvos pertencem ao endereço onde foram criados. Ao trocar de domínio, exporte os conjuntos antes e importe no endereço novo.

## GitHub Pages

O build usa caminhos relativos e funciona em uma subpasta: basta publicar a pasta `dist/`. O repositório já traz um fluxo pronto, que só roda quando acionado:

1. Em **Settings > Pages**, escolha **GitHub Actions** como origem.
2. Em **Actions > GitHub Pages**, clique em **Run workflow**.

O Pages não aplica os cabeçalhos de segurança de `vercel.json`. O endereço é outro, e os ranges salvos na Vercel não aparecem nele.

## Instalar e usar sem internet

O app é instalável no Windows, no Android e no iPhone, e abre sem conexão depois do primeiro carregamento. A instalação exige `https` ou `localhost`. O service worker só existe no build: teste com `npm run build` e `npm run preview`, não com `npm run dev`.

Testado em Chromium, Firefox 162 e WebKitGTK 2.52, o motor do Safari no Linux. Não foi testado em um iPhone.

## Atalhos do Range Editor

| Atalho | O que faz |
| --- | --- |
| Clique ou arraste | Marca ou desmarca mãos |
| Shift + clique | Marca o bloco desde a última mão |
| Setas e Espaço | Percorre e marca pelo teclado |
| Ctrl + Z, Ctrl + Y | Desfaz e refaz |
| Ctrl + A, Esc | Seleciona tudo e limpa a seleção |
| Ctrl + S | Salva |

Os ranges salvos ficam só neste navegador. Limpar os dados do site apaga tudo: exporte os conjuntos em JSON pela Biblioteca para ter uma cópia.

Arquitetura e modelos: [docs/ARQUITETURA.md](docs/ARQUITETURA.md). Motor de cálculo: [docs/MOTOR.md](docs/MOTOR.md).
