// Converte a saída de engine/src/bin/solve-9max.rs no conjunto embutido "MTT 9-Max N BB (aproximado)".
// O stack vem da solução.
// Uso: node scripts/generate-9max.mjs <solucao.json> <outra-semente.json> <AAAA-MM-DD> <variante.json...>
//
// As variantes mudam o modelo do pós-flop: tamanhos de aposta ou grupos de mãos. Um cenário só é publicado
// se quase não depende da semente nem do modelo. Os outros ficam indisponíveis. Ver docs/MULTIAGENTE.md.
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'

const [, , file, seedFile, date, ...variantFiles] = process.argv
if (!/^\d{4}-\d{2}-\d{2}$/.test(date ?? '') || variantFiles.length === 0) {
  throw new Error('Informe a solução, a de outra semente, a data do cálculo e ao menos uma variante.')
}

/** Ganho máximo de uma posição ao mudar sozinha, em BB por mão. */
const MAX_GAIN = 0.02
/** Diferença média por mão entre as sementes, em pontos percentuais. */
const MAX_NOISE = 4
/** Quanto o total de mãos jogadas pode mudar com o modelo, em pontos percentuais. */
const MAX_SHIFT = 4
/** Se a situação quase nunca acontece, o motor quase não a treinou. Em % das mãos de quem agiu antes. */
const MIN_REACHED = 3

/** Mão que o jogador abre menos que isto, em %, não tem resposta publicada: ela quase nunca chega ali. */
const MIN_OPENED = 1

const SEATS = ['UTG', 'UTG+1', 'UTG+2', 'LJ', 'HJ', 'CO', 'BTN', 'SB', 'BB']
const RANKS = 'AKQJT98765432'
/** Mesma ordem da matriz: linha por linha. */
const HANDS = [...RANKS].flatMap((_, row) =>
  [...RANKS].map((_, col) => ({
    id: RANKS[Math.min(row, col)] + RANKS[Math.max(row, col)] + (row === col ? '' : col > row ? 's' : 'o'),
    combos: row === col ? 6 : col > row ? 4 : 12,
  })),
)
/** Média por combinação. `weights` diz quanto cada mão conta. */
function average(values, weights = values.map(() => 1)) {
  const total = HANDS.reduce((sum, { combos }, i) => sum + combos * weights[i], 0)
  return values.reduce((sum, value, i) => sum + HANDS[i].combos * weights[i] * value, 0) / total
}

const read = (name) => {
  const text = readFileSync(name, 'utf8')
  const solution = JSON.parse(text)
  const spots = new Map(solution.spots.map((spot) => [`${spot.seat}|${spot.before.join('|')}`, spot]))
  return { ...solution, text, spots }
}
const main = read(file)
const seed = read(seedFile)
const variants = variantFiles.map(read)
const { options } = main
/** 3-bet menor que o all-in, em milésimos de BB. Zero quando só existe o all-in. */
const { raise3 } = options
const THREE_BET = raise3 ? `raise${raise3}` : 'allin'

const changed = (other) => Object.keys(options).filter((name) => options[name] !== other.options[name])
const EFFORT = ['sorteios', 'treino', 'rodadas', 'semente', 'partes']
if (options.semente === seed.options.semente) throw new Error('As duas soluções usaram a mesma semente.')
if (changed(seed).some((name) => !EFFORT.includes(name))) throw new Error('A segunda solução é de outro jogo.')
for (const variant of variants) {
  const differs = changed(variant).filter((name) => !EFFORT.includes(name))
  if (differs.length === 0 || differs.some((name) => !['aposta', 'aposta2', 'grupos'].includes(name))) {
    throw new Error(`Variante inesperada: ${differs.join(', ') || 'igual à principal'}.`)
  }
}
const gain = Math.max(...main.high)
if (!(gain <= MAX_GAIN)) throw new Error(`Alguém ganharia até ${gain} BB por mão, acima de ${MAX_GAIN}.`)
if (main.trained.length !== 9) throw new Error('Falta o adversário treinado.')
const trained = Math.max(...main.trained)
if (!(trained <= MAX_GAIN)) throw new Error(`O adversário treinado ganhou ${trained} BB por mão.`)

