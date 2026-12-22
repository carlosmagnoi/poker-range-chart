import { useState } from 'react'
import { SITUATIONS } from '../../config/situations'
import { describeScenario, describeSpot } from '../../domain/describeScenario'
import { getCopySpots } from '../../domain/editing'
import { getStacks, scenarioKey } from '../../domain/scenario'
import type { RangeEditor } from '../../hooks/useRangeEditor'
import type { StackDepth } from '../../types/strategy'
import { Dialog } from '../ui/Dialog'

interface Props {
  editor: RangeEditor
  onClose: () => void
}

const toggle = <T,>(list: readonly T[], item: T): T[] =>
  list.includes(item) ? list.filter((other) => other !== item) : [...list, item]

/** Escolhe posições e stacks da mesma situação que recebem uma cópia do range atual. */
export function DuplicateDialog({ editor, onClose }: Props) {
  const { set, stored, content } = editor
  const [spots, setSpots] = useState<string[]>([])
  const [stacks, setStacks] = useState<StackDepth[]>([stored.stack])

  const options = getCopySpots(stored, content, set)
  const targets = options
    .filter((spot) => spots.includes(describeSpot(spot)))
    .flatMap((spot) => stacks.map((stack) => ({ ...spot, stack })))
    .filter((target) => scenarioKey(target) !== scenarioKey(stored))
  const replaced = targets.filter(editor.hasData).length

  return (
    <Dialog
      title="Duplicar range"
      confirmLabel={targets.length > 1 ? `Duplicar para ${targets.length} cenários` : 'Duplicar'}
      disabled={targets.length === 0}
      onConfirm={() => editor.duplicateTo(targets)}
      onClose={onClose}
    >
      <p className="muted">
        De {SITUATIONS[stored.situation].label}, {describeScenario(stored)}, para:
      </p>

      <fieldset className="checks">
        <legend>Posições</legend>
        {options.map((spot) => {
          const name = describeSpot(spot)
          return (
            <label key={name}>
              <input type="checkbox" checked={spots.includes(name)} onChange={() => setSpots(toggle(spots, name))} />
              {name}
            </label>
          )
        })}
      </fieldset>
      <fieldset className="checks">
        <legend>Stacks</legend>
        {getStacks(stored.situation, set).map((stack) => (
          <label key={stack}>
            <input type="checkbox" checked={stacks.includes(stack)} onChange={() => setStacks(toggle(stacks, stack))} />
            {stack} BB
          </label>
        ))}
      </fieldset>

      <p className="muted" role="status">
        {targets.length === 0
          ? 'Escolha ao menos um destino diferente do atual.'
          : replaced === 0
            ? 'Nenhum range existente será substituído.'
            : `${replaced} ${replaced === 1 ? 'range existente será substituído' : 'ranges existentes serão substituídos'}. Dá para desfazer em cada um.`}
      </p>
    </Dialog>
  )
}
