'use client'

import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { supabase } from '@/lib/supabase'
import type { Track } from '@/lib/tracks'

type RepeatMode = 'off' | 'all' | 'one'

type PlayerContextValue = {
  current: Track | null
  queue: Track[]
  playing: boolean
  progress: number
  duration: number
  volume: number
  muted: boolean
  shuffle: boolean
  repeat: RepeatMode
  favorites: string[]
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
}

const PlayerContext = createContext<PlayerContextValue | null>(null)

export function usePlayer(): PlayerContextValue {
  const context = useContext(PlayerContext)
  if (!context) throw new Error('usePlayer tem de ser usado dentro de <PlayerProvider>')
  return context
}

const FAVORITES_KEY = 'cenamoz:favorites'
const VOLUME_KEY = 'cenamoz:volume'

export function PlayerProvider({ children }: { children: React.ReactNode }) {
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const currentRef = useRef<Track | null>(null)
  const queueRef = useRef<Track[]>([])
  const repeatRef = useRef<RepeatMode>('all')
  const [current, setCurrent] = useState<Track | null>(null)
  const [queue, setQueue] = useState<Track[]>([])
  const [playing, setPlaying] = useState(false)
  const [progress, setProgress] = useState(0)
  const [duration, setDuration] = useState(0)
  const [volume, setVolumeState] = useState(0.8)
  const [muted, setMuted] = useState(false)
  const [shuffle, setShuffle] = useState(false)
  const [repeat, setRepeat] = useState<RepeatMode>('all')
  const [favorites, setFavorites] = useState<string[]>([])

  // Espelhos em refs: os handlers de áudio leem o estado mais recente sem recriar closures.
  currentRef.current = current
  queueRef.current = queue
  repeatRef.current = repeat

  // Hidratação: favoritos e volume vindos do localStorage (evita divergência SSR).
  useEffect(() => {
    try {
      const savedFavorites = JSON.parse(localStorage.getItem(FAVORITES_KEY) ?? '[]')
      if (Array.isArray(savedFavorites)) setFavorites(savedFavorites.filter(item => typeof item === 'string'))
      const savedVolume = Number(localStorage.getItem(VOLUME_KEY))
      if (Number.isFinite(savedVolume) && savedVolume >= 0 && savedVolume <= 1) setVolumeState(savedVolume)
    } catch { /* localStorage indisponível: segue com valores padrão */ }
  }, [])

  // Volume aplicado ao elemento de áudio sempre que muda.
  useEffect(() => {
    if (audioRef.current) audioRef.current.volume = muted ? 0 : volume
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

  const startTrack = useCallback((track: Track) => {
    setCurrent(track)
    setPlaying(true)
    setProgress(0)
    // Conta a reprodução no Supabase (silencioso se o RPC ainda não existir).
    supabase.rpc('increment_plays', { track_id: track.id }).then(({ error }) => {
      if (error) console.warn('increment_plays indisponível:', error.message)
    })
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
    if (currentRef.current) setPlaying(value => !value)
  }, [])

  const seek = useCallback((seconds: number) => {
    const audio = audioRef.current
    if (!audio) return
    audio.currentTime = seconds
    setProgress(seconds)
  }, [])

  const toggleShuffle = useCallback(() => setShuffle(value => !value), [])
  const cycleRepeat = useCallback(() => setRepeat(value => (value === 'off' ? 'all' : value === 'all' ? 'one' : 'off')), [])

  // Troca de faixa: carrega a nova fonte e toca.
  useEffect(() => {
    const audio = audioRef.current
    if (!audio || !current) return
    if (audio.dataset.trackId !== current.id) {
      audio.dataset.trackId = current.id
      audio.src = current.audio_url
      audio.load()
    }
    if (playing) audio.play().catch(() => setPlaying(false))
    else audio.pause()
  }, [current, playing])

  const handleEnded = useCallback(() => {
    const audio = audioRef.current
    const list = queueRef.current
    const index = list.findIndex(item => item.id === currentRef.current?.id)
    if (repeatRef.current === 'one' && audio) { audio.currentTime = 0; audio.play().catch(() => {}); return }
    if (repeatRef.current === 'off' && index === list.length - 1) { setPlaying(false); return }
    next()
  }, [next])

  return (
    <PlayerContext.Provider value={{
      current, queue, playing, progress, duration, volume, muted, shuffle, repeat, favorites,
      isFavorite, playTrack, toggle, next, prev, seek, setVolume, toggleMuted, toggleShuffle, cycleRepeat, toggleFavorite,
    }}>
      {children}
      <audio
        ref={audioRef}
        preload="metadata"
        onTimeUpdate={event => setProgress(event.currentTarget.currentTime)}
        onLoadedMetadata={event => setDuration(event.currentTarget.duration || 0)}
        onEnded={handleEnded}
      />
    </PlayerContext.Provider>
  )
}
