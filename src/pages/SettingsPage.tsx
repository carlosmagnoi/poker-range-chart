import { Download, Trash2 } from 'lucide-react'
import { type ReactNode, useEffect, useState } from 'react'
import { Dialog } from '../components/ui/Dialog'
import { routeHref } from '../config/navigation'
import { usePwa } from '../hooks/usePwa'
import { installApp, isDataProtected, protectData } from '../services/pwa'
import { clearStored } from '../services/storage'

function Setting({ title, children, action }: { title: string; children: ReactNode; action?: ReactNode }) {
  return (
    <section className="setting">
      <div>
        <h2>{title}</h2>
        <p>{children}</p>
      </div>
      {action}
    </section>
  )
}

export function SettingsPage() {
  const { standalone, installed, canInstall, offlineReady } = usePwa()
  const [isProtected, setProtected] = useState<boolean | null>(null)
  const [refused, setRefused] = useState(false)
  const [erasing, setErasing] = useState(false)

  useEffect(() => {
    void isDataProtected().then(setProtected)
  }, [installed])

  const protect = async () => {
    const done = await protectData()
    setProtected(done)
    setRefused(!done)
  }

  return (
    <div className="settings">
      <h1>Configurações</h1>

      <Setting
        title="Instalar como aplicativo"
        action={
          canInstall && (
            <button type="button" className="button" onClick={() => void installApp()}>
              <Download size={16} aria-hidden="true" />
              Instalar
            </button>
          )
        }
      >
        {standalone
          ? 'Você está usando o aplicativo instalado.'
          : installed
            ? 'Instalado. Abra pelo ícone no menu Iniciar ou na tela inicial.'
            : canInstall
              ? 'Abre em janela própria, com ícone no computador ou no celular.'
              : 'No Chrome ou no Edge, use o ícone de instalação na barra de endereço ou o menu do navegador. No iPhone, abra no Safari e escolha Compartilhar, Adicionar à Tela de Início. Se já estiver instalado, abra pelo ícone.'}
      </Setting>

      <Setting title="Uso sem internet">
        {offlineReady
          ? 'Pronto. Todas as áreas abrem e salvam sem conexão.'
          : 'Ainda não disponível nesta visita. Depende do primeiro carregamento completo e de um navegador compatível.'}
      </Setting>

      <Setting
        title="Proteger dados salvos"
        action={
          isProtected === false && (
            <button type="button" className="button-secondary" onClick={() => void protect()}>
              Proteger
            </button>
          )
        }
      >
        {isProtected
          ? 'O navegador não apagará seus ranges para liberar espaço. Limpar os dados do site ainda os remove.'
          : refused
            ? 'O navegador recusou por enquanto. Instalar o aplicativo costuma liberar a proteção.'
            : 'Com pouco espaço em disco, o navegador pode apagar dados de sites. Peça para manter os seus.'}
      </Setting>

      <Setting
        title="Apagar tudo"
        action={
          <button type="button" className="button-secondary" onClick={() => setErasing(true)}>
            <Trash2 size={16} aria-hidden="true" />
            Apagar dados
          </button>
        }
      >
        Remove deste navegador todos os conjuntos, edições e preferências. Antes, exporte o que quiser guardar na{' '}
        <a href={routeHref('biblioteca')}>Biblioteca</a>.
      </Setting>

      {erasing && (
        <Dialog
          title="Apagar todos os dados"
          confirmLabel="Apagar tudo"
          danger
          onConfirm={() => {
            clearStored()
            window.location.reload()
          }}
          onClose={() => setErasing(false)}
        >
          <p className="muted">
            Todos os seus conjuntos, edições e preferências serão removidos deste navegador. Não dá para desfazer.
          </p>
        </Dialog>
      )}
    </div>
  )
}
