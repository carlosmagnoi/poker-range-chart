import { ClipboardPaste, Copy, CopyPlus, Eraser, History, type LucideIcon, Redo2, Save, Undo2 } from 'lucide-react'
import type { RangeEditor } from '../../hooks/useRangeEditor'

interface ToolProps {
  icon: LucideIcon
  label: string
  hint?: string
  disabled?: boolean
  onClick?: () => void
}

function Tool({ icon: Icon, label, hint, disabled, onClick }: ToolProps) {
  return (
    <button
      type="button"
      className="icon-button"
      aria-label={label}
      title={hint ?? label}
      disabled={disabled ?? !onClick}
      onClick={onClick}
    >
      <Icon size={18} aria-hidden="true" />
    </button>
  )
}

interface Props {
  editor: RangeEditor
  onDuplicate: () => void
}

function getStatus({ saveFailed, pending }: RangeEditor): string {
  if (saveFailed) return 'Não foi possível salvar: o navegador recusou a gravação.'
  if (pending === 0) return ''
  return pending === 1 ? '1 range com alterações não salvas' : `${pending} ranges com alterações não salvas`
}

export function EditorToolbar({ editor, onDuplicate }: Props) {
  const isEmpty = Object.keys(editor.content.hands).length === 0
  return (
    <div className="editor-toolbar" role="toolbar" aria-label="Ferramentas do range">
      <Tool icon={Undo2} label="Desfazer" hint="Desfazer (Ctrl+Z)" disabled={!editor.canUndo} onClick={editor.undo} />
      <Tool icon={Redo2} label="Refazer" hint="Refazer (Ctrl+Y)" disabled={!editor.canRedo} onClick={editor.redo} />
      <hr />
      <Tool icon={Copy} label="Copiar range" disabled={isEmpty} onClick={editor.copy} />
      <Tool
        icon={ClipboardPaste}
        label="Colar range"
        hint={
          editor.hasClipboard && !editor.paste ? 'O range copiado usa ações que não existem aqui' : 'Colar range copiado'
        }
        onClick={editor.paste}
      />
      <Tool icon={CopyPlus} label="Duplicar para outras posições" disabled={isEmpty} onClick={onDuplicate} />
      <hr />
      <Tool icon={Eraser} label="Apagar todo o range" disabled={isEmpty} onClick={editor.clear} />
      <Tool icon={History} label="Restaurar o exemplo original" onClick={editor.restore} />
      <p role="status" data-error={editor.saveFailed || undefined}>
        {getStatus(editor)}
      </p>
      <button type="button" className="button save-button" disabled={editor.pending === 0} onClick={editor.save}>
        <Save size={16} aria-hidden="true" />
        Salvar
      </button>
    </div>
  )
}
