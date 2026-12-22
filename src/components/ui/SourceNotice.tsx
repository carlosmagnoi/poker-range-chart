import { Calculator, FlaskConical, PencilRuler } from 'lucide-react'
import type { RangeSource } from '../../types/strategy'

/** Origem dos dados, sempre visível junto do range. */
export function SourceNotice({ source }: { source: RangeSource }) {
  const Icon = { demo: FlaskConical, solver: Calculator, manual: PencilRuler, imported: PencilRuler }[source.kind]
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
