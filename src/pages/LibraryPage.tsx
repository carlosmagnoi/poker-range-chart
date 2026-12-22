import { Plus, Upload } from 'lucide-react'
import { useRef, useState } from 'react'
import { HrcImportDialog } from '../components/library/HrcImportDialog'
import { SetFormDialog } from '../components/library/SetFormDialog'
import { SetRow } from '../components/library/SetRow'
import { Dialog } from '../components/ui/Dialog'
import { useLibrary } from '../hooks/useLibrary'
import { useRanges } from '../state/RangesContext'
import type { RangeSet } from '../types/strategy'

type OpenDialog = { type: 'create' } | { type: 'hrc'; file: File } | { type: 'rename' | 'delete'; set: RangeSet } | null

export function LibraryPage() {
  const { pending, set: active, save, saveFailed, dispatch } = useRanges()
  const library = useLibrary()
  const { locked, notice, unreadable } = library
  const [dialog, setDialog] = useState<OpenDialog>(null)
  const fileInput = useRef<HTMLInputElement>(null)
  const close = () => setDialog(null)

  return (
    <div className="library">
      <header>
        <h1>Biblioteca de Ranges</h1>
        <button type="button" className="button-secondary" onClick={() => fileInput.current?.click()}>
          <Upload size={16} aria-hidden="true" />
          Importar JSON ou HRC
        </button>
        <button type="button" className="button" disabled={locked} onClick={() => setDialog({ type: 'create' })}>
          <Plus size={17} aria-hidden="true" />
          Novo conjunto
        </button>
        <input
          ref={fileInput}
          type="file"
          accept=".json,.zip,application/json,application/zip"
          hidden
          onChange={(event) => {
            const file = event.target.files?.[0]
            // Permite escolher o mesmo arquivo de novo depois de corrigi-lo.
            event.target.value = ''
            if (file && /\.zip$/i.test(file.name)) setDialog({ type: 'hrc', file })
            else if (file) void library.importFile(file)
          }}
        />
      </header>

      {locked && (
        <div className="library-pending">
          <p>
            {pending === 1 ? 'Há 1 range não salvo' : `Há ${pending} ranges não salvos`} em "{active.name}". Salve ou descarte
            antes de trocar de conjunto. Copiar e exportar usam só o que está salvo.
          </p>
          <button type="button" className="button-secondary" onClick={() => dispatch({ type: 'discard' })}>
            Descartar
          </button>
          <button type="button" className="button" onClick={save}>
            Salvar
          </button>
          {saveFailed && <p className="form-error">Não foi possível salvar: o navegador recusou a gravação.</p>}
        </div>
      )}

      <p className="library-notice" role="status" data-error={notice?.error}>
        {notice?.text}
      </p>
      {unreadable > 0 && (
        <p className="muted">
          {unreadable === 1 ? '1 conjunto salvo não pôde ser lido' : `${unreadable} conjuntos salvos não puderam ser lidos`} e
          não aparece aqui. Os dados continuam neste navegador.
        </p>
      )}

      <ul>
        {library.sets.map((set) => {
          const isProtected = library.isProtected(set)
          return (
            <SetRow
              key={set.id}
              set={set}
              active={set.id === library.activeId}
              locked={locked}
              onUse={() => library.use(set)}
              onDuplicate={() => library.duplicate(set)}
              onExport={() => library.exportFile(set)}
              onRename={isProtected ? undefined : () => setDialog({ type: 'rename', set })}
              onDelete={isProtected ? undefined : () => setDialog({ type: 'delete', set })}
            />
          )
        })}
      </ul>
      <p className="muted">Os conjuntos ficam só neste navegador. Exporte em JSON para ter uma cópia de segurança.</p>

      {dialog?.type === 'hrc' && (
        <HrcImportDialog file={dialog.file} checkName={library.checkName} onImport={library.importSet} onClose={close} />
      )}
      {dialog?.type === 'create' && (
        <SetFormDialog
          title="Novo conjunto"
          confirmLabel="Criar conjunto"
          withFormat
          checkName={library.checkName}
          onSubmit={library.create}
          onClose={close}
        />
      )}
      {dialog?.type === 'rename' && (
        <SetFormDialog
          title="Renomear conjunto"
          confirmLabel="Renomear"
          initialName={dialog.set.name}
          checkName={(name) => library.checkName(name, dialog.set.name)}
          onSubmit={(name) => library.rename(dialog.set, name)}
          onClose={close}
        />
      )}
      {dialog?.type === 'delete' && (
        <Dialog
          title="Excluir conjunto"
          confirmLabel="Excluir"
          danger
          onConfirm={() => library.remove(dialog.set)}
          onClose={close}
        >
          <p className="muted">
            "{dialog.set.name}" e todos os seus ranges serão apagados deste navegador. Não dá para desfazer.
          </p>
        </Dialog>
      )}
    </div>
  )
}
