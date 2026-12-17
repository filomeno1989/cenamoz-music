'use client'

import Link from 'next/link'
import Image from 'next/image'
import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowLeft, Heart, ListMusic, Music2, Pause, Play, Radio, Repeat, Repeat1, Share2, Shuffle, SkipBack, SkipForward, Volume2, VolumeX } from 'lucide-react'
import { usePlayer, useProgress } from './player-provider'
import { LyricsView } from './lyrics-view'
import { canonicalGenre, formatDuration, formatPlays, getLyrics } from '@/lib/tracks'

/** Página "A Tocar Agora": faixa em destaque, controlos, letra em ecrã grande e fila. */
export function NowPlayingScreen() {
  const router = useRouter()
  const {
    current, queue, playing, buffering, duration, volume, muted, shuffle, repeat,
    isFavorite, toggle, next, prev, seek, setVolume, toggleMuted, toggleShuffle, cycleRepeat, toggleFavorite, playTrack,
  } = usePlayer()
  const progress = useProgress()
  const [shareLabel, setShareLabel] = useState<'Partilhar' | 'Ligação copiada'>('Partilhar')

  // Restaura a legenda do botão de partilha após alguns segundos.
  useEffect(() => {
    if (shareLabel === 'Ligação copiada') {
      const timer = setTimeout(() => setShareLabel('Partilhar'), 2400)
      return () => clearTimeout(timer)
    }
  }, [shareLabel])

  if (!current) {
    return (
      <div className="np-page">
        <div className="np-page-bg np-page-bg-logo" aria-hidden />
        <div className="np-page-inner np-empty">
          <span className="np-empty-logo"><img src="/logo-cm.png" alt="" /></span>
          <strong>Nenhuma música a tocar</strong>
          <p>Escolha uma faixa no catálogo e volte aqui para ver a letra em ecrã grande.</p>
          <Link href="/" className="primary-button">Explorar a cena</Link>
        </div>
      </div>
    )
  }

  const favorite = isFavorite(current.id)
  const totalDuration = duration || current.duration || 0
  const lyrics = getLyrics(current)
  const genre = canonicalGenre(current.genre)

  const handleShare = async () => {
    // Ligação direta da faixa: quem recebe abre já no A Tocar Agora.
    const url = typeof window !== 'undefined' ? `${window.location.origin}/?t=${current.id}` : ''
    const payload = { title: current.title, text: `${current.title} · ${current.artist ?? 'CenaMoz Music'}`, url }
    try {
      if (typeof navigator !== 'undefined' && navigator.share) await navigator.share(payload)
      else if (typeof navigator !== 'undefined' && navigator.clipboard) { await navigator.clipboard.writeText(`${payload.text} ${url}`); setShareLabel('Ligação copiada') }
    } catch { /* utilizador cancelou a partilha */ }
  }

  return (
    <div className="np-page">
      {current.cover_url
        ? <div className="np-page-bg"><span className="np-page-bg-img"><Image src={current.cover_url} alt="" fill sizes="100vw" style={{ objectFit: 'cover' }} /></span></div>
        : <div className="np-page-bg np-page-bg-logo" aria-hidden />}

      <div className="np-page-inner">
        <header className="np-header">
          <button className="np-icon-button" onClick={() => router.push('/')} aria-label="Voltar"><ArrowLeft size={22} /></button>
          <span className="np-kicker">A TOCAR AGORA</span>
          <div className="np-header-actions">
            <button className="np-icon-button" onClick={handleShare} aria-label="Partilhar faixa" title={shareLabel}><Share2 size={18} /></button>
            <button className={favorite ? 'np-icon-button is-fav' : 'np-icon-button'} onClick={() => toggleFavorite(current.id)} aria-label={favorite ? 'Remover dos favoritos' : 'Adicionar aos favoritos'} aria-pressed={favorite}>
              <Heart size={19} fill={favorite ? 'currentColor' : 'none'} />
            </button>
          </div>
        </header>

        <div className="np-hero">
          <div className="np-cover">
            {current.cover_url
              ? <Image src={current.cover_url} alt={`Capa de ${current.title}`} fill sizes="(max-width:700px) 54vw, 300px" />
              : <img src="/logo-cm.png" alt="" className="np-cover-fallback" />}
          </div>
          <div className="np-info">
            <strong className="np-title" title={current.title}>{current.title}</strong>
            <span className="np-artist">{current.artist ?? 'Artista desconhecido'}</span>
            <div className="np-chips">
              {genre && <span className="np-chip"><Music2 size={11} /> {genre}</span>}
              <span className="np-chip"><Radio size={11} /> {formatPlays(current.plays)} reproduções</span>
              <span className="np-chip">{formatDuration(current.duration)}</span>
            </div>
          </div>
        </div>

        <div className="np-player-block">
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
              {buffering && playing ? <span className="buffer-spin" aria-label="A carregar a faixa" /> : playing ? <Pause size={26} fill="currentColor" /> : <Play size={26} fill="currentColor" />}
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
        </div>

        <section className="np-section" aria-label="Letra da faixa">
          <div className="np-section-head"><span className="np-section-kicker">LETRA</span><span className="np-section-line" /></div>
          <LyricsView fallbackLyrics={lyrics} title={current.title} artist={current.artist} duration={totalDuration} progress={progress} playing={playing} seek={seek} />
        </section>

        <section className="np-section" aria-label="Fila de reprodução">
          <div className="np-section-head"><span className="np-section-kicker">A SEGUIR</span><span className="np-section-line" /></div>
          <div className="np-queue">
            {queue.length <= 1 && <p className="np-queue-hint">A tocar sem fila. Escolha uma faixa no catálogo para ouvir em sequência.</p>}
            {queue.map((item, index) => {
              const isCurrent = item.id === current.id
              return (
                <button key={item.id} className={isCurrent ? 'np-queue-row is-current' : 'np-queue-row'} onClick={() => !isCurrent && playTrack(item, queue)}>
                  <span className="np-queue-index">{index + 1}</span>
                  <span className="np-queue-art">{item.cover_url ? <Image src={item.cover_url} alt="" fill sizes="48px" /> : <img src="/logo-cm.png" alt="" loading="lazy" />}</span>
                  <span className="np-queue-info"><strong>{item.title}</strong><small>{item.artist ?? 'Artista desconhecido'}</small></span>
                  <span className="np-queue-duration">{formatDuration(item.duration)}</span>
                </button>
              )
            })}
          </div>
        </section>
      </div>
    </div>
  )
}
