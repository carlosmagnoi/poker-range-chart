import { useState } from 'react'
import { usePwa } from '../../hooks/usePwa'
import { applyUpdate } from '../../services/pwa'
import { useRanges } from '../../state/RangesContext'

/** Aviso de versão nova. Atualizar recarrega a página, então espera o que falta salvar. */
export function UpdateNotice() {
  const { updateReady } = usePwa()
  const { pending } = useRanges()
  const [dismissed, setDismissed] = useState(false)
  if (!updateReady || dismissed) return null

  return (
    <div className="update-notice" role="status">
      <p>
        <strong>Nova versão disponível</strong>
        {pending > 0 && <span>Salve ou descarte suas alterações para atualizar.</span>}
      </p>
      <button type="button" className="button-secondary" onClick={() => setDismissed(true)}>
        Depois
      </button>
      <button type="button" className="button" disabled={pending > 0} onClick={applyUpdate}>
        Atualizar
      </button>
    </div>
  )
}
