import { Copy, Download, type LucideIcon, Pencil, Trash2 } from 'lucide-react'
import { FORMATS } from '../../config/formats'
import { getDataStatus } from '../../domain/dataStatus'
import type { RangeSet } from '../../types/strategy'
import { MatrixPreview } from '../matrix/MatrixPreview'

interface Props {
  set: RangeSet
  active: boolean
  locked: boolean
  onUse: () => void
  onDuplicate: () => void
  onExport: () => void
  /** Ausentes no conjunto oficial, que é protegido. */
  onRename?: () => void
  onDelete?: () => void
}

function describeSet({ format, ranges, updatedAt }: RangeSet): string {
  const filled = ranges.filter(({ hands }) => Object.keys(hands).length > 0).length
  return [
    FORMATS[format].label,
    filled === 0 ? 'sem ranges' : `${filled} ${filled === 1 ? 'range' : 'ranges'}`,
    ...(updatedAt ? [`salvo em ${new Date(updatedAt).toLocaleDateString('pt-BR')}`] : []),
  ].join(', ')
}

/** Quantos ranges há de cada nível de confiança. */
function describeStatus({ ranges, source }: RangeSet): string {
  const count = { verified: 0, approximate: 0, personal: 0, unavailable: 0 }
  for (const range of ranges) count[getDataStatus(range, range.source ?? source)]++
  const parts = [
    [count.verified, 'verificado', 'verificados'],
    [count.approximate, 'aproximado', 'aproximados'],
    [count.personal, 'pessoal', 'pessoais'],
  ].flatMap(([total, one, many]) => (total ? [`${total} ${total === 1 ? one : many}`] : []))
  return parts.join(', ')
}

export function SetRow({ set, active, locked, onUse, onDuplicate, onExport, onRename, onDelete }: Props) {
  const tools: { icon: LucideIcon; label: string; onClick?: () => void; disabled?: boolean }[] = [
    { icon: Pencil, label: 'Renomear', onClick: onRename },
    { icon: Copy, label: 'Duplicar', onClick: onDuplicate },
    { icon: Download, label: 'Exportar JSON', onClick: onExport },
    { icon: Trash2, label: 'Excluir', onClick: onDelete, disabled: active && locked },
  ]

  const status = describeStatus(set)

  return (
    <li className="set-row" data-active={active || undefined}>
      <MatrixPreview range={set.ranges.find(({ hands }) => Object.keys(hands).length > 0)} />
      <div className="set-info">
        <h2>{set.name}</h2>
        <p>{describeSet(set)}</p>
        <p>
          {set.source.label}
          {status && `: ${status}`}
        </p>
      </div>
      <div className="set-actions">
        {tools.map(
          ({ icon: Icon, label, onClick, disabled }) =>
            onClick && (
              <button
                type="button"
                key={label}
                className="icon-button"
                title={label}
                aria-label={`${label}: ${set.name}`}
                disabled={disabled}
                onClick={onClick}
              >
                <Icon size={17} aria-hidden="true" />
              </button>
            ),
        )}
      </div>
      {active ? (
        <strong className="set-status">Em uso</strong>
      ) : (
        <button type="button" className="button-secondary set-status" disabled={locked} aria-label={`Usar ${set.name}`} onClick={onUse}>
          Usar
        </button>
      )}
    </li>
  )
}
