# Poker Range Chart

Consulta e estudo de ranges pré-flop para Texas Hold'em MTT 9-Max. React, TypeScript e Vite, sem backend.

- Matriz 13x13 interativa, com frequências por cor.
- Filtros de situação, posição, oponente e stack.
- Editor com seleção múltipla, cópia entre posições, desfazer e refazer.
- Biblioteca de conjuntos, com importação e exportação em JSON.
- Estatísticas sobre as 1.326 combinações.
- Instalável e disponível sem internet.

## Dados GTO

O app ainda não inclui nenhuma solução. Sem dados reais para uma configuração, ele mostra "DADOS GTO NÃO DISPONÍVEIS PARA ESTA CONFIGURAÇÃO" e nunca estima.

| Selo | Significado |
| --- | --- |
| GTO verificado | Conferido com o arquivo original do solver, com precisão e frequências exatas |
| Aproximado | Atribuído a um solver, mas arredondado, sem precisão ou não conferido |
| Pessoal | Criado, editado ou importado sem procedência de solver |

Como gerar e importar soluções do HRC: [docs/IMPORTAR-HRC.md](docs/IMPORTAR-HRC.md). Como incluí-las no conjunto oficial: [src/data/gto/README.md](src/data/gto/README.md).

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
| `npm run icons` | Regera os ícones a partir de `favicon.svg` (requer Playwright) |
| `npm run lint` | Verifica o código |

## Publicar na Vercel

1. Em [vercel.com/new](https://vercel.com/new), importe este repositório.
2. Mantenha as opções detectadas (`vercel.json` já define build e pasta de saída) e clique em **Deploy**. Não há variáveis de ambiente.

Depois disso, cada push em `main` publica uma versão nova, e cada pull request ganha um endereço de teste. Quem já usa o app recebe o aviso de atualização.

Os ranges salvos pertencem ao endereço onde foram criados. Ao trocar de domínio, exporte os conjuntos antes e importe no endereço novo.

## Instalar e usar sem internet

O app é instalável no Windows, no Android e no iPhone, e abre sem conexão depois do primeiro carregamento. A instalação exige `https` ou `localhost`. O service worker só existe no build: teste com `npm run build` e `npm run preview`, não com `npm run dev`.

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

Arquitetura, modelos e fases: [docs/ARQUITETURA.md](docs/ARQUITETURA.md).
