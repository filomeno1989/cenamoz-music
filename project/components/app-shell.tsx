'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { createContext, useContext, useState } from 'react'
import { AudioLines, CircleHelp, Compass, Heart, House, LibraryBig, ListMusic, LockKeyhole, Moon, Music2, Pause, Play, Repeat, Repeat1, Search, Settings2, Shuffle, SkipBack, SkipForward, Sun, Volume2, VolumeX } from 'lucide-react'
import { PlayerProvider, usePlayer } from './player-provider'
import { formatDuration } from '@/lib/tracks'

type ShellContextValue = { search: string; setSearch: (value: string) => void }
const ShellContext = createContext<ShellContextValue>({ search: '', setSearch: () => {} })
export const useShell = () => useContext(ShellContext)

function PlayerFooter() {
  const { current, playing, progress, duration, volume, muted, shuffle, repeat, favorites, isFavorite, toggle, next, prev, seek, setVolume, toggleMuted, toggleShuffle, cycleRepeat, toggleFavorite } = usePlayer()
  const totalDuration = duration || current?.duration || 0
  const favorite = current ? isFavorite(current.id) : false

  const seekFromEvent = (event: React.MouseEvent<HTMLDivElement>) => {
    const rect = event.currentTarget.getBoundingClientRect()
    const ratio = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width))
    seek(ratio * totalDuration)
  }

  return (
    <footer className="player" aria-label="Reprodutor de música">
      <div className="player-track">
        <div className="player-art">{current?.cover_url ? <img src={current.cover_url} alt="" className="player-art-img" /> : <Music2 size={21} />}</div>
        <div>
          <strong>{current ? current.title : 'Nenhuma música selecionada'}</strong>
          <span>{current ? (current.artist ?? 'Artista desconhecido') : 'Escolha uma faixa para começar'}</span>
        </div>
        <button className={favorite ? 'player-heart is-fav' : 'player-heart'} disabled={!current} onClick={() => current && toggleFavorite(current.id)} aria-label={favorite ? 'Remover dos favoritos' : 'Adicionar aos favoritos'} aria-pressed={favorite}>
          <Heart size={18} fill={favorite ? 'currentColor' : 'none'} />
        </button>
      </div>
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
        <button disabled aria-label="Fila de reprodução" title="Fila de reprodução — em breve"><ListMusic size={18} /></button>
        <button onClick={toggleMuted} aria-label={muted ? 'Ativar som' : 'Silenciar'}>{muted ? <VolumeX size={18} /> : <Volume2 size={18} />}</button>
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
        <CircleHelp size={16} className="player-help" />
      </div>
    </footer>
  )
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const [search, setSearch] = useState('')
  const [light, setLight] = useState(false)
  const pathname = usePathname()
  return (
    <ShellContext.Provider value={{ search, setSearch }}>
      <PlayerProvider>
        <div className={light ? 'app-shell light' : 'app-shell'}>
          <aside className="sidebar">
            <Link href="/" className="brand" aria-label="CenaMoz Music, página inicial"><span className="brand-mark"><AudioLines size={22} strokeWidth={2.5} /></span><span>CenaMoz <strong>Music</strong><small>O SOM É NOSSO</small></span></Link>
            <div className="nav-label">MENU PRINCIPAL</div>
            <nav aria-label="Navegação principal" className="nav-list">
              <Link href="/" className={pathname === '/' ? 'nav-link active' : 'nav-link'}><House size={18} /> Início</Link>
              <Link href="/#descobrir" className="nav-link"><Compass size={18} /> Descobrir</Link>
              <Link href="/#biblioteca" className="nav-link"><LibraryBig size={18} /> Minha biblioteca</Link>
            </nav>
            <div className="sidebar-divider" />
            <div className="nav-label">SUA COLEÇÃO</div>
            <nav aria-label="Sua coleção" className="nav-list">
              <Link href="/#favoritas" className="nav-link"><Heart size={18} /> Músicas favoritas</Link>
              <Link href="/#playlists" className="nav-link"><ListMusic size={18} /> Minhas playlists</Link>
            </nav>
            <div className="side-bottom"><div className="side-note"><div className="side-note-icon"><Music2 size={18} /></div><strong>Feito para a nossa cena.</strong><p>Um espaço para as histórias que merecem ser ouvidas.</p></div><Link href="/admin" className={pathname === '/admin' ? 'nav-link active' : 'nav-link'}><Settings2 size={18} /> Administração <LockKeyhole size={14} className="nav-lock" /></Link></div>
          </aside>
          <div className="main-column">
            <header className="topbar"><div className="mobile-brand"><span className="brand-mark"><AudioLines size={20} /></span><strong>CenaMoz <span>Music</span></strong></div><label className="search-box"><Search size={18} /><span className="sr-only">Buscar por música ou criador</span><input value={search} onChange={event => setSearch(event.target.value)} placeholder="Buscar música, criador..." /></label><div className="top-actions"><span className="top-caption">O seu som, do seu jeito.</span><button className="icon-button" onClick={() => setLight(!light)} aria-label={light ? 'Ativar modo escuro' : 'Ativar modo claro'} title={light ? 'Ativar modo escuro' : 'Ativar modo claro'}>{light ? <Moon size={18} /> : <Sun size={18} />}</button><Link href="/admin" className="profile-button" aria-label="Ir para administração"><span>CM</span></Link></div></header>
            <main className="content">{children}</main>
          </div>
          <div className="mobile-nav"><Link href="/"><House size={19} /><span>Início</span></Link><Link href="/#descobrir"><Compass size={19} /><span>Descobrir</span></Link><Link href="/#biblioteca"><LibraryBig size={19} /><span>Biblioteca</span></Link><Link href="/admin"><Settings2 size={19} /><span>Admin</span></Link></div>
          <PlayerFooter />
        </div>
      </PlayerProvider>
    </ShellContext.Provider>
  )
}
