import { useState } from 'react'
import { getMissingActiveSet } from '../../services/rangeRepository'
import { useRanges } from '../../state/RangesContext'

/** O conjunto em uso não carregou e o app abriu no padrão: nunca trocar de dados em silêncio. */
export function MissingSetNotice() {
  const { set } = useRanges()
  const [missing] = useState(getMissingActiveSet)
  const [dismissed, setDismissed] = useState(false)
  if (!missing || dismissed) return null

  return (
    <div className="update-notice" role="status">
      <p>
        <strong>"{missing}" não pôde ser carregado</strong>
        <span>O app abriu "{set.name}". Suas edições continuam guardadas.</span>
      </p>
      <button type="button" className="button-secondary" onClick={() => setDismissed(true)}>
        Fechar
      </button>
      <button type="button" className="button" onClick={() => window.location.reload()}>
        Tentar de novo
      </button>
    </div>
  )
}
