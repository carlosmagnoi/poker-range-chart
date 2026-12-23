/** Evento do Chrome e do Edge, ainda fora dos tipos padrão do TypeScript. */
interface InstallPromptEvent extends Event {
  prompt: () => Promise<{ outcome: 'accepted' | 'dismissed' }>
}

export interface PwaState {
  /** Aberto em janela própria, fora do navegador. */
  standalone: boolean
  /** O navegador ofereceu a instalação. */
  canInstall: boolean
  installed: boolean
  /** Arquivos guardados: o app abre sem internet. */
  offlineReady: boolean
  /** Versão nova baixada, à espera de confirmação. */
  updateReady: boolean
}

let state: PwaState = {
  standalone: false,
  canInstall: false,
  installed: false,
  offlineReady: false,
  updateReady: false,
}
let installPrompt: InstallPromptEvent | null = null
let waiting: ServiceWorker | null = null
let reloadOnChange = false
const listeners = new Set<() => void>()

function update(change: Partial<PwaState>) {
  state = { ...state, ...change }
  listeners.forEach((listener) => listener())
}

export const getPwaState = (): PwaState => state

export function subscribePwa(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

function watchUpdates(registration: ServiceWorkerRegistration) {
  const announce = (worker: ServiceWorker | null) => {
    // Sem uma versão ativa, esta é a primeira instalação, e não uma atualização.
    // O controlador não basta: na primeira visita, o Firefox já informa o que acabou de instalar.
    if (!worker || !registration.active || !navigator.serviceWorker.controller) return
    waiting = worker
    update({ updateReady: true })
  }
  announce(registration.waiting)
  registration.addEventListener('updatefound', () => {
    const worker = registration.installing
    worker?.addEventListener('statechange', () => {
      if (worker.state === 'installed') announce(registration.waiting)
    })
  })
  // Um app instalado pode ficar dias aberto: procura versões novas ao voltar para ele.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') registration.update().catch(() => undefined)
  })
}

async function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (reloadOnChange) window.location.reload()
  })
  try {
    watchUpdates(await navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }))
    await navigator.serviceWorker.ready
    update({ offlineReady: true })
  } catch (error) {
    console.warn('Uso offline indisponível:', error)
  }
}

/** Chamado uma vez, antes da interface: o convite de instalação pode chegar cedo. */
export function startPwa(): void {
  update({ standalone: window.matchMedia('(display-mode: standalone)').matches })
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault()
    installPrompt = event as InstallPromptEvent
    update({ canInstall: true })
  })
  window.addEventListener('appinstalled', () => {
    installPrompt = null
    update({ canInstall: false, installed: true })
    void protectData()
  })
  if (import.meta.env.PROD) void registerServiceWorker()
}

export async function installApp(): Promise<void> {
  const prompt = installPrompt
  if (!prompt) return
  // O navegador só aceita usar cada convite uma vez.
  installPrompt = null
  update({ canInstall: false })
  await prompt.prompt()
}

export function applyUpdate(): void {
  // Outra aba já ativou a versão nova: basta recarregar.
  if (waiting?.state === 'activated') return window.location.reload()
  reloadOnChange = true
  waiting?.postMessage('activate-update')
}

/** Pede ao navegador para não apagar os dados quando faltar espaço no disco. */
export async function protectData(): Promise<boolean> {
  return (await navigator.storage?.persist?.().catch(() => false)) ?? false
}

export async function isDataProtected(): Promise<boolean> {
  return (await navigator.storage?.persisted?.().catch(() => false)) ?? false
}
