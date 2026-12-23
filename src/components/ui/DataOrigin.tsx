import { Ban, CircleAlert, FileInput, FlaskConical, LoaderCircle, type LucideIcon, ShieldCheck, UserPen } from 'lucide-react'
import { checkRange, type DataStatus, getDataStatus } from '../../domain/dataStatus'
import type { Range, RangeSource, Solution, TableFormat } from '../../types/strategy'


/** `loading`: o arquivo ainda está sendo baixado. */
type Tag = DataStatus | 'loading'

const STATUS: Record<Tag, { icon: LucideIcon; label: string; note?: string; simplifiedNote?: string }> = {
  verified: { icon: ShieldCheck, label: 'Solução validada' },
  approximate: {
    icon: CircleAlert,
    label: 'Solução aproximada',
    note: 'Veio de um solver, mas ainda não passou por todas as verificações.',
    simplifiedNote: 'O jogo resolvido é uma simplificação. Não é GTO.',
  },
  imported: { icon: FileInput, label: 'Importado', note: 'Origem não verificada.' },
  personal: { icon: UserPen, label: 'Pessoal', note: 'Não é uma solução GTO.' },
  demo: { icon: FlaskConical, label: 'Exemplo, não é GTO' },
  unavailable: { icon: Ban, label: 'Indisponível' },
  loading: { icon: LoaderCircle, label: 'Carregando' },
}

const decimal = (value: number) => value.toLocaleString('pt-BR', { maximumFractionDigits: 6 })
const PAYER = { 'big-blind': 'pago pelo BB', 'per-player': 'por jogador' }

function describeSolution(solution: Solution, stack: number): [string, string | undefined][] {
  const { ante } = solution
  return [
    ['Fonte', solution.source],
    ['Solver', solution.solver],
    ['Método', solution.method],
    ...(solution.simplified ? [['Simplificações', solution.simplified] as [string, string]] : []),
    ['Formato', `${solution.game === 'mtt' ? 'MTT' : 'Cash game'}, ${solution.players} jogadores`],
    ['Stack', `${decimal(stack)} BB efetivos`],
    ['Ante', ante.type === 'none' ? 'Sem ante' : `${decimal(ante.amount)} BB ${PAYER[ante.type]}`],
    ['Raises', solution.raiseSizes],
    ['Modelo', solution.model === 'icm' ? 'ICM' : 'Chip EV'],
    ['Precisão', solution.accuracy],
    ...(solution.exploitability === undefined
      ? []
      : [['Exploitability', `${decimal(solution.exploitability)} BB por mão`] as [string, string]]),
    ['Frequências', solution.exact ? 'como na solução' : 'arredondadas'],
    ['Data', solution.solvedAt.split('-').reverse().join('/')],
    ['Versão', solution.version],
    ['Licença', solution.license],
    ['Arquivo', solution.original?.file],
  ]
}

export function StatusTag({ status }: { status: Tag }) {
  const { icon: Icon, label } = STATUS[status]
  return (
    <span className="status-tag" data-status={status}>
      <Icon size={15} aria-hidden="true" />
      {label}
    </span>
  )
}

interface Props {
  range: Range
  source: RangeSource
  format: TableFormat
  /** Desligado quando o selo já está visível ao lado. */
  showTag?: boolean
}

/** Confiança, procedência e verificações dos dados, sempre junto do range. */
export function DataOrigin({ range, source, format, showTag = true }: Props) {
  const status = getDataStatus(range, source)
  if (status === 'unavailable') return null
  const { note, simplifiedNote } = STATUS[status]
  const simplified = source.kind === 'solver' && source.solution.simplified !== undefined
  return (
    <section className="data-origin" aria-label="Origem dos dados">
      {showTag && <StatusTag status={status} />}
      {note && <p>{simplified ? simplifiedNote : note}</p>}
      <p>
        <strong>{source.label}</strong>
        {source.note && <span>{source.note}</span>}
      </p>
      <details>
        <summary>Procedência e validação</summary>
        {source.kind === 'solver' && (
          <dl>
            {describeSolution(source.solution, range.scenario.stack).map(([term, value]) => (
              <div key={term}>
                <dt>{term}</dt>
                <dd>{value ?? 'não informado'}</dd>
              </div>
            ))}
          </dl>
        )}
        <ul>
          {checkRange(range, source, format).map(({ label, ok, detail }) => (
            <li key={label} data-ok={ok}>
              <span className="visually-hidden">{ok ? 'Aprovado: ' : 'Incompleto: '}</span>
              {label}
              <small>{detail}</small>
            </li>
          ))}
        </ul>
      </details>
    </section>
  )
}
