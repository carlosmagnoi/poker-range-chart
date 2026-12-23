// Converte a saída de solver/pushfold3.c no conjunto embutido "MTT 3-Max Push/Fold".
// Uso: node scripts/generate-pushfold.mjs <solucao.json> <AAAA-MM-DD>
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'

const [, , file, date] = process.argv
if (!file || !date) throw new Error('Informe o arquivo da solução e a data do cálculo.')

const SPOTS = {
  'btn-push': ['allin', { situation: 'push-fold', position: 'BTN' }],
  'sb-push': ['allin', { situation: 'push-fold', position: 'SB' }],
  'sb-vs-btn': ['call', { situation: 'facing-allin', position: 'SB', versus: 'BTN' }],
  'bb-vs-btn': ['call', { situation: 'facing-allin', position: 'BB', versus: 'BTN' }],
  'bb-vs-sb': ['call', { situation: 'facing-allin', position: 'BB', versus: 'SB' }],
  'bb-overcall': ['call', { situation: 'allin-overcall', position: 'BB' }],
}

const text = readFileSync(file, 'utf8')
const solutions = JSON.parse(text)
const margin = Math.max(...solutions.flatMap(({ loss }) => loss))
if (!(margin < 0.001)) throw new Error(`Solução imprecisa: ${margin} BB por mão.`)
const shown = (Math.ceil(margin * 10000) / 10000).toLocaleString('pt-BR', { maximumFractionDigits: 4 })

const toHands = (action, spot) =>
  Object.fromEntries(
    Object.entries(spot).map(([hand, [frequency]]) => {
      const fold = Number((100 - frequency).toFixed(1))
      return [hand, { ...(frequency > 0 && { [action]: frequency }), ...(fold > 0 && { fold }) }]
    }),
  )

const ranges = solutions.flatMap(({ stack, spots }) =>
  Object.entries(SPOTS).map(([key, [action, { versus, ...scenario }]]) => ({
    scenario: { ...scenario, stack, ...(versus && { versus }) },
    hands: toHands(action, spots[key]),
  })),
)

const meta = {
  schemaVersion: 2,
  id: 'mtt-3max-pushfold',
  name: 'MTT 3-Max Push/Fold',
  format: 'mtt-3max',
  source: {
    kind: 'solver',
    label: 'Calculado',
    note: 'Equilíbrio de all-in ou fold com 3 jogadores e stacks iguais. Não considera raise menor, limp nem ICM.',
    solution: {
      source: 'Cálculo próprio do projeto',
      solver: 'solver/pushfold3.c',
      method: 'CFR+ sobre 169 tipos de mão, com as cartas de quem desistiu. Equities por Monte Carlo, 6.000 mesas por trio de mãos. Frequências publicadas com 0,1% de resolução, e a precisão é medida sobre elas.',
      game: 'mtt',
      players: 3,
      stacks: solutions.map(({ stack }) => stack),
      ante: { type: 'big-blind', amount: 1 },
      raiseSizes: 'Só all-in',
      model: 'chip-ev',
      accuracy: `Mudando sozinho de estratégia, ninguém ganharia mais que ${shown} BB por mão`,
      exact: true,
      solvedAt: date,
      license: 'Dados próprios do projeto',
      original: { file: 'solucao.json', sha256: createHash('sha256').update(text).digest('hex') },
      checked: true,
    },
  },
}
const head = JSON.stringify(meta, null, 2).replace(/\n}$/, '')
const lines = ranges.map((range) => `    ${JSON.stringify(range)}`).join(',\n')
writeFileSync(new URL('../src/data/solver/pushfold-3max.json', import.meta.url), `${head},\n  "ranges": [\n${lines}\n  ]\n}\n`)
console.log(`${ranges.length} ranges, margem de ${margin} BB por mão`)
