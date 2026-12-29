'use client'

import Link from 'next/link'
import Image from 'next/image'
import { usePathname, useRouter } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { Heart, House, LibraryBig, ListMusic, Moon, Pause, Play, Repeat, Repeat1, Search, Shuffle, SkipBack, SkipForward, Sun, Volume2, VolumeX, X } from 'lucide-react'
import { ShellContext, useShell, type ScreenTab } from './shell-context'
import { PlayerProvider, usePlayer, useProgress } from './player-provider'
import { CatalogProvider, useCatalog } from './catalog'
import { PlaylistsProvider } from './playlists'
import { NowPlayingScreen } from './now-playing'
import { UpdatePopup } from './update-popup'
import { HomeScreen, SearchScreen, LibraryScreen } from './screens'
import { formatDuration } from '@/lib/tracks'

function PlayerFooter() {
  const router = useRouter()
  const { current, playing, buffering, playbackError, duration, volume, muted, shuffle, repeat, isFavorite, toggle, next, prev, seek, setVolume, toggleMuted, toggleShuffle, cycleRepeat, toggleFavorite, retry, clearError } = usePlayer()
  const progress = useProgress()
  const totalDuration = duration || current?.duration || 0
  const favorite = current ? isFavorite(current.id) : false

  return (
    <footer className="player" aria-label="Reprodutor de música">
      <div className="player-progressline" aria-hidden><span style={{ width: `${totalDuration ? Math.min((progress / totalDuration) * 100, 100) : 0}%` }} /></div>
      {playbackError && (
        <div className="player-error" role="alert">
          <span>Não foi possível carregar «{playbackError}».</span>
          <button onClick={retry}>Tentar novamente</button>
          <button className="player-error-close" onClick={clearError} aria-label="Fechar aviso"><X size={14} /></button>
        </div>
      )}
      <button className="player-track" onClick={() => current && router.push('/now-playing')} aria-label={current ? `Abrir A Tocar Agora: ${current.title}` : 'Nenhuma música a tocar'}>
        <span className="player-art">{current?.cover_url ? <Image src={current.cover_url} alt="" fill sizes="52px" className="player-art-img" /> : <img src="/logo-cm.png" alt="" className="player-art-img player-art-logo" />}</span>
        <span className="player-track-info">
          <strong>{current ? current.title : 'Nenhuma música selecionada'}</strong>
          <span>{current ? (current.artist ?? 'Artista desconhecido') : 'Toque para ver o que está a soar'}</span>
        </span>
        <span className={favorite ? 'player-heart is-fav' : 'player-heart'} role="button" tabIndex={0} aria-label={favorite ? 'Remover dos favoritos' : 'Adicionar aos favoritos'} aria-pressed={favorite} onClick={event => { event.stopPropagation(); if (current) toggleFavorite(current.id) }} onKeyDown={event => { if (event.key === 'Enter' && current) { event.stopPropagation(); toggleFavorite(current.id) } }}>
          <Heart size={18} fill={favorite ? 'currentColor' : 'none'} />
        </span>
      </button>
      <div className="player-center">
        <div className="player-controls">
          <button className={shuffle ? 'player-mode is-active' : 'player-mode'} onClick={toggleShuffle} aria-label="Reprodução aleatória" aria-pressed={shuffle}><Shuffle size={17} /></button>
          <button disabled={!current} onClick={prev} aria-label="Faixa anterior"><SkipBack size={18} /></button>
          <button className="play-main" disabled={!current} onClick={toggle} aria-label={playing ? 'Pausar' : 'Reproduzir'}>
            {buffering && playing ? <span className="buffer-spin" aria-label="A carregar a faixa" /> : playing ? <Pause size={17} fill="currentColor" /> : <Play size={17} fill="currentColor" />}
          </button>
          <button disabled={!current} onClick={next} aria-label="Próxima faixa"><SkipForward size={18} /></button>
          <button className={repeat !== 'off' ? 'player-mode is-active' : 'player-mode'} onClick={cycleRepeat} aria-label={repeat === 'one' ? 'Repetir faixa atual' : 'Repetir fila'} aria-pressed={repeat !== 'off'}>
            {repeat === 'one' ? <Repeat1 size={17} /> : <Repeat size={17} />}
          </button>
        </div>
        <div className="progress">
          <span>{formatDuration(progress)}</span>
          <input
            className={current ? 'progress-hit' : 'progress-hit is-disabled'}
            type="range"
            min={0}
            max={Math.max(totalDuration, 1)}
            step={0.5}
            value={Math.min(progress, totalDuration || 0)}
            disabled={!current}
            onChange={event => seek(Number(event.target.value))}
            aria-label="Progresso da faixa"
            style={{ ['--p-fill' as string]: `${totalDuration ? (progress / totalDuration) * 100 : 0}%` }}
          />
          <span>{formatDuration(totalDuration)}</span>
        </div>
      </div>
      <div className="player-extra">
        <button onClick={toggleMuted} className="player-mute" aria-label={muted ? 'Ativar som' : 'Silenciar'}>{muted ? <VolumeX size={18} /> : <Volume2 size={18} />}</button>
        <input
          className="volume-slider"
          type="range"
          min={0}
          max={1}
          step={0.01}
          value={muted ? 0 : volume}
          onChange={event => setVolume(Number(event.target.value))}
          aria-label="Volume"
        />
        <button onClick={toggleMuted} className="player-mute is-mobile-only" aria-label={muted ? 'Ativar som' : 'Silenciar'}>{muted ? <VolumeX size={19} /> : <Volume2 size={19} />}</button>
      </div>
    </footer>
  )
}

