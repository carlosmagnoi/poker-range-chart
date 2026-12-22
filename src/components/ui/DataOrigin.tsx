import { CircleAlert, type LucideIcon, ShieldCheck, UserPen } from 'lucide-react'
import { type Check, checkRange, type DataStatus, getDataStatus } from '../../domain/dataStatus'
import type { Range, RangeSource, Solution, TableFormat } from '../../types/strategy'

type Available = Exclude<DataStatus, 'unavailable'>

const STATUS: Record<Available, { icon: LucideIcon; label: string; note: string }> = {
  verified: {
    icon: ShieldCheck,
    label: 'GTO verificado',
    note: 'Conferido com o arquivo original do solver.',
  },
  approximate: {
    icon: CircleAlert,
    label: 'Aproximado',
    note: 'Atribuído a um solver, mas arredondado, sem precisão informada ou não conferido com o original.',
  },
  personal: {
    icon: UserPen,
    label: 'Pessoal',
    note: 'Não é uma solução GTO verificada.',
  },
}

const ANTE = { none: 'Sem ante', 'big-blind': 'pago pelo BB', 'per-player': 'por jogador' }

function describeSolution(solution: Solution): [string, string][] {
  const { ante } = solution
  return [
    ['Fonte', solution.source],
    ['Solver', solution.solver],
    ['Formato', `${solution.game === 'mtt' ? 'MTT' : 'Cash game'}, ${solution.players} jogadores`],
    ['Profundidade', `${solution.stack} BB efetivos`],
    ['Ante', ante.type === 'none' ? ANTE.none : `${ante.amount.toLocaleString('pt-BR')} BB ${ANTE[ante.type]}`],
    ['Raises', solution.raiseSizes],
    ['Modelo', solution.model === 'icm' ? 'ICM' : 'Chip EV'],
    ['Data', solution.solvedAt.split('-').reverse().join('/')],
    ['Precisão', solution.accuracy ?? 'não informada'],
    ['Frequências', solution.exact ? 'como no solver' : 'arredondadas'],
    ['Licença', solution.license],
    ['Arquivo', solution.original?.file ?? 'não informado'],
  ]
}

export function StatusTag({ status }: { status: Available }) {
  const { icon: Icon, label } = STATUS[status]
  return (
    <span className="status-tag" data-status={status}>
      <Icon size={15} aria-hidden="true" />
      {label}
    </span>
  )
}

const CheckItem = ({ label, ok, detail }: Check) => (
  <li data-ok={ok}>
    <span className="visually-hidden">{ok ? 'Aprovado: ' : 'Incompleto: '}</span>
    {label}
    <small>{detail}</small>
  </li>
)

interface Props {
  range: Range
  source: RangeSource
  format: TableFormat
}

/** Confiança, procedência e verificações dos dados, sempre junto do range. */
export function DataOrigin({ range, source, format }: Props) {
  const status = getDataStatus(range, source)
  if (status === 'unavailable') return null
  return (
    <section className="data-origin" data-status={status} aria-label="Origem dos dados">
      <StatusTag status={status} />
      <p>{STATUS[status].note}</p>
      <p>
        {source.label}
        {source.note && `. ${source.note}`}
      </p>
      <details>
        <summary>Procedência e validação</summary>
        {source.kind === 'solver' && (
          <dl>
            {describeSolution(source.solution).map(([term, value]) => (
              <div key={term}>
                <dt>{term}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        )}
        <ul>
          {checkRange(range, source, format).map((check) => (
            <CheckItem key={check.label} {...check} />
          ))}
        </ul>
      </details>
    </section>
  )
}
