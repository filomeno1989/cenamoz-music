'use client'

import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { supabase, supabaseConfigured } from '@/lib/supabase'
import type { Track } from '@/lib/tracks'

type RepeatMode = 'off' | 'all' | 'one'

type PlayerContextValue = {
  current: Track | null
  queue: Track[]
  playing: boolean
  buffering: boolean
  duration: number
  volume: number
  muted: boolean
  shuffle: boolean
  repeat: RepeatMode
  favorites: string[]
  playbackError: string
  isFavorite: (id: string) => boolean
  playTrack: (track: Track, queue?: Track[]) => void
  toggle: () => void
  next: () => void
  prev: () => void
  seek: (seconds: number) => void
  setVolume: (value: number) => void
  toggleMuted: () => void
  toggleShuffle: () => void
  cycleRepeat: () => void
  toggleFavorite: (id: string) => void
  retry: () => void
  clearError: () => void
}

const PlayerContext = createContext<PlayerContextValue | null>(null)

export function usePlayer(): PlayerContextValue {
  const context = useContext(PlayerContext)
  if (!context) throw new Error('usePlayer tem de ser usado dentro de <PlayerProvider>')
  return context
}

/**
 * Progresso vive num contexto próprio e leve: só a barra de progresso, a letra
 * sincronizada e o A Tocar Agora o subscrevem (atualiza ~4x/s). O resto da app
 * (carrosséis, listas) deixa de re-renderizar a cada segundo de áudio.
 */
const ProgressContext = createContext(0)

export function useProgress(): number {
  return useContext(ProgressContext)
}

function ProgressSource({ audioRef, children }: { audioRef: React.RefObject<HTMLAudioElement | null>; children: React.ReactNode }) {
  const [progress, setProgress] = useState(0)
  useEffect(() => {
    const audio = audioRef.current
    if (!audio) return
    const onTime = (event: Event) => setProgress((event.target as HTMLAudioElement).currentTime)
    audio.addEventListener('timeupdate', onTime)
    return () => audio.removeEventListener('timeupdate', onTime)
  }, [audioRef])
  return <ProgressContext.Provider value={progress}>{children}</ProgressContext.Provider>
}

const FAVORITES_KEY = 'cenamoz:favorites'
const VOLUME_KEY = 'cenamoz:volume'

declare global {
  interface Window {
    /** Ponte nativa do APK: recebe comandos da notificação de mídia. */
    __cmNativeCommand?: (cmd: string) => void
    /** Interface injetada pelo WebView Android (addJavascriptInterface). */
    CenaMozNative?: {
      onPlayback: (payload: string) => void
      /** Presente apenas em APK 1.4+: descarrega e instala a atualização dentro do app. */
      startAppUpdate?: (url: string) => void
    }
  }
}

/**
 * Dentro do APK a MediaSession do sistema é UMA SÓ: a do serviço nativo
 * (MediaPlaybackService). O site não pode registar navigator.mediaSession
 * também — o Chromium criaria uma segunda sessão no mesmo aplicativo e o
 * sistema passa a encaminhar comandos de mídia/foco para as duas, o que
 * mata o play em menos de um segundo e, em aparelhos mais fracos, entra
 * numa guerra de play/pause que congela o telefone (bug da v1.4.0).
 * No navegador (Chrome/Safari) continua como antes: lá não há serviço
 * nativo e o mediaSession do navegador é o que dá controlos no ecrã.
 */
function insideApk(): boolean {
  return typeof window !== 'undefined' && !!window.CenaMozNative
}

