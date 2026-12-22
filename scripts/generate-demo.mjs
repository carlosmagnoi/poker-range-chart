// Gera os ranges de exemplo. Uma pontuação simples ordena as mãos e as larguras abaixo
// decidem as ações. Nada aqui vem de solver: serve só para demonstrar a interface.
import { writeFileSync } from 'node:fs'

const RANKS = 'AKQJT98765432'
const COMBOS = { '': 6, s: 4, o: 12 }

const hands = [...RANKS].flatMap((_, row) =>
  [...RANKS].map((_, col) => {
    const high = Math.min(row, col)
    const low = Math.max(row, col)
    const suffix = row === col ? '' : col > row ? 's' : 'o'
    const value = (index) => 12 - index
    const score = suffix
      ? value(high) * 3.1 + value(low) * 2.1 - (low - high) * 1.1 + (suffix === 's' ? 8 : -5) + (high ? 0 : 8)
      : 36 + value(high) * 5
    return { id: RANKS[high] + RANKS[low] + suffix, score, combos: COMBOS[suffix] }
  }),
)

// Posição de cada mão no baralho ordenado, em % das 1.326 combinações.
const percentile = new Map()
let seen = 0
for (const hand of [...hands].sort((a, b) => b.score - a.score)) {
  percentile.set(hand.id, ((seen + hand.combos / 2) / 1326) * 100)
  seen += hand.combos
}

/** Faixas [ação, até %]: perto de cada fronteira, a frequência se divide com a ação seguinte. */
function build(bands) {
  const steps = [...bands, ['fold', Infinity]]
  return Object.fromEntries(
    hands.map(({ id }) => {
      const p = percentile.get(id)
      const index = steps.findIndex(([, end]) => p <= end)
      const [action, end] = steps[index]
      const previous = steps[index - 1]
      if (steps[index + 1] && p > end * 0.86) return [id, { [action]: 75, [steps[index + 1][0]]: 25 }]
      if (previous && p < previous[1] * 1.12) return [id, { [previous[0]]: 25, [action]: 75 }]
      return [id, { [action]: 100 }]
    }),
  )
}

const OPEN = { UTG: 17, HJ: 22, CO: 29, BTN: 43 }
const STACKS = { 100: 1, 50: 0.95, 30: 0.88, 20: 0.8 }

const ranges = []
const add = (scenario, bands) => ranges.push({ scenario, hands: build(bands) })

for (const [stack, factor] of Object.entries(STACKS)) {
  for (const [position, width] of Object.entries(OPEN)) {
    add({ situation: 'rfi', position, stack: Number(stack) }, [['raise', width * factor]])
  }
  add({ situation: 'rfi', position: 'SB', stack: Number(stack) }, [
    ['raise', 26 * factor],
    ['limp', 62 * factor],
  ])
}
add({ situation: 'facing-raise', position: 'BTN', stack: 100, versus: 'CO' }, [['3bet', 8], ['call', 20]])
add({ situation: 'facing-3bet', position: 'CO', stack: 100, versus: 'BTN' }, [['4bet', 4], ['call', 14]])
add({ situation: 'blind-defense', position: 'BB', stack: 100, versus: 'BTN' }, [['3bet', 11], ['call', 52]])
add({ situation: 'sb-vs-bb', position: 'BB', stack: 100, versus: 'SB' }, [['3bet', 14], ['call', 58]])
add({ situation: 'push-fold', position: 'SB', stack: 20 }, [['allin', 40]])

const set = {
  schemaVersion: 1,
  id: 'demo-mtt-6max',
  name: 'MTT 6-Max (exemplo)',
  format: 'mtt-6max',
  source: {
    kind: 'demo',
    label: 'Dados de exemplo',
    note: 'Valores ilustrativos, criados por uma fórmula simples para demonstrar a interface. Não são GTO nem recomendação de jogo.',
  },
}

const lines = ranges.map((range) => '    ' + JSON.stringify(range))
const head = JSON.stringify(set, null, 2).replace(/\n}$/, '')
const output = new URL('../src/data/demo/demo-range-set.json', import.meta.url)
writeFileSync(output, `${head},\n  "ranges": [\n${lines.join(',\n')}\n  ]\n}\n`)
console.log(`${ranges.length} ranges de exemplo gerados`)
