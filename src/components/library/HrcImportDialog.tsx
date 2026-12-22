import { useEffect, useState } from 'react'
import { FORMATS } from '../../config/formats'
import { SITUATIONS } from '../../config/situations'
import { formatNumber } from '../../domain/format'
import { buildSolverSet, describeSizes } from '../../domain/solver/buildSolverSet'
import type { Conversion } from '../../domain/solver/convertTree'
import { HRC_FORMAT_CONFIRMED } from '../../domain/solver/hrcReader'
import { HrcImportError, openHrcExport, type OpenedExport } from '../../services/hrcImport'
import type { RangeSet, Solution } from '../../types/strategy'
import { Dialog } from '../ui/Dialog'

interface Props {
  file: File
  checkName: (name: string) => string | null
  onImport: (set: RangeSet) => boolean
  onClose: () => void
}

type Reading = { state: 'reading' } | { state: 'failed'; error: HrcImportError } | { state: 'ready'; data: Ready }

interface Ready {
  opened: OpenedExport
  conversion: Conversion
  /** Refaz a conversão com o EV, depois que a unidade é informada. */
  convert: (evPerBigBlind: number | undefined) => Promise<Conversion>
}

async function read(file: File): Promise<Ready> {
  const { opened, convert } = await openHrcExport(file)
  const run = (evPerBigBlind: number | undefined) => convert(opened.tree, { evPerBigBlind })
  return { opened, conversion: await run(undefined), convert: run }
}

const asImportError = (error: unknown) =>
  error instanceof HrcImportError ? error : new HrcImportError(error instanceof Error ? error.message : String(error))

function Failure({ error }: { error: HrcImportError }) {
  return (
    <>
      <p className="form-error" role="alert">
        Não foi possível ler o arquivo: {error.message}. Nada foi importado.
      </p>
      {error.structure && (
        <label className="form-field">
          Estrutura do arquivo
          <textarea readOnly rows={8} value={error.structure} onFocus={(event) => event.target.select()} />
          <small>São só nomes de campos e tipos. Envie este texto para adaptarmos a leitura.</small>
        </label>
      )}
    </>
  )
}

function Report({ conversion: { ranges, problems, skipped } }: { conversion: Conversion }) {
  const counts = new Map<string, number>()
  for (const { scenario } of ranges) {
    const { label } = SITUATIONS[scenario.situation]
    counts.set(label, (counts.get(label) ?? 0) + 1)
  }
  return (
    <div className="import-report">
      <p>
        <strong>
          {ranges.length} {ranges.length === 1 ? 'range encontrado' : 'ranges encontrados'}
        </strong>
        {[...counts].map(([label, count]) => `${label}: ${count}`).join(', ')}
      </p>
      {problems.length > 0 && (
        <details>
          <summary>
            {problems.length} {problems.length === 1 ? 'decisão não será importada' : 'decisões não serão importadas'}
          </summary>
          <ul>
            {problems.map((problem) => (
              <li key={problem}>{problem}</li>
            ))}
          </ul>
        </details>
      )}
      {(skipped.afterCall > 0 || skipped.afterAllIn > 0) && (
        <p>
          Fora do que o app representa hoje: {skipped.afterAllIn} ramos depois de um all-in e {skipped.afterCall} depois de um
          call ou limp.
        </p>
      )}
    </div>
  )
}

const today = () => new Date().toLocaleDateString('sv-SE')
const text = (form: FormData, field: string) => String(form.get(field) ?? '').trim()

