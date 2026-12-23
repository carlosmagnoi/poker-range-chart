import { getGame, gameKey, solutionKey, type SolutionQuery } from '../domain/solutionQuery'
import type { Range, RangeSource } from '../types/strategy'
import { getOfficialSet, hasOfficialFailure } from './gtoRepository'
import { findRange, getBuiltInSets } from './rangeRepository'

export type SolutionResult =
  | { status: 'available'; key: string; range: Range; source: RangeSource }
  /** `loadFailed`: a solução pode existir, mas algum arquivo não foi lido nesta visita. */
  | { status: 'unavailable'; key: string; loadFailed: boolean }

/**
 * Procura uma solução calculada pelos parâmetros exatos.
 * Sem correspondência completa a resposta é "indisponível", nunca a mais parecida.
 */
export function requestSolution(query: SolutionQuery): SolutionResult {
  const key = solutionKey(query)
  const wanted = gameKey(query.game)
  for (const set of getBuiltInSets()) {
    const game = getGame(set)
    if (!game || gameKey(game) !== wanted) continue
    const range = findRange(set, query.scenario)
    const source = range?.source ?? set.source
    if (range && source.kind === 'solver') return { status: 'available', key, range, source }
  }
  const official = getGame(getOfficialSet())
  return { status: 'unavailable', key, loadFailed: hasOfficialFailure() && !!official && gameKey(official) === wanted }
}