const TABS: Array<{ id: ScreenTab; label: string; icon: React.ReactNode }> = [
  { id: 'inicio', label: 'Início', icon: <House size={19} /> },
  { id: 'buscar', label: 'Buscar', icon: <Search size={19} /> },
  { id: 'biblioteca', label: 'Biblioteca', icon: <LibraryBig size={19} /> },
]

/** Deep link ?t=<id> (ligação partilhada): abre e toca logo a faixa partilhada. */
function DeepLinkOpener() {
  const { tracks, status } = useCatalog()
  const { playTrack } = usePlayer()
  const router = useRouter()
  const doneRef = useRef(false)

  useEffect(() => {
    if (doneRef.current || status !== 'ready' || tracks.length === 0) return
    doneRef.current = true
    const id = new URLSearchParams(window.location.search).get('t')
    if (!id) return
    const track = tracks.find(item => item.id === id)
    if (!track) return
    playTrack(track, tracks)
    // Limpa ?t= ANTES de navegar e preservando o estado interno do roteador:
    // replaceState(null) depois do push dessincroniza o Next e cancela a navegação.
    const params = new URLSearchParams(window.location.search)
    params.delete('t')
    const query = params.toString()
    window.history.replaceState(window.history.state, '', window.location.pathname + (query ? `?${query}` : '') + window.location.hash)
    router.push('/now-playing')
  }, [status, tracks, playTrack, router])

  return null
}

