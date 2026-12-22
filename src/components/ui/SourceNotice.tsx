import { FlaskConical, PencilRuler } from 'lucide-react'
import type { RangeSource } from '../../types/strategy'

/** Origem dos dados, sempre visível junto do range. */
export function SourceNotice({ source }: { source: RangeSource }) {
  const Icon = source.kind === 'demo' ? FlaskConical : PencilRuler
  return (
    <div className="source-notice" data-kind={source.kind}>
      <Icon size={16} aria-hidden="true" />
      <p>
        <strong>{source.label}</strong>
        {source.note && <span>{source.note}</span>}
      </p>
    </div>
  )
}
