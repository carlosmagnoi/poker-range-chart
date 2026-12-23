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
  domain/       hands (matriz e combinações), strategy (frequências), scenario (filtros), editing e history (edição), library (conjuntos), stats (indicadores), rangeSchema (validação), dataStatus (confiança), officialSet (exigências do conjunto GTO), solutionQuery (identidade de uma solução)
  engine/       motor em WebAssembly, seu worker e a tradução para os tipos do app ([MOTOR.md](MOTOR.md))
  data/         demo (exemplos) e solver (soluções próprias), em JSON
  services/     storage (LocalStorage), rangeRepository (acesso aos ranges), gtoRepository (soluções de `public/gto`), solutionService (solução por parâmetros), engineClient (pedidos ao motor), files (arquivos), pwa (instalação e atualização)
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
- A origem (`demo`, `manual`, `imported`, `solver`) é obrigatória e aparece na interface.
- Mão ausente significa "sem dados", nunca fold.
- Uma origem `solver` exige a ficha da solução, as 169 mãos e a mesma mesa e stack do cenário.
- Quando o jogador já agiu na mão (Facing 3-Bet, e SB contra o 3-bet do BB), `unreached` pode listar as mãos que ele não leva até ali. Elas contam nas 169 e aparecem sem estratégia, com a explicação.

A versão 1 continua sendo lida: `MP` vira `UTG+2`, e uma origem `solver` sem ficha vira `imported`.

## Origem e confiança

`getDataStatus` calcula o selo. O arquivo não pode declará-lo.

| Selo | Quando |
| --- | --- |
| Solução validada | Ficha com método, precisão e arquivo original, frequências iguais às da solução e conferida. Se houver exploitability, até 0,0005 BB por mão |
| Solução aproximada | Atribuído a um solver, mas falta algo acima. Todo arquivo importado pela Biblioteca começa aqui. Uma solução com `simplified` na ficha nunca sai daqui |
| Importado | Veio de um arquivo, sem ficha |
| Pessoal | Criado ou editado pelo usuário |
| Exemplo, não é GTO | Dados de demonstração |
| Dados GTO indisponíveis | Não há range para o cenário. Nada é estimado |

As soluções do conjunto GTO MTT 9-Max ficam em `public/gto`, fora do código: [GTO-9MAX.md](GTO-9MAX.md). São carregadas antes da primeira tela e guardadas pelo PWA. Se um arquivo falhar, ele fica de fora inteiro e o app abre mesmo assim.

A Biblioteca mostra um selo por conjunto: o do seu range menos confiável. "Carregando" aparece só enquanto o arquivo é baixado. O app não resolve jogos no navegador, então nenhum range aparece como "em cálculo".

## Carregamento dos conjuntos

- O conjunto padrão faz parte do app, que abre mesmo se nenhum outro arquivo puder ser lido.
- Os outros são arquivos separados, baixados por `loadBuiltIn`: o que está em uso, antes da primeira tela; os demais, ao abrir a Biblioteca. Todos passam por `parseRangeSet`.
- Se o conjunto em uso falhar, o app abre no padrão e avisa. A escolha e as edições continuam guardadas.
- O PWA guarda todos na instalação: sem internet, qualquer um abre.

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
- O controle "Ver" mostra uma ação por vez, com o percentual em cada célula. Em telas estreitas, só a cor.
- As cores são faixas proporcionais às frequências, em um só gradiente CSS por célula.

## Formato JSON

