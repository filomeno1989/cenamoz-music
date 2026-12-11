'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { ChevronsDown, Music4 } from 'lucide-react'
import { isSectionLabel, parseLrc, sectionLabelText } from '@/lib/lrc'

type LyricsViewProps = {
  lyrics: string
  progress: number
  duration: number
  playing: boolean
  seek: (seconds: number) => void
}

/** Intervalo (ms) em que um scroll manual do utilizador suspende a rolagem automática. */
const USER_SCROLL_GRACE_MS = 3500

/**
 * Letra do "A Tocar Agora" com dois modos automáticos:
 *  - LRC ([mm:ss.xx]): sincroniza com o áudio, destaca a linha atual, faz
 *    auto-scroll suave até ela e permite clicar numa linha para saltar;
 *  - Texto simples: etiquetas de secção estilizadas (INTRO, VERSO, CORO...),
 *    rolagem automática proporcional ao progresso e toque na letra para pausar.
 */
export function LyricsView({ lyrics, progress, duration, playing, seek }: LyricsViewProps) {
  const [autoScroll, setAutoScroll] = useState(true)
  const containerRef = useRef<HTMLDivElement | null>(null)
  const lineRefs = useRef<Array<HTMLButtonElement | null>>([])
  const userScrollAtRef = useRef(0)
  const progressRef = useRef(progress)
  const durationRef = useRef(duration)
  const playingRef = useRef(playing)
  progressRef.current = progress
  durationRef.current = duration
  playingRef.current = playing

  const lrc = useMemo(() => parseLrc(lyrics), [lyrics])
  const plainLines = useMemo(() => (lrc ? [] : lyrics.split(/\r?\n/)), [lrc, lyrics])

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

  // Nova letra (faixa trocada): limpa as refs das linhas e volta ao topo.
  useEffect(() => {
    lineRefs.current = []
    containerRef.current?.scrollTo({ top: 0 })
  }, [lyrics])

  const markUserScroll = () => { userScrollAtRef.current = Date.now() }

  return (
    <div className="np-lyrics-wrap">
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
