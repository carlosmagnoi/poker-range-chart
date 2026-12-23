import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { loadOfficialSet } from './services/gtoRepository'
import { loadActiveSet } from './services/rangeRepository'
import { startPwa } from './services/pwa'
import './styles/index.css'

startPwa()

// Nenhum dos dois rejeita: sem os arquivos, o app abre e avisa o que está indisponível.
void Promise.all([loadOfficialSet(), loadActiveSet()]).then(() =>
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  ),
)