/** Cada ecrã tem o seu conteúdo: Início (carrosséis), Buscar, Biblioteca (favoritas + playlists). */
export function AppShell({ children }: { children: React.ReactNode }) {
  const [tab, setTabState] = useState<ScreenTab>('inicio')
  const [light, setLightState] = useState(false)
  const pathname = usePathname()
  const router = useRouter()

  // Tema guardado no navegador: mantém a escolha entre aberturas. O escuro é o
  // tema de assinatura do CenaMoz (como apps de música); só vai para o claro
  // quem escolher claro explicitamente — o sistema não decide por você.
  useEffect(() => {
    try {
      if (localStorage.getItem('cenamoz:theme') === 'light') setLightState(true)
    } catch { /* segue em modo escuro */ }
  }, [])

  const setLight = (value: boolean) => {
    setLightState(value)
    try { localStorage.setItem('cenamoz:theme', value ? 'light' : 'dark') } catch { /* armazenamento indisponível */ }
  }

  const setTab = (next: ScreenTab) => {
    if (pathname !== '/') router.push('/')
    setTabState(next)
  }

  // Atalhos da sidebar: abrem a Biblioteca já na secção pedida.
  const gotoCollection = (section: 'favoritas' | 'playlists') => {
    setTab('biblioteca')
    window.setTimeout(() => document.getElementById(section)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 120)
  }

  // Cada tab abre no topo, como num app nativo.
  useEffect(() => { window.scrollTo({ top: 0 }) }, [tab])

  const isNowPlaying = pathname === '/now-playing'

  return (
    <ShellContext.Provider value={{ activeTab: tab, setTab }}>
      <PlayerProvider>
        <CatalogProvider>
          <PlaylistsProvider>
            <div className={light ? 'app-shell light' : 'app-shell'}>
              <aside className="sidebar">
                <Link href="/" className="brand" aria-label="CenaMoz Music, página inicial"><span className="brand-mark"><img src="/logo-cm.png" alt="Logotipo CM do CenaMoz Music" className="brand-logo" /></span><span>CenaMoz <strong>Music</strong><small>O SOM É NOSSO</small></span></Link>
                <div className="nav-label">MENU PRINCIPAL</div>
                <nav aria-label="Navegação principal" className="nav-list">
                  {TABS.map(item => (
                    <button key={item.id} className={tab === item.id ? 'nav-link active' : 'nav-link'} onClick={() => setTab(item.id)} aria-current={tab === item.id ? 'page' : undefined}>
                      {item.icon} {item.label}
                    </button>
                  ))}
                </nav>
                <div className="sidebar-divider" />
                <div className="nav-label">SUA COLEÇÃO</div>
                <nav aria-label="Sua coleção" className="nav-list">
                  <button className={tab === 'biblioteca' ? 'nav-link active' : 'nav-link'} onClick={() => gotoCollection('favoritas')}><Heart size={18} /> Músicas favoritas</button>
                  <button className={tab === 'biblioteca' ? 'nav-link active' : 'nav-link'} onClick={() => gotoCollection('playlists')}><ListMusic size={18} /> Minhas playlists</button>
                </nav>
                <div className="side-bottom">
                  <div className="side-tools">
                    <button className="icon-button" onClick={() => setLight(!light)} aria-label={light ? 'Ativar modo escuro' : 'Ativar modo claro'} title={light ? 'Ativar modo escuro' : 'Ativar modo claro'}>{light ? <Moon size={17} /> : <Sun size={17} />}</button>
                  </div>
                  <div className="side-note"><div className="side-note-icon"><ListMusic size={18} /></div><strong>Feito para a nossa cena.</strong><p>Um espaço para as histórias que merecem ser ouvidas.</p></div>
                </div>
              </aside>
              <div className="main-column">
                <header className="topbar">
                  <div className="mobile-brand"><span className="brand-mark"><img src="/logo-cm.png" alt="Logotipo CM do CenaMoz Music" className="brand-logo" /></span><strong>CenaMoz <span>Music</span></strong></div>
                  <div className="top-actions"><button className="icon-button" onClick={() => setLight(!light)} aria-label={light ? 'Ativar modo escuro' : 'Ativar modo claro'}>{light ? <Moon size={18} /> : <Sun size={18} />}</button></div>
                </header>
                <main className="content">
                  {isNowPlaying
                    ? <NowPlayingScreen />
                    : (
                        <>
                          {tab === 'inicio' && <HomeScreen />}
                          {tab === 'buscar' && <SearchScreen />}
                          {tab === 'biblioteca' && <LibraryScreen />}
                        </>
                      )}
                </main>
              </div>
              <nav className="mobile-nav" aria-label="Navegação do aplicativo">
                {TABS.map(item => (
                  <button key={item.id} className={tab === item.id ? 'is-active' : ''} onClick={() => setTab(item.id)} aria-current={tab === item.id ? 'page' : undefined}>
                    {item.icon}<span>{item.label}</span>
                  </button>
                ))}
              </nav>
              <PlayerFooter />
              <UpdatePopup />
              <DeepLinkOpener />
            </div>
          </PlaylistsProvider>
        </CatalogProvider>
      </PlayerProvider>
    </ShellContext.Provider>
  )
}