/** Lê a exportação do HRC, mostra o que será importado e pede o que o arquivo não informa. */
export function HrcImportDialog({ file, checkName, onImport, onClose }: Props) {
  const [reading, setReading] = useState<Reading>({ state: 'reading' })
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let current = true
    read(file).then(
      (data) => current && setReading({ state: 'ready', data }),
      (reason) => current && setReading({ state: 'failed', error: asImportError(reason) }),
    )
    return () => {
      current = false
    }
  }, [file])

  const submit = async ({ opened, convert }: Ready, form: FormData): Promise<boolean> => {
    const name = text(form, 'name')
    const problem = checkName(name)
    setError(problem)
    if (problem) return false
    try {
      const unit = text(form, 'evUnit')
      const conversion = await convert(unit === 'bb' ? 1 : unit === 'chips' ? opened.bigBlind : undefined)
      const accuracy = text(form, 'accuracy')
      const { ante, players, stack } = opened.tree
      const solution: Solution = {
        source: text(form, 'source'),
        solver: text(form, 'solver'),
        game: text(form, 'game') as Solution['game'],
        players,
        stack,
        ante: { type: ante === 0 ? 'none' : (text(form, 'anteType') as Solution['ante']['type']), amount: ante },
        raiseSizes: describeSizes(conversion) || 'Só all-in',
        model: text(form, 'model') as Solution['model'],
        solvedAt: text(form, 'solvedAt'),
        license: text(form, 'license'),
        exact: true,
        ...(accuracy ? { accuracy } : {}),
        original: { file: opened.fileName, sha256: opened.sha256 },
        checked: HRC_FORMAT_CONFIRMED,
      }
      return onImport(buildSolverSet(name, conversion, solution))
    } catch (reason) {
      setError(asImportError(reason).message)
      return false
    }
  }

  const data = reading.state === 'ready' ? reading.data : null
  const tree = data?.opened.tree

  return (
    <Dialog
      title="Importar do HRC"
      confirmLabel="Importar"
      disabled={!data || data.conversion.ranges.length === 0}
      onConfirm={(form) => (data ? submit(data, form) : false)}
      onClose={onClose}
    >
      {reading.state === 'reading' && (
        <p className="muted" role="status">
          Lendo {file.name}...
        </p>
      )}
      {reading.state === 'failed' && <Failure error={reading.error} />}
      {data && tree && (
        <>
          <p className="muted">
            {FORMATS[data.conversion.format].label}, {formatNumber(tree.stack)} BB,{' '}
            {tree.ante ? `ante de ${tree.ante.toLocaleString('pt-BR')} BB` : 'sem ante'}
            {data.opened.model && `, modelo "${data.opened.model}"`}. Lido de {file.name}.
          </p>
          <Report conversion={data.conversion} />
          <p className="muted">Preencha como está no HRC. O que você não souber não deve ser presumido.</p>

          <label className="form-field">
            Nome do conjunto
            <input name="name" required maxLength={80} defaultValue={`HRC ${FORMATS[data.conversion.format].label} ${formatNumber(tree.stack)} BB`} />
          </label>
          <label className="form-field">
            Fonte dos dados
            <input name="source" required placeholder="Quem calculou a solução" />
          </label>
          <label className="form-field">
            Solver e versão
            <input name="solver" required placeholder="HRC Classic, versão..." />
          </label>
          <div className="form-pair">
            <label className="form-field">
              Modalidade
              <select name="game" required defaultValue="">
                <option value="" disabled>
                  Escolha
                </option>
                <option value="mtt">MTT</option>
                <option value="cash">Cash game</option>
              </select>
            </label>
            <label className="form-field">
              Modelo
              <select name="model" required defaultValue="">
                <option value="" disabled>
                  Escolha
                </option>
                <option value="chip-ev">Chip EV</option>
                <option value="icm">ICM</option>
              </select>
            </label>
          </div>
          <div className="form-pair">
            {tree.ante > 0 && (
              <label className="form-field">
                Quem paga o ante
                <select name="anteType" required defaultValue="">
                  <option value="" disabled>
                    Escolha
                  </option>
                  <option value="big-blind">Só o BB</option>
                  <option value="per-player">Cada jogador</option>
                </select>
              </label>
            )}
            <label className="form-field">
              Data da solução
              <input name="solvedAt" type="date" required max={today()} />
            </label>
          </div>
          <label className="form-field">
            Unidade do EV no arquivo
            <select name="evUnit" defaultValue="unknown">
              <option value="unknown">Não sei: importar sem EV</option>
              <option value="bb">Big blinds</option>
              <option value="chips">Fichas</option>
            </select>
          </label>
          <label className="form-field">
            Precisão informada pelo solver
            <input name="accuracy" placeholder="Opcional, com a unidade" />
          </label>
          <label className="form-field">
            Licença de utilização
            <input name="license" required placeholder="O que a licença do solver permite" />
          </label>
          {!HRC_FORMAT_CONFIRMED && (
            <p className="muted">
              Os ranges entrarão como "Aproximado" até a leitura do HRC ser conferida com a primeira solução real.
            </p>
          )}
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
        </>
      )}
    </Dialog>
  )
}
