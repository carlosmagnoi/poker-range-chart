import { Copy, Download, type LucideIcon, Pencil, Trash2 } from 'lucide-react'
import { FORMATS } from '../../config/formats'
import { hasDemoRanges } from '../../domain/library'
import { getSetStatus } from '../../domain/dataStatus'
import type { RangeSet } from '../../types/strategy'
import { MatrixPreview } from '../matrix/MatrixPreview'
import { StatusTag } from '../ui/DataOrigin'

interface Props {
  set: RangeSet
  active: boolean
  locked: boolean
  onUse: () => void
  onDuplicate: () => void
  onExport: () => void
  /** Ausentes nos conjuntos que vêm com o app, que são protegidos. */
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

export function SetRow({ set, active, locked, onUse, onDuplicate, onExport, onRename, onDelete }: Props) {
  const tools: { icon: LucideIcon; label: string; onClick?: () => void; disabled?: boolean }[] = [
    { icon: Pencil, label: 'Renomear', onClick: onRename },
    { icon: Copy, label: 'Duplicar', onClick: onDuplicate },
    { icon: Download, label: 'Exportar JSON', onClick: onExport },
    { icon: Trash2, label: 'Excluir', onClick: onDelete, disabled: active && locked },
  ]

  const containsDemo = hasDemoRanges(set)

  return (
    <li className="set-row" data-active={active || undefined}>
      <MatrixPreview range={set.ranges.find(({ hands }) => Object.keys(hands).length > 0)} />
      <div className="set-info">
        <h2>{set.name}</h2>
        <p>{describeSet(set)}</p>
        <p data-kind={containsDemo ? 'demo' : set.source.kind}>
          {set.source.label}
          {containsDemo && set.source.kind !== 'demo' && ', contém dados de exemplo'}
        </p>
        <StatusTag status={getSetStatus(set)} />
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

/** Conjunto do app cujo arquivo ainda não chegou ou não pôde ser lido. */
export function PendingSetRow({ name, failed }: { name: string; failed: boolean }) {
  return (
    <li className="set-row">
      <MatrixPreview range={undefined} />
      <div className="set-info">
        <h2>{name}</h2>
        {failed && <p>O arquivo não pôde ser lido. Verifique a conexão e recarregue a página.</p>}
        <StatusTag status={failed ? 'unavailable' : 'loading'} />
      </div>
    </li>
  )
}
