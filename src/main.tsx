import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { loadOfficialSet } from './services/gtoRepository'
import { startPwa } from './services/pwa'
import './styles/index.css'

startPwa()

// Nunca rejeita: sem as soluções, o app abre e avisa que elas estão indisponíveis.
void loadOfficialSet().then(() =>
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  ),
)
