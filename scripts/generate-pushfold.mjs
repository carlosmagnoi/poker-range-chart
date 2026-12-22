// Converte a saída de solver/pushfold3.c no conjunto embutido "MTT 3-Max Push/Fold".
// Uso: node scripts/generate-pushfold.mjs <solucao.json> <AAAA-MM-DD>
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

const solutions = JSON.parse(readFileSync(file, 'utf8'))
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
  schemaVersion: 1,
  id: 'mtt-3max-pushfold',
  name: 'MTT 3-Max Push/Fold',
  format: 'mtt-3max',
  source: {
    kind: 'solver',
    label: 'Calculado',
    note:
      'Equilíbrio de all-in ou fold em Chip EV: 3 jogadores, stacks iguais, ante de 1 BB pago pelo BB. ' +
      `Mudando sozinho de estratégia, ninguém ganharia mais que ${shown} BB por mão. ` +
      `Não considera raise menor, limp nem ICM. Calculado em ${date.split('-').reverse().join('/')}.`,
  },
}
const head = JSON.stringify(meta, null, 2).replace(/\n}$/, '')
const lines = ranges.map((range) => `    ${JSON.stringify(range)}`).join(',\n')
writeFileSync(new URL('../src/data/solver/pushfold-3max.json', import.meta.url), `${head},\n  "ranges": [\n${lines}\n  ]\n}\n`)
console.log(`${ranges.length} ranges, margem de ${margin} BB por mão`)
