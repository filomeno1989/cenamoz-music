'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { ChevronsDown, Music4, Sparkles } from 'lucide-react'
import { isSectionLabel, parseLrc, sectionLabelText } from '@/lib/lrc'

type LyricsViewProps = {
  fallbackLyrics: string
  title: string
  artist: string | null
  duration: number
  progress: number
  playing: boolean
  seek: (seconds: number) => void
}

type RemoteLyrics = { synced: string | null; plain: string | null }

/** Intervalo (ms) em que um scroll manual do utilizador suspende a rolagem automática. */
const USER_SCROLL_GRACE_MS = 3500

/**
 * Letra do "A Tocar Agora" — escolhe o modo automaticamente:
 *  - LRC ([mm:ss.xx]): sincroniza com o áudio, destaca a linha atual, faz
 *    auto-scroll suave até ela e permite clicar numa linha para saltar;
 *  - Texto simples: etiquetas de secção estilizadas (INTRO, VERSO, CORO...),
 *    rolagem automática proporcional ao progresso e toque na letra para pausar.
 * Se a faixa não tem letra guardada, procura grátis no LRCLIB (/api/lyrics).
 */
export function LyricsView({ fallbackLyrics, title, artist, duration, progress, playing, seek }: LyricsViewProps) {
  const [autoScroll, setAutoScroll] = useState(true)
  const [remote, setRemote] = useState<RemoteLyrics | null>(null)
  const [remoteState, setRemoteState] = useState<'idle' | 'loading' | 'done'>('idle')
  const containerRef = useRef<HTMLDivElement | null>(null)
  const lineRefs = useRef<Array<HTMLButtonElement | null>>([])
  const userScrollAtRef = useRef(0)
  const progressRef = useRef(progress)
  const durationRef = useRef(duration)
  const playingRef = useRef(playing)
  progressRef.current = progress
  durationRef.current = duration
  playingRef.current = playing

  const hasLocal = fallbackLyrics.trim().length > 0
  const trackKey = `${title}|${artist ?? ''}`

  // Busca automática no LRCLIB quando a faixa não tem letra guardada.
  useEffect(() => {
    setRemote(null)
    if (hasLocal || !title.trim()) { setRemoteState('idle'); return }
    let active = true
    setRemoteState('loading')
    const params = new URLSearchParams({ title: title.trim() })
    const artistName = (artist ?? '').trim()
    if (artistName && artistName !== 'Artista desconhecido') params.set('artist', artistName)
    fetch(`/api/lyrics?${params.toString()}`)
      .then(response => (response.ok ? response.json() : Promise.reject(new Error(String(response.status)))))
      .then((data: Partial<RemoteLyrics>) => {
        if (!active) return
        setRemote({
          synced: typeof data.synced === 'string' && data.synced.trim() ? data.synced : null,
          plain: typeof data.plain === 'string' && data.plain.trim() ? data.plain : null,
        })
        setRemoteState('done')
      })
      .catch(() => { if (active) setRemoteState('done') })
    return () => { active = false }
  }, [hasLocal, trackKey, title, artist])

  const local = useMemo(() => parseLrc(fallbackLyrics), [fallbackLyrics])
  const remoteLrc = useMemo(() => parseLrc(remote?.synced ?? ''), [remote])
  const lrc = local ?? remoteLrc
  const plainText = lrc ? '' : (hasLocal ? fallbackLyrics : (remote?.plain ?? ''))
  const plainLines = useMemo(() => (lrc ? [] : plainText.split(/\r?\n/)), [lrc, plainText])
  const fromRemote = !local && remoteState === 'done' && Boolean(lrc || plainText.trim())

  // Índice da linha LRC ativa: a última com tempo <= progresso do áudio.
  const activeIndex = useMemo(() => {
    if (!lrc) return -1
    let index = -1
    for (let i = 0; i < lrc.length; i += 1) {
      if (lrc[i].time <= progress + 0.02) index = i
      else break
    }
    return index
  }, [lrc, progress])

  // Modo LRC: centra a linha ativa (respeitando um scroll manual recente).
  useEffect(() => {
    if (!lrc || activeIndex < 0 || !autoScroll) return
    if (Date.now() - userScrollAtRef.current < USER_SCROLL_GRACE_MS) return
    const container = containerRef.current
    const line = lineRefs.current[activeIndex]
    if (!container || !line) return
    const containerBox = container.getBoundingClientRect()
    const lineBox = line.getBoundingClientRect()
    if (!lineBox.height) return
    const delta = lineBox.top + lineBox.height / 2 - (containerBox.top + containerBox.height / 2)
    container.scrollTo({ top: container.scrollTop + delta, behavior: 'smooth' })
  }, [activeIndex, autoScroll, lrc])

  // Modo texto simples: rolagem automática proporcional ao progresso (interpolação suave).
  useEffect(() => {
    if (lrc || !autoScroll) return
    let frame = 0
    const step = () => {
      frame = requestAnimationFrame(step)
      const container = containerRef.current
      if (!container) return
      const max = container.scrollHeight - container.clientHeight
      const total = durationRef.current
      if (max <= 4 || total <= 0) return
      if (Date.now() - userScrollAtRef.current < USER_SCROLL_GRACE_MS) return
      const target = Math.min(max, Math.max(0, (progressRef.current / total) * max))
      const diff = target - container.scrollTop
      if (Math.abs(diff) <= 0.5) return
      container.scrollTop += diff * (playingRef.current ? 0.05 : 0.25)
    }
    frame = requestAnimationFrame(step)
    return () => cancelAnimationFrame(frame)
  }, [lrc, autoScroll])

  // Nova faixa: limpa as refs das linhas e volta ao topo.
  useEffect(() => {
    lineRefs.current = []
    containerRef.current?.scrollTo({ top: 0 })
  }, [trackKey])

  const markUserScroll = () => { userScrollAtRef.current = Date.now() }

  if (!lrc && plainText.trim().length === 0) {
    if (remoteState === 'loading') {
      return (
        <div className="np-panel-empty">
          <span className="loading-logo"><img src="/logo-cm.png" alt="" /></span>
          <strong>A procurar a letra no LRCLIB...</strong>
          <p>Base aberta e gratuita de letras sincronizadas — sem conta e sem custo.</p>
        </div>
      )
    }
    return (
      <div className="np-panel-empty">
        <Music4 size={20} />
        <strong>Letra não disponível para esta faixa</strong>
        <p>Nem guardada nem no LRCLIB. Adicione ou sincronize a letra no painel do criador (/admin) — depois volte aqui.</p>
      </div>
    )
  }

  return (
    <div className="np-lyrics-wrap">
      {fromRemote && (
        <span className="np-lyrics-source"><Sparkles size={11} /> {lrc ? 'Sincronizada · LRCLIB' : 'Letra · LRCLIB'}</span>
      )}
      <button
        type="button"
        className={autoScroll ? 'np-autoscroll is-on' : 'np-autoscroll'}
        onClick={event => { event.stopPropagation(); setAutoScroll(value => !value) }}
        title="Ativa ou desativa a rolagem automática da letra"
      >
        <ChevronsDown size={12} />
        {autoScroll ? 'Auto-rolagem' : 'Auto pausado'}
      </button>
      <div
        ref={containerRef}
        className="np-lyrics-scroll"
        onClick={() => setAutoScroll(value => !value)}
        onWheel={markUserScroll}
        onTouchMove={markUserScroll}
      >
        {lrc ? (
          lrc.map((line, index) => (
            <button
              key={`${line.time}-${index}`}
              type="button"
              ref={element => { lineRefs.current[index] = element }}
              className={index === activeIndex ? 'np-lrc-line is-active' : 'np-lrc-line'}
              onClick={event => {
                event.stopPropagation()
                seek(Math.max(0, line.time))
                setAutoScroll(true)
                userScrollAtRef.current = 0
              }}
              aria-label={`Saltar para ${formatStamp(line.time)}`}
            >
              {line.text || <Music4 size={16} aria-hidden />}
            </button>
          ))
        ) : (
          plainLines.map((line, index) => {
            const trimmed = line.trim()
            if (!trimmed) return <div key={index} className="np-lyrics-gap" aria-hidden />
            if (isSectionLabel(trimmed)) return <div key={index} className="np-lyrics-section">{sectionLabelText(trimmed)}</div>
            return <p key={index} className="np-lyrics-line">{line}</p>
          })
        )}
      </div>
    </div>
  )
}

function formatStamp(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds))
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`
}