/** Situação do app para uma decisão do motor, e o tamanho das ações dela. */
function toScenario({ seat, before }) {
  const { stack } = options
  if (before.length === 0) return { situation: 'rfi', position: seat, stack }
  const [[opener, first], reply] = before.map((text) => text.split(' '))
  if (reply) {
    if (first !== 'raise2200' || opener !== seat || reply[1] !== THREE_BET) return undefined
    const situation = seat === 'SB' ? 'sb-vs-bb' : 'facing-3bet'
    return { situation, position: seat, stack, versus: reply[0] }
  }
  // O app não tem uma situação para o BB contra o limp do SB, nem para o all-in quando o 3-bet é menor.
  if (first === 'call') return undefined
  if (first === 'allin') return { situation: 'facing-allin', position: seat, stack, versus: opener }
  const blind = seat === 'SB' || seat === 'BB'
  const situation = opener === 'SB' ? 'sb-vs-bb' : blind ? 'blind-defense' : 'facing-raise'
  return { situation, position: seat, stack, versus: opener }
}

const played = ({ actions, hands }) => hands.map((mix) => 100 - mix[actions.indexOf('fold')])
/** Frequência da ação que leva a esta decisão, na estratégia de quem a tomou por último. */
function reached({ before }) {
  if (before.length === 0) return 100
  const [seat, action] = before.at(-1).split(' ')
  const spot = main.spots.get(`${seat}|${before.slice(0, -1).join('|')}`)
  return average(spot.hands.map((mix) => mix[spot.actions.indexOf(action)]))
}

/**
 * Quanto cada mão chega a esta decisão pelas ações do próprio jogador, em %. Uma mão que ele não abre
 * nunca responde a um reraise: o motor não a treina, e a frequência dela ali é só acaso.
 */
function opened({ seat, before }) {
  const own = before.findIndex((text) => text.startsWith(`${seat} `))
  if (own < 0) return HANDS.map(() => 100)
  const spot = main.spots.get(`${seat}|${before.slice(0, own).join('|')}`)
  return spot.hands.map((mix) => {
    const frequency = mix[spot.actions.indexOf(before[own].split(' ')[1])]
    return frequency < MIN_OPENED ? 0 : frequency
  })
}

const ACTIONS = { raise2200: 'raise', [`raise${raise3}`]: '3bet', allin: 'allin', call: 'call', fold: 'fold' }
const ranges = []
const left = []
let noise = 0
/** Mão que mais muda entre as sementes. A média por cenário esconde esses casos. */
let worst = 0
let shift = 0
/** Quanto a escolha entre call, raise e all-in muda entre as sementes. Os limites olham só jogar ou desistir. */
let split = 0
for (const [key, spot] of main.spots) {
  const scenario = toScenario(spot)
  if (!scenario) continue
  const mine = played(spot)
  const other = played(seed.spots.get(key))
  const differences = mine.map((value, i) => Math.abs(value - other[i]))
  const weights = opened(spot)
  const spotNoise = average(differences, weights)
  const spotShift = Math.max(...variants.map(({ spots }) => Math.abs(average(mine, weights) - average(played(spots.get(key)), weights))))
  if (reached(spot) < MIN_REACHED || spotNoise > MAX_NOISE || spotShift > MAX_SHIFT) {
    left.push(`${key}: ocorre ${reached(spot).toFixed(1)}%, semente ${spotNoise.toFixed(1)}, modelo ${spotShift.toFixed(1)}`)
    continue
  }
  noise = Math.max(noise, spotNoise)
  worst = Math.max(worst, ...differences.filter((_, i) => weights[i] > 0))
  shift = Math.max(shift, spotShift)
  const again = seed.spots.get(key).hands
  const mixes = spot.hands.map((mix, i) => mix.reduce((sum, value, a) => sum + Math.abs(value - again[i][a]), 0) / 2)
  split = Math.max(split, average(mixes, weights))
  const rfi = scenario.situation === 'rfi'
  const name = (action) => (rfi && action === 'call' ? 'limp' : ACTIONS[action])
  ranges.push({
    scenario,
    hands: Object.fromEntries(
      spot.hands.flatMap((mix, i) => {
        if (weights[i] === 0) return []
        const actions = mix.map((frequency, a) => [name(spot.actions[a]), frequency])
        return [[HANDS[i].id, Object.fromEntries(actions.filter(([, value]) => value > 0))]]
      }),
    ),
    ...(weights.includes(0) && { unreached: HANDS.filter((_, i) => weights[i] === 0).map(({ id }) => id) }),
    ...(rfi && { sizes: { raise: 2.2 } }),
    ...(spot.actions.includes(THREE_BET) && raise3 && !rfi && { sizes: { '3bet': raise3 / 1000 } }),
  })
}
const opens = ranges.filter(({ scenario }) => scenario.situation === 'rfi')
if (opens.length !== 8) throw new Error(`Só ${opens.length} de 8 aberturas passaram.\n${left.join('\n')}`)
ranges.sort((a, b) => SEATS.indexOf(a.scenario.position) - SEATS.indexOf(b.scenario.position))
ranges.sort((a, b) => (b.scenario.situation === 'rfi') - (a.scenario.situation === 'rfi'))

