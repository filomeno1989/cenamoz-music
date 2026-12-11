'use client'

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import { Heart, House, LibraryBig, ListMusic, Moon, Music2, Pause, Play, Repeat, Repeat1, Search, Shuffle, SkipBack, SkipForward, Sun, Volume2, VolumeX } from 'lucide-react'
import { ShellContext, useShell, type ScreenTab } from './shell-context'
import { PlayerProvider, usePlayer } from './player-provider'
import { CatalogProvider } from './catalog'
import { PlaylistsProvider } from './playlists'
import { NowPlaying } from './now-playing'
import { HomeScreen, SearchScreen, LibraryScreen } from './screens'
import { formatDuration } from '@/lib/tracks'

function PlayerFooter() {
  const { setNowPlaying } = useShell()
  const { current, playing, progress, duration, volume, muted, shuffle, repeat, isFavorite, toggle, next, prev, seek, setVolume, toggleMuted, toggleShuffle, cycleRepeat, toggleFavorite } = usePlayer()
  const totalDuration = duration || current?.duration || 0
  const favorite = current ? isFavorite(current.id) : false

  const seekFromEvent = (event: React.MouseEvent<HTMLDivElement>) => {
    const rect = event.currentTarget.getBoundingClientRect()
    const ratio = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width))
    seek(ratio * totalDuration)
  }

  return (
    <footer className="player" aria-label="Reprodutor de música">
      <button className="player-track" onClick={() => current && setNowPlaying(true)} aria-label={current ? `Abrir “A Tocar Agora”: ${current.title}` : 'Nenhuma música a tocar'}>
        <span className="player-art">{current?.cover_url ? <img src={current.cover_url} alt="" className="player-art-img" /> : <img src="/logo-cm.png" alt="" className="player-art-img player-art-logo" />}</span>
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
          <button className={shuffle ? 'is-active' : ''} onClick={toggleShuffle} aria-label="Reprodução aleatória" aria-pressed={shuffle}><Shuffle size={17} /></button>
          <button disabled={!current} onClick={prev} aria-label="Faixa anterior"><SkipBack size={18} /></button>
          <button className="play-main" disabled={!current} onClick={toggle} aria-label={playing ? 'Pausar' : 'Reproduzir'}>
            {playing ? <Pause size={17} fill="currentColor" /> : <Play size={17} fill="currentColor" />}
          </button>
          <button disabled={!current} onClick={next} aria-label="Próxima faixa"><SkipForward size={18} /></button>
          <button className={repeat !== 'off' ? 'is-active' : ''} onClick={cycleRepeat} aria-label={repeat === 'one' ? 'Repetir faixa atual' : 'Repetir fila'} aria-pressed={repeat !== 'off'}>
            {repeat === 'one' ? <Repeat1 size={17} /> : <Repeat size={17} />}
          </button>
        </div>
        <div className="progress">
          <span>{formatDuration(progress)}</span>
          <div className={current ? 'progress-hit' : 'progress-hit is-disabled'} onClick={current ? seekFromEvent : undefined} role="slider" aria-label="Progresso da faixa" aria-valuemin={0} aria-valuemax={Math.round(totalDuration)} aria-valuenow={Math.round(progress)}>
            <div className="progress-fill" style={{ width: totalDuration ? `${(progress / totalDuration) * 100}%` : '0%' }} />
          </div>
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

/** Cada ecrã tem o seu conteúdo: Início (carrosséis), Buscar, Biblioteca (favoritas + playlists). */
export function AppShell({ children }: { children: React.ReactNode }) {
  const [tab, setTabState] = useState<ScreenTab>('inicio')
  const [light, setLight] = useState(false)
  const [nowPlayingOpen, setNowPlaying] = useState(false)
  const pathname = usePathname()
  const router = useRouter()
  const isAdmin = pathname === '/admin'

  const setTab = (next: ScreenTab) => {
    if (pathname !== '/') router.push('/')
    setTabState(next)
  }

  // Cada tab abre no topo, como num app nativo.
  useEffect(() => { window.scrollTo({ top: 0 }) }, [tab])

  return (
    <ShellContext.Provider value={{ activeTab: tab, setTab, nowPlayingOpen, setNowPlaying }}>
      <PlayerProvider>
        <CatalogProvider>
          <PlaylistsProvider>
            <div className={light ? 'app-shell light' : 'app-shell'}>
              <aside className="sidebar">
                <Link href="/" className="brand" aria-label="CenaMoz Music, página inicial"><span className="brand-mark"><img src="/logo-cm.png" alt="Logotipo CM do CenaMoz Music" className="brand-logo" /></span><span>CenaMoz <strong>Music</strong><small>O SOM É NOSSO</small></span></Link>
                <div className="nav-label">MENU PRINCIPAL</div>
                <nav aria-label="Navegação principal" className="nav-list">
                  {TABS.map(item => (
                    <button key={item.id} className={tab === item.id ? 'nav-link active' : 'nav-link'} onClick={() => setTab(item.id)} aria-current={tab === item.id && !isAdmin ? 'page' : undefined}>
                      {item.icon} {item.label}
                    </button>
                  ))}
                </nav>
                <div className="sidebar-divider" />
                <div className="nav-label">SUA COLEÇÃO</div>
                <nav aria-label="Sua coleção" className="nav-list">
                  <button className={tab === 'biblioteca' ? 'nav-link active' : 'nav-link'} onClick={() => setTab('biblioteca')}><Heart size={18} /> Músicas favoritas</button>
                  <button className={tab === 'biblioteca' ? 'nav-link active' : 'nav-link'} onClick={() => setTab('biblioteca')}><ListMusic size={18} /> Minhas playlists</button>
                </nav>
                <div className="side-bottom">
                  <div className="side-tools">
                    <Link href="/admin" className="nav-link"><Music2 size={18} /> Painel do criador</Link>
                    <button className="icon-button" onClick={() => setLight(!light)} aria-label={light ? 'Ativar modo escuro' : 'Ativar modo claro'} title={light ? 'Ativar modo escuro' : 'Ativar modo claro'}>{light ? <Moon size={17} /> : <Sun size={17} />}</button>
                  </div>
                  <div className="side-note"><div className="side-note-icon"><Music2 size={18} /></div><strong>Feito para a nossa cena.</strong><p>Um espaço para as histórias que merecem ser ouvidas.</p></div>
                </div>
              </aside>
              <div className="main-column">
                <header className="topbar">
                  <div className="mobile-brand"><span className="brand-mark"><img src="/logo-cm.png" alt="Logotipo CM do CenaMoz Music" className="brand-logo" /></span><strong>CenaMoz <span>Music</span></strong></div>
                  <div className="top-actions"><button className="icon-button" onClick={() => setLight(!light)} aria-label={light ? 'Ativar modo escuro' : 'Ativar modo claro'}>{light ? <Moon size={18} /> : <Sun size={18} />}</button></div>
                </header>
                <main className="content">
                  {isAdmin
                    ? children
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
                  <button key={item.id} className={tab === item.id && !isAdmin ? 'is-active' : ''} onClick={() => setTab(item.id)} aria-current={tab === item.id && !isAdmin ? 'page' : undefined}>
                    {item.icon}<span>{item.label}</span>
                  </button>
                ))}
                {isAdmin && <Link href="/" className="is-active" aria-label="Voltar ao app"><LibraryBig size={19} /><span>App</span></Link>}
              </nav>
              <PlayerFooter />
              <NowPlaying />
            </div>
          </PlaylistsProvider>
        </CatalogProvider>
      </PlayerProvider>
    </ShellContext.Provider>
  )
}