```json
{
  "schemaVersion": 2,
  "id": "meu-conjunto",
  "name": "Meu conjunto",
  "format": "mtt-6max",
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

## Situações e filtros

`config/situations.ts` define, para cada situação, quem participa, contra quem e com quais ações. Os filtros, a validação e os testes leem essa mesma tabela.

| Situação | Posições | Contra | Ações, além de all-in e fold |
| --- | --- | --- | --- |
| RFI | UTG a SB | | raise, limp |
| Facing Raise | HJ a BTN | quem age antes | 3-bet, call |
| Facing 3-Bet | UTG a BTN | quem age depois | 4-bet, call |
| Blind Defense | SB, BB | UTG a BTN | 3-bet, call |
| SB vs BB | BB contra raise do SB | SB | 3-bet, call |
| SB vs BB | SB contra 3-bet do BB | BB | 4-bet, call |
| Push/Fold | UTG a SB, 20 BB e os stacks do conjunto | | nenhuma |
| Contra all-in | UTG+1 a BB | quem age antes | call, sem all-in |
| Contra all-in e call | BB, só em 3-Max | | call, sem all-in |

O filtro lista só as situações possíveis na mesa. Em 3-Max não existe Facing Raise, por exemplo.

- **BB em RFI** fica desabilitado: o BB vence se todos desistem.
- **3-Bet** é uma visão: não guarda ranges e destaca o 3-bet e o all-in de Facing Raise, Blind Defense e SB vs BB.
- `normalizeScenario` corrige a seleção quando uma troca torna a combinação impossível.
- A seleção é compartilhada por `ScenarioContext` e fica salva no navegador.
- Cenário sem range mostra "Sem dados", nunca um valor presumido.

Os exemplos cobrem RFI por completo (5 posições × 4 stacks) e um cenário em cada outra situação. São gerados por `scripts/generate-demo.mjs`.

## Edição

```
exemplo original (somente leitura)  →  range salvo  →  rascunho
        JSON embutido                  LocalStorage     memória
```

- Cada cenário editado tem um rascunho com histórico próprio de até 100 passos. Trocar de posição ou de área não o descarta.
- Salvar grava todos os rascunhos pendentes. As outras áreas mostram só o que está salvo.
- Um range salvo se sobrepõe ao original. Restaurar o original e salvar o remove do navegador.
- `setFrequency` mantém a soma em 100%: o fold absorve a diferença e, quando acaba, cedem as ações mais passivas.
- Copiar e duplicar só aceitam destinos onde todas as ações usadas existem.
- Um range que partiu do exemplo continua com esse aviso depois de editado.
- Antes de gravar, o app relê o que está salvo, para não apagar ranges salvos em outra aba.

## Biblioteca

| Formato | Posições |
| --- | --- |
| MTT Heads-Up | SB, BB |
| MTT 3-Max | BTN, SB, BB |
| MTT 6-Max | UTG, HJ, CO, BTN, SB, BB |
| MTT 9-Max, Sit and Go, Personalizado | as anteriores, mais UTG+1, MP e LJ |

- Os conjuntos que vêm com o app são protegidos: não podem ser renomeados nem excluídos. As edições sobre eles ficam à parte, em `saved-ranges` (exemplo), `edits-pushfold-3max`, `edits-pushfold-hu` e `edits-gto-9max`.
- Um range calculado deixa de ser `solver` quando é editado, e vira `imported` quando vem de um arquivo.
- Cada conjunto do usuário ocupa uma chave própria (`set:<id>`), relida antes de cada gravação.
- Um conjunto ilegível é ignorado com aviso, e seus dados não são apagados.
- Com ranges não salvos, a troca de conjunto fica bloqueada até salvar ou descartar.
- Importar sempre cria um conjunto novo. O arquivo passa por `parseRangeSet`, e um erro indica o ponto exato.
- "Criado por você" vira "Importado" ao abrir o arquivo, com a origem declarada nele. Dados de exemplo continuam identificados.
- Stacks fora da configuração aparecem no filtro quando existem nos ranges do conjunto.

## Estatísticas

`computeStats` é uma função pura, usada na página, no Range Chart, no Dashboard e no Editor.

| Indicador | Conta |
| --- | --- |
| Range total | combinações jogadas ÷ 1.326 |
| Combinações | combinações da mão × frequência. AKs com 80% de raise: 4 × 0,8 = 3,2 |
| Tipos de mão | mãos jogadas ao menos uma vez, de 169 |
| Frequência de uma ação | combinações da ação ÷ 1.326 |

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

- **SB vs BB após limp:** as respostas ao limp do SB exigem a ação "Check" e uma linha própria.