const shown = (value, digits) => value.toLocaleString('pt-BR', { maximumFractionDigits: digits })
const up = (value, digits) => shown(Math.ceil(value * 10 ** digits) / 10 ** digits, digits)
const attack = `Um adversário treinado por ${options.treino} milhões de mãos para mudar todas as ruas ${trained > 0 ? `ganhou até ${up(trained, 3)} BB` : 'não conseguiu ganhar'}`
const meta = {
  schemaVersion: 2,
  id: `mtt-9max-${options.stack}bb-aproximado`,
  name: `MTT 9-Max ${options.stack} BB (aproximado)`,
  format: 'mtt-9max',
  source: {
    kind: 'solver',
    label: 'Calculado pelo motor do app',
    note: `Aproximação: depois do flop há poucos tamanhos de aposta e as mãos são agrupadas por força. Outros tamanhos e grupos mudam o total de mãos jogadas em até ${up(shift, 1)} pontos percentuais. Em mãos no limite entre jogar e desistir, a frequência é instável: repetindo o cálculo, uma delas mudou ${shown(worst, 0)} pontos. A escolha entre call, raise e all-in oscila mais: até ${up(split, 1)} pontos por mão, em média, no pior cenário. Não foi comparado a um solver externo.`,
    solution: {
      source: 'Cálculo próprio do projeto',
      solver: 'engine 0.2.0',
      method: `CFR por amostragem, média de ${options.partes} soluções independentes com ${shown(options.rodadas, 0)} milhões de rodadas cada. No pré-flop, 169 classes de mão, com as cartas de quem desistiu. Frequências publicadas com 0,1% de resolução. Repetido com outra semente: as frequências de jogar diferem em até ${up(noise, 1)} pontos, em média por cenário.`,
      simplified: `Depois do flop, as mãos são agrupadas em ${options.grupos * 3} grupos de força e potencial (${options.grupos * 2} no river), e só há check, aposta de ${options.aposta}% do pote, all-in, call e fold. No máximo ${options.entram} jogadores entram no pote. Contra um raise só existe fold, call${raise3 ? `, 3-bet de ${shown(raise3 / 1000, 1)} BB` : ''} ou all-in. ${raise3 ? 'Contra um 3-bet, fold, call ou all-in. ' : ''}Só o SB pode dar limp.`,
      game: 'mtt',
      players: 9,
      stacks: [options.stack],
      ante: { type: 'big-blind', amount: 1 },
      open: 2.2,
      raiseSizes: `Open 2,2 BB ou all-in. ${raise3 ? `3-bet de ${shown(raise3 / 1000, 1)} BB ou all-in, 4-bet só all-in` : 'Reraise só all-in'}. Depois do flop, ${options.aposta}% do pote ou all-in`,
      model: 'chip-ev',
      accuracy: `Mudando sozinho o pré-flop, ninguém ganharia mais que ${up(gain, 3)} BB por mão. ${attack}. Medido no jogo simplificado`,
      exact: true,
      solvedAt: date,
      license: 'Dados próprios do projeto',
      original: { file: `solucao-9max-${options.stack}bb.json`, sha256: createHash('sha256').update(main.text).digest('hex') },
      checked: true,
    },
  },
}
const head = JSON.stringify(meta, null, 2).replace(/\n}$/, '')
const lines = ranges.map((range) => `    ${JSON.stringify(range)}`).join(',\n')
writeFileSync(new URL(`../src/data/solver/9max-${options.stack}bb.json`, import.meta.url), `${head},\n  "ranges": [\n${lines}\n  ]\n}\n`)
console.log(`${ranges.length} ranges, ganho de até ${gain} BB (treinado ${trained}), semente ${noise.toFixed(2)}, modelo ${shift.toFixed(2)}, ação ${split.toFixed(2)}`)
console.log(`${left.length} de fora:\n${left.join('\n')}`)