export function PlayerProvider({ children }: { children: React.ReactNode }) {
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const currentRef = useRef<Track | null>(null)
  const queueRef = useRef<Track[]>([])
  const repeatRef = useRef<RepeatMode>('all')
  const playingRef = useRef(false)
  const volumeRef = useRef(1)
  const mutedRef = useRef(false)
  const playGestureRef = useRef(0)
  const prefetchRef = useRef<string | null>(null)
  const [current, setCurrent] = useState<Track | null>(null)
  const [queue, setQueue] = useState<Track[]>([])
  const [playing, setPlaying] = useState(false)
  const [buffering, setBuffering] = useState(false)
  const [playbackError, setPlaybackError] = useState('')
  const [duration, setDuration] = useState(0)
  const [volume, setVolumeState] = useState(1)
  const [muted, setMuted] = useState(false)
  const [shuffle, setShuffle] = useState(false)
  const [repeat, setRepeat] = useState<RepeatMode>('all')
  const [favorites, setFavorites] = useState<string[]>([])

  // Espelhos em refs: os handlers de áudio leem o estado mais recente sem recriar closures.
  currentRef.current = current
  queueRef.current = queue
  repeatRef.current = repeat
  playingRef.current = playing
  volumeRef.current = volume
  mutedRef.current = muted

  // Hidratação: favoritos e volume vindos do localStorage (evita divergência SSR).
  // Um valor guardado de 0 ou inválido é ignorado: o som arranca sempre audível
  // (100%) e nunca mutado.
  useEffect(() => {
    try {
      const savedFavorites = JSON.parse(localStorage.getItem(FAVORITES_KEY) ?? '[]')
      if (Array.isArray(savedFavorites)) setFavorites(savedFavorites.filter(item => typeof item === 'string'))
      const savedVolume = Number(localStorage.getItem(VOLUME_KEY))
      if (Number.isFinite(savedVolume) && savedVolume > 0 && savedVolume <= 1) setVolumeState(savedVolume)
      else localStorage.removeItem(VOLUME_KEY)
    } catch { /* localStorage indisponível: segue com valores padrão */ }
  }, [])

  // Volume aplicado ao elemento de áudio sempre que muda.
  // audio.muted fica SEMPRE false: o silêncio é feito via volume, para que os
  // botões físicos do telemóvel e o elemento de mídia nunca fiquem "presos no mudo".
  useEffect(() => {
    const audio = audioRef.current
    if (!audio) return
    audio.muted = false
    audio.volume = muted ? 0 : volume
  }, [volume, muted])

  const setVolume = useCallback((value: number) => {
    const clamped = Math.min(1, Math.max(0, value))
    setVolumeState(clamped)
    setMuted(clamped === 0)
    try { localStorage.setItem(VOLUME_KEY, String(clamped)) } catch { /* ignora */ }
  }, [])

  const toggleMuted = useCallback(() => setMuted(value => !value), [])

  const isFavorite = useCallback((id: string) => favorites.includes(id), [favorites])

  const toggleFavorite = useCallback((id: string) => {
    setFavorites(list => {
      const updated = list.includes(id) ? list.filter(item => item !== id) : [...list, id]
      try { localStorage.setItem(FAVORITES_KEY, JSON.stringify(updated)) } catch { /* ignora */ }
      return updated
    })
  }, [])

  /** Garante áudio audível antes de cada reprodução (Safari/Chrome mobile). */
  const ensureAudible = useCallback(() => {
    const audio = audioRef.current
    if (!audio) return
    audio.muted = false
    const effective = mutedRef.current ? 0 : volumeRef.current
    if (playGestureRef.current === 0 && effective === 0) {
      // Primeiro toque em Play: ignora qualquer estado mudo herdado e arranca a 100%.
      setMuted(false)
      setVolumeState(1)
      audio.volume = 1
    } else {
      audio.volume = effective > 0 ? effective : 0
    }
    playGestureRef.current += 1
  }, [])

  const startTrack = useCallback((track: Track) => {
    setCurrent(track)
    setPlaying(true)
    setDuration(0)
    setPlaybackError('')
    // Conta a reprodução no Supabase (silencioso se o RPC não existir ou o
    // ambiente não estiver configurado). Um único incremento por troca de faixa.
    if (supabaseConfigured) {
      supabase.rpc('increment_plays', { track_id: track.id }).then(({ error }) => {
        if (error) console.warn('increment_plays indisponível:', error.message)
      })
    }
  }, [])

  const playTrack = useCallback((track: Track, list?: Track[]) => {
    if (currentRef.current?.id === track.id) {
      setPlaying(value => !value)
      return
    }
    setQueue(list && list.length > 0 ? list : [track])
    startTrack(track)
  }, [startTrack])

  const jumpTo = useCallback((index: number) => {
    const list = queueRef.current
    if (list.length === 0) return
    const wrapped = ((index % list.length) + list.length) % list.length
    startTrack(list[wrapped])
  }, [startTrack])

  const next = useCallback(() => {
    const list = queueRef.current
    if (list.length <= 1) return
    const index = list.findIndex(item => item.id === currentRef.current?.id)
    const target = shuffle
      ? (() => { let random = index; while (random === index) random = Math.floor(Math.random() * list.length); return random })()
      : index + 1
    jumpTo(target)
  }, [jumpTo, shuffle])

  const prev = useCallback(() => {
    const audio = audioRef.current
    if (audio && audio.currentTime > 3) { audio.currentTime = 0; return }
    const list = queueRef.current
    if (list.length <= 1) return
    jumpTo(list.findIndex(item => item.id === currentRef.current?.id) - 1)
  }, [jumpTo])

  const toggle = useCallback(() => {
    const audio = audioRef.current
    if (!currentRef.current || !audio) return
    ensureAudible()
    setPlaybackError('')
    if (playingRef.current) {
      audio.pause()
      setPlaying(false)
    } else {
      setPlaying(true)
      // Chama play() no gesto: necessário para desbloquear o áudio no iOS/Safari.
      audio.play().catch(() => setPlaying(false))
    }
  }, [ensureAudible])

  const seek = useCallback((seconds: number) => {
    const audio = audioRef.current
    if (!audio || !Number.isFinite(seconds)) return
    const total = Number.isFinite(audio.duration) ? audio.duration : seconds
    audio.currentTime = Math.min(Math.max(0, seconds), Math.max(0, total - 0.1))
    // Atualiza a posição no ecrã bloqueado (apenas no navegador; no APK a
    // posição que vale é a que o player envia ao serviço nativo).
    if (!insideApk() && typeof navigator !== 'undefined' && 'mediaSession' in navigator && Number.isFinite(audio.duration) && audio.duration > 0) {
      try { navigator.mediaSession.setPositionState({ duration: audio.duration, playbackRate: 1, position: audio.currentTime }) } catch { /* não suportado */ }
    }
  }, [])

  // Watchdog de arranque: se o áudio não começar de verdade (readyState < 3 e
  // posição ~0) em 18 s, largamos o spinner e mostramos o erro com retry —
  // nunca deixamos a interface presa a "processar" para sempre.
  const watchdogRef = useRef<{ timer: number | null; trackId: string }>({ timer: null, trackId: '' })
  const disarmWatchdog = useCallback(() => {
    const watchdog = watchdogRef.current
    if (watchdog.timer != null) { window.clearTimeout(watchdog.timer); watchdog.timer = null }
  }, [])
  const armWatchdog = useCallback((trackId: string) => {
    disarmWatchdog()
    watchdogRef.current.trackId = trackId
    watchdogRef.current.timer = window.setTimeout(() => {
      watchdogRef.current.timer = null
      const audio = audioRef.current
      if (!audio) return
      if (currentRef.current?.id !== watchdogRef.current.trackId) return
      if (audio.readyState >= 3 || audio.currentTime > 0.5) return
      setBuffering(false)
      setPlaying(false)
      setPlaybackError(currentRef.current.title)
    }, 18000)
  }, [disarmWatchdog])

  /** Falhou o carregamento? Repõe a fonte e tenta de novo. */
  const retry = useCallback(() => {
    const audio = audioRef.current
    const track = currentRef.current
    if (!audio || !track) return
    setPlaybackError('')
    setBuffering(true)
    audio.dataset.trackId = track.id
    audio.src = track.audio_url
    audio.load()
    setPlaying(true)
    armWatchdog(track.id)
    audio.play().catch(() => { setPlaying(false); setBuffering(false); disarmWatchdog() })
  }, [armWatchdog, disarmWatchdog])

  const clearError = useCallback(() => setPlaybackError(''), [])

  const toggleShuffle = useCallback(() => setShuffle(value => !value), [])
  const cycleRepeat = useCallback(() => setRepeat(value => (value === 'off' ? 'all' : value === 'all' ? 'one' : 'off')), [])

  // Troca de faixa: carrega a nova fonte e toca. Ao pedir play numa fonte nova
  // arma o watchdog: se em 18 s o áudio ainda não arrancou (rede lenta/ficheiro
  // preso), mostra o erro com o botão "Tentar novamente" em vez de girar o
  // spinner para sempre (bug "processou por um tempo e ficou travado").
  useEffect(() => {
    const audio = audioRef.current
    if (!audio || !current) return
    if (audio.dataset.trackId !== current.id) {
      audio.dataset.trackId = current.id
      audio.src = current.audio_url
      audio.load()
    }
    if (playing) {
      ensureAudible()
      if (audio.currentTime < 0.5) armWatchdog(current.id)
      audio.play().catch(() => { setPlaying(false); disarmWatchdog() })
    } else {
      disarmWatchdog()
      audio.pause()
    }
  }, [current, playing, ensureAudible])

  // Buffering visível: spinner nos controlos enquanto a faixa carrega. Um
  // arranque com sucesso desarma o watchdog.
  useEffect(() => {
    const audio = audioRef.current
    if (!audio) return
    const waiting = () => setBuffering(true)
    const ready = () => { setBuffering(false); setPlaybackError(''); disarmWatchdog() }
    audio.addEventListener('waiting', waiting)
    audio.addEventListener('playing', ready)
    audio.addEventListener('canplay', ready)
    return () => {
      audio.removeEventListener('waiting', waiting)
      audio.removeEventListener('playing', ready)
      audio.removeEventListener('canplay', ready)
      disarmWatchdog()
    }
  }, [])

  // Estado REAL do elemento de áudio manda: se o navegador pausar sozinho
  // (foco de áudio para uma chamada, outro aplicativo, economia de dados…),
  // a interface e o APK acompanham em vez de continuarem a mostrar "a tocar".
  useEffect(() => {
    const audio = audioRef.current
    if (!audio) return
    const onElPause = () => { if (!audio.ended) setPlaying(false) }
    const onElPlay = () => setPlaying(true)
    audio.addEventListener('pause', onElPause)
    audio.addEventListener('play', onElPlay)
    return () => {
      audio.removeEventListener('pause', onElPause)
      audio.removeEventListener('play', onElPlay)
    }
  }, [])

  // Pré-busca TARDIA da próxima faixa (modo sequencial): os ficheiros têm ~8 MB,
  // por isso só descarrega quando a faixa atual está a ~25 s do fim — poupa dados
  // móveis sem abrir mão da continuidade entre faixas.
  useEffect(() => {
    const audio = audioRef.current
    if (!audio) return
    const onTime = () => {
      if (!playing || shuffle || queue.length < 2) return
      if (!Number.isFinite(audio.duration) || audio.duration - audio.currentTime > 25) return
      const current = currentRef.current
      if (!current) return
      const index = queue.findIndex(item => item.id === current.id)
      const upcoming = queue[(index + 1) % queue.length]
      if (!upcoming || upcoming.id === current.id || prefetchRef.current === upcoming.audio_url) return
      prefetchRef.current = upcoming.audio_url
      const hidden = new Audio()
      hidden.preload = 'auto'
      hidden.src = upcoming.audio_url
    }
    audio.addEventListener('timeupdate', onTime)
    return () => audio.removeEventListener('timeupdate', onTime)
  }, [playing, shuffle, queue])

  // Comportamento de player nativo: o título da aba acompanha a faixa atual.
  useEffect(() => {
    document.title = current ? `${current.title} · CenaMoz Music` : 'CenaMoz Music · O som é nosso'
  }, [current])

  // Media Session: metadados e controlos no ecrã bloqueado e nas teclas de media.
  // No APK é ignorado: a sessão do sistema é a do serviço nativo.
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator) || insideApk()) return
    const session = navigator.mediaSession
    if (current) {
      session.metadata = new MediaMetadata({
        title: current.title,
        artist: current.artist ?? 'Artista desconhecido',
        album: 'CenaMoz Music',
        artwork: current.cover_url ? [{ src: current.cover_url, sizes: '512x512' }] : [{ src: '/logo-cm.png', sizes: '512x512' }],
      })
    }
    try { session.setActionHandler('play', () => setPlaying(true)) } catch { /* ação não suportada */ }
    try { session.setActionHandler('pause', () => setPlaying(false)) } catch { /* ação não suportada */ }
    try { session.setActionHandler('previoustrack', () => prev()) } catch { /* ação não suportada */ }
    try { session.setActionHandler('nexttrack', () => next()) } catch { /* ação não suportada */ }
    try { session.setActionHandler('seekto', details => { if (details.seekTime != null && Number.isFinite(details.seekTime)) seek(details.seekTime) }) } catch { /* ação não suportada */ }
    return () => {
      try { session.setActionHandler('play', null) } catch { /* ignora */ }
      try { session.setActionHandler('pause', null) } catch { /* ignora */ }
      try { session.setActionHandler('previoustrack', null) } catch { /* ignora */ }
      try { session.setActionHandler('nexttrack', null) } catch { /* ignora */ }
      try { session.setActionHandler('seekto', null) } catch { /* ignora */ }
    }
  }, [current, prev, next, seek])

  // Estado de reprodução refletido no sistema (ecrã bloqueado, teclas de media).
  // No APK é ignorado: quem fala com o sistema é o serviço nativo.
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator) || insideApk()) return
    navigator.mediaSession.playbackState = playing ? 'playing' : 'paused'
  }, [playing])

  /** Payload de estado enviado ao APK (notificação, mini-player do ecrã bloqueado). */
  const buildNativePayload = useCallback(() => {
    const track = currentRef.current
    if (!track) return null
    const audio = audioRef.current
    return JSON.stringify({
      playing: playingRef.current,
      title: track.title,
      artist: track.artist ?? 'Artista desconhecido',
      cover: track.cover_url ?? '',
      duration: Math.round((duration || track.duration || 0) * 1000),
      position: Math.round((audio?.currentTime ?? 0) * 1000),
    })
  }, [duration])

  // Ponte com o aplicativo Android: expõe comandos da notificação de mídia
  // (play/pause/anterior/próxima/saltar para o tempo) e envia o estado do player
  // ao código nativo, que mantém a MediaSession e o mini-player do ecrã bloqueado.
  useEffect(() => {
    window.__cmNativeCommand = (cmd: string) => {
      if (cmd === 'play') setPlaying(true)
      else if (cmd === 'pause') setPlaying(false)
      else if (cmd === 'toggle') setPlaying(value => !value)
      else if (cmd === 'next') next()
      else if (cmd === 'prev') prev()
      else if (cmd.startsWith('seek:')) {
        const ms = Number(cmd.slice(5))
        if (Number.isFinite(ms) && ms >= 0) seek(ms / 1000)
      }
    }
    return () => { delete window.__cmNativeCommand }
  }, [next, prev, seek])

  useEffect(() => {
    const native = window.CenaMozNative
    const payload = buildNativePayload()
    if (!native || typeof native.onPlayback !== 'function' || !payload) return
    try { native.onPlayback(payload) } catch { /* ponte indisponível */ }
  }, [current, playing, duration, buildNativePayload])

  // Posição em tempo real para o ecrã bloqueado: envia o estado a cada 3 s
  // enquanto toca — MAS só quando a posição realmente avançou. Se o som está
  // preso a carregar (posição parada), não há payload novo: sem marteladas de
  // startForegroundService no serviço nativo (que se somavam ao spinner preso
  // e esmagavam aparelhos fracos na v1.4.0).
  const lastSentPositionRef = useRef(-1)
  useEffect(() => {
    if (!playing || !current) return
    const native = window.CenaMozNative
    if (!native || typeof native.onPlayback !== 'function') return
    const id = setInterval(() => {
      const audio = audioRef.current
      if (audio && audio.paused) return // pausado de verdade: nada a reportar
      const position = Math.round((audio?.currentTime ?? 0) * 1000)
      if (Math.abs(position - lastSentPositionRef.current) < 500 && position > 0) return
      lastSentPositionRef.current = position
      const payload = buildNativePayload()
      if (!payload) return
      try { native.onPlayback(payload) } catch { /* ponte indisponível */ }
    }, 3000)
    return () => clearInterval(id)
  }, [playing, current, buildNativePayload])

  const handleEnded = useCallback(() => {
    const audio = audioRef.current
    const list = queueRef.current
    const index = list.findIndex(item => item.id === currentRef.current?.id)
    if (repeatRef.current === 'one' && audio) { audio.currentTime = 0; audio.play().catch(() => {}); return }
    if (repeatRef.current === 'off' && index === list.length - 1) { setPlaying(false); return }
    if (list.length <= 1 && audio) { audio.currentTime = 0; audio.play().catch(() => setPlaying(false)); return }
    next()
  }, [next])

  const handleError = useCallback(() => {
    disarmWatchdog()
    setBuffering(false)
    setPlaying(false)
    if (currentRef.current) setPlaybackError(currentRef.current.title)
  }, [])

  return (
    <PlayerContext.Provider value={{
      current, queue, playing, buffering, duration, volume, muted, shuffle, repeat, favorites,
      playbackError, isFavorite, playTrack, toggle, next, prev, seek, setVolume, toggleMuted, toggleShuffle, cycleRepeat, toggleFavorite, retry, clearError,
    }}>
      <ProgressSource audioRef={audioRef}>
        {children}
        <audio
          ref={audioRef}
          preload="auto"
          onLoadedMetadata={event => {
            const audio = event.currentTarget
            setDuration(audio.duration || 0)
            // Posição inicial no ecrã bloqueado (navegadores que suportam).
            if ('mediaSession' in navigator && Number.isFinite(audio.duration) && audio.duration > 0) {
              try { navigator.mediaSession.setPositionState({ duration: audio.duration, playbackRate: 1, position: 0 }) } catch { /* não suportado */ }
            }
          }}
          onEnded={handleEnded}
          onError={handleError}
        />
      </ProgressSource>
    </PlayerContext.Provider>
  )
}
