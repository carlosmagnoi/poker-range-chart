# Arquitetura

## Camadas

A dependência segue um só sentido, e nenhum componente visual contém regra estratégica.

```
types, config  →  domain  →  services  →  state, hooks  →  components, pages
 contratos       cálculos    dados e      estado           interface
 e opções        puros       persistência
```

```
src/
  types/        hand.ts (mãos e cartas), strategy.ts (ações, cenário, range, conjunto)
  config/       ações, posições, stacks, situações e navegação
  domain/       hands (matriz e combinações), strategy (frequências), scenario (filtros), editing e history (edição), library (conjuntos), stats (indicadores), rangeSchema (leitura de JSON), dataStatus (confiança e verificações), solver (leitura e conversão de soluções)
  data/gto/     soluções do conjunto oficial, ainda nenhuma
  test/         dados artificiais, só para testes
  services/     storage (LocalStorage), rangeRepository (acesso aos ranges), files e zip (arquivos), hrcImport (exportação do HRC), pwa (instalação e atualização)
  state/        cenário selecionado, ranges salvos e rascunhos
  hooks/        rota, preferências salvas e range ativo
  components/   layout, filters, editor, library, stats, matrix, hand, ui
  pages/        uma por área
  styles/       tokens, base e estilos por área
```

## Modelos

| Modelo | Papel |
| --- | --- |
| `HandId` | Tipo de mão: `AA`, `AKs`, `AKo`. São 169 |
| `Combo` | Duas cartas específicas: `A♠ K♠`. São 1.326 |
| `HandStrategy` | Frequência em % de cada ação, somando 100 |
| `Scenario` | Situação, posição, stack e, quando houver, oponente (`versus`) |
| `Range` | Um cenário e a estratégia de cada mão |
| `RangeSet` | Coleção de ranges com nome, formato de mesa e origem dos dados |

Regras garantidas por `parseRangeSet`, por onde passa todo JSON:

- As frequências de cada mão somam 100%.
- Só entram ações possíveis na situação (em RFI não existe call, por exemplo).
- Posição e oponente precisam ser possíveis na situação e existir no formato do conjunto.
- Cada cenário aparece uma única vez no conjunto.
- A origem (`manual`, `imported`, `solver`) é obrigatória e aparece na interface.
- Dados de solver precisam de procedência completa e passam por todas as verificações de `checkRange`.
- Mão ausente significa "sem dados", nunca fold.

## Matriz 13x13

Linhas e colunas percorrem os ranks `A K Q J T 9 8 7 6 5 4 3 2`.

| Posição | Grupo | Tipos | Combinações |
| --- | --- | --- | --- |
| linha = coluna | pares | 13 | 13 × 6 = 78 |
| coluna > linha | suited | 78 | 78 × 4 = 312 |
| coluna < linha | offsuit | 78 | 78 × 12 = 936 |
| | **total** | **169** | **1.326** |

- As 169 células são calculadas uma vez, no carregamento.
- Cada célula é um botão memorizado: trocar a seleção redesenha apenas as afetadas.
- Um único ouvinte de clique atende a matriz inteira. As setas do teclado percorrem as mãos.
- As cores são faixas proporcionais às frequências, em um só gradiente CSS por célula.

## Formato JSON

```json
{
  "schemaVersion": 2,
  "id": "meu-conjunto",
  "name": "Meu conjunto",
  "format": "mtt-9max",
  "source": { "kind": "manual", "label": "Estudo próprio" },
  "ranges": [
    {
      "scenario": { "situation": "rfi", "position": "BTN", "stack": 50 },
      "hands": { "AA": { "raise": 100 }, "A5o": { "raise": 60, "fold": 40 } }
    }
  ]
}
```

## Fases

| Fase | Entrega |
| --- | --- |
| 1 (feita) | Layout, dashboard, matriz com dados de exemplo |
| 2 (feita) | Filtros de posição, oponente, stack e situação |
| 3 (feita) | Range Editor com desfazer e refazer |
| 4 (feita) | Biblioteca, importação e exportação |
| 5 (feita) | Estatísticas |
| 6 (feita) | PWA e Configurações |
| 7 (feita) | GitHub e Vercel |

Dados GTO: etapa 1 (base 9-Max, procedência e validação) feita. O conversor do HRC (2) está escrito e aguarda um arquivo real para ser conferido: [IMPORTAR-HRC.md](IMPORTAR-HRC.md). Faltam o piloto em 20 BB (3) e as demais profundidades (4).

## Procedência e confiança

Uma solução de solver declara, em `source`:

```json
{
  "kind": "solver",
  "label": "Nome exibido",
  "solution": {
    "source": "quem calculou", "solver": "nome e versão", "game": "mtt", "players": 9, "stack": 20,
    "ante": { "type": "big-blind", "amount": 1 }, "raiseSizes": "como no solver", "model": "chip-ev",
    "solvedAt": "AAAA-MM-DD", "license": "licença", "exact": true,
    "accuracy": "como no solver", "original": { "file": "nome", "sha256": "..." }, "checked": true
  }
}
```

Cada range pode trazer ainda `ev` (por mão e ação, em BB), `sizes` (por ação, em BB), `reach` (parte das vezes em que a mão chega à situação) e `unreached` (mãos que nunca chegam à situação na solução).

