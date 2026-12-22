import { type FormEvent, type ReactNode, useEffect, useId, useRef } from 'react'

interface Props {
  title: string
  confirmLabel: string
  danger?: boolean
  disabled?: boolean
  /** Devolver false mantém o diálogo aberto, por exemplo para mostrar um erro. */
  onConfirm: (form: FormData) => boolean | void | Promise<boolean | void>
  onClose: () => void
  children: ReactNode
}

/** Janela modal nativa: prende o foco e fecha com Esc. */
export function Dialog({ title, confirmLabel, danger, disabled, onConfirm, onClose, children }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const titleId = useId()

  useEffect(() => dialog.current?.showModal(), [])

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if ((await onConfirm(new FormData(event.currentTarget))) !== false) dialog.current?.close()
  }

  return (
    <dialog ref={dialog} className="dialog" aria-labelledby={titleId} onClose={onClose}>
      <form onSubmit={submit}>
        <h2 id={titleId}>{title}</h2>
        {children}
        <footer>
          <button type="button" className="button-secondary" onClick={() => dialog.current?.close()}>
            Cancelar
          </button>
          <button type="submit" className={danger ? 'button danger' : 'button'} disabled={disabled}>
            {confirmLabel}
          </button>
        </footer>
      </form>
    </dialog>
  )
}
