// Converte a saída de engine/src/bin/solve-pushfold.rs no conjunto embutido "MTT Heads-Up Push/Fold".
// Só grava se o erro estiver abaixo do limite e se CFR+ e CFR concordarem.
// Uso: node scripts/generate-headsup.mjs <solucao.json> <AAAA-MM-DD>
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { MAX_EXPLOITABILITY } from '../src/config/gto.ts'

const [, , file, date] = process.argv
if (!file || !date) throw new Error('Informe o arquivo da solução e a data do cálculo.')

const text = readFileSync(file, 'utf8')
const solutions = JSON.parse(text)
const [rounds, checkRounds] = ['plus', 'original'].map((method) => {
  const [first, ...others] = solutions.map((solution) => solution[method].rounds)
  if (others.some((other) => other !== first)) throw new Error('Os stacks usaram rodadas diferentes.')
  return first.toLocaleString('pt-BR')
})
const sum = ({ gains }) => gains[0] + gains[1]
// Com dois jogadores e soma zero, a exploitability é a média dos ganhos possíveis.
const exploitability = Math.max(...solutions.map(({ plus }) => sum(plus) / 2))
if (exploitability > MAX_EXPLOITABILITY) throw new Error(`Erro de ${exploitability} BB, acima do limite de ${MAX_EXPLOITABILITY}.`)
// O valor do jogo é único: dois métodos corretos só podem diferir pelo próprio erro.
for (const { stack, plus, original } of solutions) {
  const difference = Math.abs(plus.value - original.value)
  if (difference > sum(plus) + sum(original) + 1e-7) throw new Error(`Em ${stack} BB os métodos discordam em ${difference} BB.`)
}
const rounded = Math.ceil(exploitability * 1e6) / 1e6

const RANKS = 'AKQJT98765432'
/** Mesma ordem da matriz: linha por linha. */
const HANDS = [...RANKS].flatMap((_, row) =>
  [...RANKS].map((_, col) => RANKS[Math.min(row, col)] + RANKS[Math.max(row, col)] + (row === col ? '' : col > row ? 's' : 'o')),
)
const toHands = (action, frequencies) =>
  Object.fromEntries(
    frequencies.map((frequency, i) => {
      const fold = Number((100 - frequency).toFixed(1))
      return [HANDS[i], { ...(frequency > 0 && { [action]: frequency }), ...(fold > 0 && { fold }) }]
    }),
  )

const ranges = solutions.flatMap(({ stack, push, call }) => [
  { scenario: { situation: 'push-fold', position: 'SB', stack }, hands: toHands('allin', push) },
  { scenario: { situation: 'facing-allin', position: 'BB', versus: 'SB', stack }, hands: toHands('call', call) },
])

const meta = {
  schemaVersion: 2,
  id: 'mtt-hu-pushfold',
  name: 'MTT Heads-Up Push/Fold',
  format: 'mtt-hu',
  source: {
    kind: 'solver',
    label: 'Calculado pelo motor do app',
    note: 'All-in ou fold com 2 jogadores e stacks iguais. O SB é também o botão. Não considera raise menor, limp nem ICM.',
    solution: {
      source: 'Cálculo próprio do projeto',
      solver: 'engine 0.1.0',
      method: `CFR+, ${rounds} rodadas, sobre 169 classes de mão. Equity exata, com as cartas de um mudando a chance das do outro. Frequências publicadas com 0,1% de resolução, e o erro é medido sobre elas. Conferido com o CFR original, ${checkRounds} rodadas: mesmo valor do jogo, dentro do erro.`,
      game: 'mtt',
      players: 2,
      stacks: solutions.map(({ stack }) => stack),
      ante: { type: 'big-blind', amount: 1 },
      raiseSizes: 'Só all-in',
      model: 'chip-ev',
      accuracy: 'Melhor resposta exata de cada jogador, no pior dos stacks',
      exploitability: rounded,
      exact: true,
      solvedAt: date,
      license: 'Dados próprios do projeto',
      original: { file: 'solucao-hu.json', sha256: createHash('sha256').update(text).digest('hex') },
      // As conferências acima interrompem a geração se algo não bater.
      checked: true,
    },
  },
}
const head = JSON.stringify(meta, null, 2).replace(/\n}$/, '')
const lines = ranges.map((range) => `    ${JSON.stringify(range)}`).join(',\n')
writeFileSync(new URL('../src/data/solver/pushfold-hu.json', import.meta.url), `${head},\n  "ranges": [\n${lines}\n  ]\n}\n`)
console.log(`${ranges.length} ranges, exploitability máxima de ${exploitability} BB por mão`)
