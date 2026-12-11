'use client'

import { useEffect, useState } from 'react'
import { ChevronDown, Heart, ListMusic, Mic2, Music2, Pause, Play, Radio, Repeat, Repeat1, Share2, Shuffle, SkipBack, SkipForward, Volume2, VolumeX } from 'lucide-react'
import { useShell } from './shell-context'
import { usePlayer } from './player-provider'
import { LyricsView } from './lyrics-view'
import { formatDuration, formatPlays, getLyrics } from '@/lib/tracks'

/** Vista em ecrã inteiro "A Tocar Agora" — estilo Spotify/Apple Music. */
export function NowPlaying() {
  const { nowPlayingOpen, setNowPlaying } = useShell()
  const {
    current, queue, playing, progress, duration, volume, muted, shuffle, repeat,
    isFavorite, toggle, next, prev, seek, setVolume, toggleMuted, toggleShuffle, cycleRepeat, toggleFavorite, playTrack,
  } = usePlayer()
  const [tab, setTab] = useState<'letra' | 'fila'>('letra')
  const [shareLabel, setShareLabel] = useState<'Partilhar' | 'Ligação copiada'>('Partilhar')

  // Fecha com a tecla Esc e bloqueia o scroll do corpo enquanto aberto.
  useEffect(() => {
    if (!nowPlayingOpen) return
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') setNowPlaying(false) }
    document.addEventListener('keydown', onKey)
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = previousOverflow
    }
  }, [nowPlayingOpen, setNowPlaying])

  // Restaura a legenda do botão de partilha após alguns segundos.
  useEffect(() => {
    if (shareLabel === 'Ligação copiada') {
      const timer = setTimeout(() => setShareLabel('Partilhar'), 2400)
      return () => clearTimeout(timer)
    }
  }, [shareLabel])

  if (!nowPlayingOpen || !current) return null

  const favorite = isFavorite(current.id)
  const totalDuration = duration || current.duration || 0
  const lyrics = getLyrics(current)

  const handleShare = async () => {
    const url = typeof window !== 'undefined' ? window.location.origin : ''
    const payload = { title: current.title, text: `${current.title} — ${current.artist ?? 'CenaMoz Music'}`, url }
    try {
      if (typeof navigator !== 'undefined' && navigator.share) await navigator.share(payload)
      else if (typeof navigator !== 'undefined' && navigator.clipboard) { await navigator.clipboard.writeText(`${payload.text} ${url}`); setShareLabel('Ligação copiada') }
    } catch { /* utilizador cancelou a partilha */ }
  }

  return (
    <div className="np-root" role="dialog" aria-modal="true" aria-label={`A tocar agora: ${current.title}`}>
      <div className="np-backdrop" onClick={() => setNowPlaying(false)} />
      {current.cover_url
        ? <div className="np-bg" style={{ backgroundImage: `url(${current.cover_url})` }} aria-hidden />
        : <div className="np-bg np-bg-logo" aria-hidden />}
      <div className="np-sheet">
        <header className="np-header">
          <button className="np-icon-button" onClick={() => setNowPlaying(false)} aria-label="Minimizar e voltar"><ChevronDown size={22} /></button>
          <span className="np-kicker">A TOCAR AGORA</span>
          <div className="np-header-actions">
            <button className="np-icon-button" onClick={handleShare} aria-label="Partilhar faixa" title={shareLabel}><Share2 size={18} /></button>
            <button className={favorite ? 'np-icon-button is-fav' : 'np-icon-button'} onClick={() => toggleFavorite(current.id)} aria-label={favorite ? 'Remover dos favoritos' : 'Adicionar aos favoritos'} aria-pressed={favorite}>
              <Heart size={19} fill={favorite ? 'currentColor' : 'none'} />
            </button>
          </div>
        </header>

        <div className="np-cover-wrap">
          <div className="np-cover">
            {current.cover_url
              ? <img src={current.cover_url} alt={`Capa de ${current.title}`} />
              : <img src="/logo-cm.png" alt="" className="np-cover-fallback" />}
          </div>
        </div>

        <div className="np-meta">
          <div className="np-titles">
            <strong title={current.title}>{current.title}</strong>
            <span>{current.artist ?? 'Artista desconhecido'}</span>
          </div>
          <div className="np-chips">
            {current.genre && <span className="np-chip"><Music2 size={11} /> {current.genre}</span>}
            <span className="np-chip"><Radio size={11} /> {formatPlays(current.plays)} reproduções</span>
            <span className="np-chip">{formatDuration(current.duration)}</span>
          </div>
        </div>

        <div className="np-progress">
          <input
            className="np-seek"
            type="range"
            min={0}
            max={Math.max(totalDuration, 1)}
            step={0.5}
            value={Math.min(progress, totalDuration || 0)}
            onChange={event => seek(Number(event.target.value))}
            aria-label="Progresso da faixa"
            style={{ ['--np-fill' as string]: `${totalDuration ? (progress / totalDuration) * 100 : 0}%` }}
          />
          <div className="np-times"><span>{formatDuration(progress)}</span><span>{formatDuration(totalDuration)}</span></div>
        </div>

        <div className="np-controls">
          <button className={shuffle ? 'np-mode is-active' : 'np-mode'} onClick={toggleShuffle} aria-label="Reprodução aleatória" aria-pressed={shuffle}><Shuffle size={18} /></button>
          <button onClick={prev} aria-label="Faixa anterior"><SkipBack size={26} /></button>
          <button className="np-play" onClick={toggle} aria-label={playing ? 'Pausar' : 'Reproduzir'}>
            {playing ? <Pause size={26} fill="currentColor" /> : <Play size={26} fill="currentColor" />}
          </button>
          <button onClick={next} aria-label="Próxima faixa"><SkipForward size={26} /></button>
          <button className={repeat !== 'off' ? 'np-mode is-active' : 'np-mode'} onClick={cycleRepeat} aria-label={repeat === 'one' ? 'Repetir faixa atual' : 'Repetir fila'} aria-pressed={repeat !== 'off'}>
            {repeat === 'one' ? <Repeat1 size={18} /> : <Repeat size={18} />}
          </button>
        </div>

        <div className="np-volume">
          <button onClick={toggleMuted} aria-label={muted ? 'Ativar som' : 'Silenciar'}>{muted ? <VolumeX size={18} /> : <Volume2 size={18} />}</button>
          <input
            className="np-volume-slider"
            type="range"
            min={0}
            max={1}
            step={0.01}
            value={muted ? 0 : volume}
            onChange={event => setVolume(Number(event.target.value))}
            aria-label="Volume"
            style={{ ['--np-fill' as string]: `${muted ? 0 : volume * 100}%` }}
          />
          <span className="np-volume-value">{muted ? 'Mudo' : `${Math.round(volume * 100)}%`}</span>
        </div>

        <div className="np-tabs" role="tablist" aria-label="Letra e fila de reprodução">
          <button role="tab" aria-selected={tab === 'letra'} className={tab === 'letra' ? 'is-active' : ''} onClick={() => setTab('letra')}><Mic2 size={14} /> Letra</button>
          <button role="tab" aria-selected={tab === 'fila'} className={tab === 'fila' ? 'is-active' : ''} onClick={() => setTab('fila')}><ListMusic size={14} /> Fila ({queue.length})</button>
        </div>

        <div className="np-panel" role="tabpanel">
          {tab === 'letra' ? (
            lyrics
              ? <LyricsView lyrics={lyrics} progress={progress} duration={totalDuration} playing={playing} seek={seek} />
              : <div className="np-panel-empty"><Mic2 size={20} /><strong>Letra não disponível para esta faixa</strong><p>As letras publicadas na tabela de faixas aparecem aqui automaticamente.</p></div>
          ) : (
            <div className="np-queue">
              {queue.length <= 1 && <p className="np-queue-hint">A tocar sem fila — escolha uma faixa no catálogo para ouvir em sequência.</p>}
              {queue.map((item, index) => {
                const isCurrent = item.id === current.id
                return (
                  <button key={item.id} className={isCurrent ? 'np-queue-row is-current' : 'np-queue-row'} onClick={() => !isCurrent && playTrack(item, queue)}>
                    <span className="np-queue-index">{index + 1}</span>
                    <span className="np-queue-art">{item.cover_url ? <img src={item.cover_url} alt="" loading="lazy" /> : <img src="/logo-cm.png" alt="" loading="lazy" />}</span>
                    <span className="np-queue-info"><strong>{item.title}</strong><small>{item.artist ?? 'Artista desconhecido'}</small></span>
                    <span className="np-queue-duration">{formatDuration(item.duration)}</span>
                  </button>
                )
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