- `getDataStatus` calcula o selo. Verificado exige `checked`, `exact`, `accuracy` e `original`.
- Importar pela Biblioteca sempre remove `checked`: o app não tem como conferir o arquivo original.
- `checkRange` confere soma de 100%, 169 mãos sem repetição, combinações por grupo, profundidade, mesa e modalidade. Uma falha recusa o arquivo de solver. Um range pessoal pode ficar incompleto.
- Editar ou copiar uma solução a torna pessoal, com a origem anotada. EV e mãos ausentes deixam de valer.
- `findRepeatedKey` acha mãos duplicadas que `JSON.parse` esconderia.
- Arquivos da versão 1: `MP` vira `UTG+2`, e ranges de fórmula não editados são descartados. As edições antigas viram o conjunto "MTT 6-Max (suas edições)".

## Situações e filtros

`config/situations.ts` define, para cada situação, quem participa, contra quem e com quais ações. Os filtros, a validação e os testes leem essa mesma tabela.

| Situação | Posições | Contra | Ações, além de all-in e fold |
| --- | --- | --- | --- |
| RFI | UTG a SB | | raise, limp |
| Facing Raise | UTG+1 a BTN | quem age antes | 3-bet, call |
| Facing 3-Bet | UTG a BTN | quem age depois | 4-bet, call |
| Blind Defense | SB, BB | UTG a BTN | 3-bet, call |
| SB vs BB | BB contra raise do SB | SB | 3-bet, call |
| SB vs BB | SB contra 3-bet do BB | BB | 4-bet, call |
| Push/Fold | UTG a SB, só 20 BB | | nenhuma |

- **BB em RFI** fica desabilitado: o BB vence se todos desistem.
- **3-Bet** é uma visão: não guarda ranges e destaca o 3-bet e o all-in de Facing Raise, Blind Defense e SB vs BB.
- `normalizeScenario` corrige a seleção quando uma troca torna a combinação impossível.
- A seleção é compartilhada por `ScenarioContext` e fica salva no navegador.
- Cenário sem range avisa que não há dados GTO, nunca um valor presumido.

## Edição

```
conjunto oficial (somente leitura)  →  range salvo  →  rascunho
        JSON embutido                  LocalStorage     memória
```

- Cada cenário editado tem um rascunho com histórico próprio de até 100 passos. Trocar de posição ou de área não o descarta.
- Salvar grava todos os rascunhos pendentes. As outras áreas mostram só o que está salvo.
- Um range salvo se sobrepõe ao original. Restaurar o original e salvar o remove do navegador.
- `setFrequency` mantém a soma em 100%: o fold absorve a diferença e, quando acaba, cedem as ações mais passivas.
- Copiar e duplicar só aceitam destinos onde todas as ações usadas existem.
- Antes de gravar, o app relê o que está salvo, para não apagar ranges salvos em outra aba.

## Biblioteca

| Formato | Posições |
| --- | --- |
| MTT 6-Max | UTG, HJ, CO, BTN, SB, BB |
| MTT 9-Max, Sit and Go, Personalizado | as anteriores, mais UTG+1, UTG+2 e LJ |

- O conjunto oficial é protegido: não pode ser renomeado nem excluído. As edições sobre ele ficam em `official-edits`.
- Cada conjunto do usuário ocupa uma chave própria (`set:<id>`), relida antes de cada gravação.
- Um conjunto ilegível é ignorado com aviso, e seus dados não são apagados.
- Com ranges não salvos, a troca de conjunto fica bloqueada até salvar ou descartar.
- Importar sempre cria um conjunto novo. O arquivo passa por `parseRangeSet`, e um erro indica o ponto exato.
- "Criado por você" vira "Importado" ao abrir o arquivo, com a origem declarada nele.
- Stacks fora da configuração aparecem no filtro quando existem nos ranges do conjunto.

## Estatísticas

`computeStats` é uma função pura, usada na página, no Range Chart, no Dashboard e no Editor.

| Indicador | Conta |
| --- | --- |
| Range total | combinações jogadas ÷ total |
| Combinações | combinações da mão × frequência. AKs com 80% de raise: 4 × 0,8 = 3,2 |
| Tipos de mão | mãos jogadas ao menos uma vez, de 169 |
| Frequência de uma ação | combinações da ação ÷ total |
| Total | 1.326, ou só o que chega à situação quando a solução informa `reach` e `unreached` |

- "Jogada" é qualquer ação que não seja fold. Na visão de 3-Bet, só 3-bet e all-in.
- Mão sem dados tem linha própria e nunca conta como fold.
- A página usa os ranges salvos. O Editor calcula sobre o rascunho, a cada mudança.
- Os tons das ações que aparecem juntas foram validados para daltonismo e visão normal. Ao mudar um deles em `tokens.css`, valide de novo.

## PWA

```
pwa/service-worker.js   modelo do service worker
pwa/vite-plugin.ts      gera dist/sw.js com a lista de arquivos e a versão
src/services/pwa.ts     registro, convite de instalação e atualização
public/                 manifesto e ícones
```

- Todos os arquivos do build são guardados na primeira visita. Depois, o app abre a partir do cache.
- A versão é um hash do conteúdo: qualquer mudança no build gera uma atualização.
- A versão nova espera confirmação. Com ranges não salvos, o botão fica bloqueado, porque atualizar recarrega a página.
- Os ranges ficam no LocalStorage, separados do cache. Atualizar não os afeta.
- `vercel.json` impede o cache de `sw.js` e define a política de segurança: só carrega recursos do próprio domínio.
- Os caminhos supõem o app na raiz do domínio.

## Em aberto

- **Contra all-in:** responder a um open ou 3-bet all-in, comum em 20 BB, ainda não tem situação própria.
- **SB vs BB após limp:** as respostas ao limp do SB exigem a ação "Check" e uma linha própria.
- **Stacks de Push/Fold:** 15 e 10 BB são comuns nessa situação. Basta incluí-los em `config/stacks.ts` e na lista da situação.
