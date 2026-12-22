import { useEffect, useEffectEvent } from 'react'

interface Shortcuts {
  undo: () => void
  redo: () => void
  save: () => void
  selectAll: () => void
  clearSelection: () => void
}

const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLInputElement && (target.type === 'number' || target.type === 'text')

/** Ctrl (ou Cmd) + Z, Shift+Z, Y, S e A; Esc limpa a seleção. */
export function useEditorShortcuts(shortcuts: Shortcuts) {
  const handle = useEffectEvent((event: KeyboardEvent) => {
    if (document.querySelector('dialog[open]')) return
    const key = event.key.toLowerCase()
    if (key === 'escape') return shortcuts.clearSelection()
    if (!(event.ctrlKey || event.metaKey) || event.altKey) return

    const command =
      key === 's'
        ? shortcuts.save
        : isTyping(event.target)
          ? undefined
          : key === 'z'
            ? event.shiftKey
              ? shortcuts.redo
              : shortcuts.undo
            : key === 'y'
              ? shortcuts.redo
              : key === 'a'
                ? shortcuts.selectAll
                : undefined
    if (!command) return
    event.preventDefault()
    command()
  })

  useEffect(() => {
    const listener = (event: KeyboardEvent) => handle(event)
    window.addEventListener('keydown', listener)
    return () => window.removeEventListener('keydown', listener)
  }, [])
}
