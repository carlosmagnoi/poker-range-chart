import type { PositionId, TableFormat } from '../types/strategy'
import { POSITION_ORDER } from './positions'

export interface FormatConfig {
  label: string
  positions: readonly PositionId[]
}

/** Com dois jogadores, o SB é também o botão. */
const HEADS_UP: readonly PositionId[] = ['SB', 'BB']
const THREE_MAX: readonly PositionId[] = ['BTN', 'SB', 'BB']
const SIX_MAX: readonly PositionId[] = ['UTG', 'HJ', 'CO', 'BTN', 'SB', 'BB']

export const FORMATS: Record<TableFormat, FormatConfig> = {
  'mtt-hu': { label: 'MTT Heads-Up', positions: HEADS_UP },
  'mtt-3max': { label: 'MTT 3-Max', positions: THREE_MAX },
  'mtt-6max': { label: 'MTT 6-Max', positions: SIX_MAX },
  'mtt-9max': { label: 'MTT 9-Max', positions: POSITION_ORDER },
  sng: { label: 'Sit and Go', positions: POSITION_ORDER },
  custom: { label: 'Personalizado', positions: POSITION_ORDER },
}

export const FORMAT_ORDER: readonly TableFormat[] = ['mtt-hu', 'mtt-3max', 'mtt-6max', 'mtt-9max', 'sng', 'custom']

export const NAME_SUGGESTIONS: readonly string[] = [
  'MTT Heads-Up',
  'MTT 3-Max',
  'MTT 6-Max',
  'MTT 9-Max',
  'Sit and Go',
  'Estratégia conservadora',
  'Estratégia agressiva',
  'Estratégia personalizada',
]
