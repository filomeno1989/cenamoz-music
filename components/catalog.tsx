'use client'

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { supabase, supabaseConfigured } from '@/lib/supabase'
import type { Track } from '@/lib/tracks'

type CatalogStatus = 'loading' | 'ready' | 'error'

type CatalogContextValue = {
  tracks: Track[]
  status: CatalogStatus
  errorMessage: string
  reload: () => void
}

const CatalogContext = createContext<CatalogContextValue>({
  tracks: [],
  status: 'loading',
  errorMessage: '',
  reload: () => {},
})

const CACHE_KEY = 'cenamoz:catalog'
/** Idade máxima do cache guardado antes de o considerar fresco (10 min). */
const CACHE_TTL_MS = 10 * 60 * 1000
/** Intervalo mínimo entre refrescagens automáticas ao voltar ao app (5 min). */
const REFRESH_COOLDOWN_MS = 5 * 60 * 1000

function readCache(): { tracks: Track[]; ts: number } | null {
  try {
    const raw = JSON.parse(localStorage.getItem(CACHE_KEY) ?? 'null')
    if (raw && Array.isArray(raw.tracks) && raw.tracks.length > 0) {
      return { tracks: raw.tracks as Track[], ts: Number(raw.ts) || 0 }
    }
  } catch { /* cache corrompido: ignora */ }
  return null
}

/**
 * Carrega o catálogo do Supabase e partilha com todos os ecrãs.
 * - Cache em localStorage: a home abre já com o último catálogo (instantâneo,
 *   funciona offline) enquanto a versão nova é validada em segundo plano.
 * - Refresca sozinho quando o app volta ao primeiro plano (após 5 min escondido)
 *   ou recebe o evento 'cm-catalog-refresh' (ex.: tocar na notificação de música nova).
 */
export function CatalogProvider({ children }: { children: React.ReactNode }) {
  const [tracks, setTracks] = useState<Track[]>([])
  const [status, setStatus] = useState<CatalogStatus>('loading')
  const [errorMessage, setErrorMessage] = useState('')
  const [attempt, setAttempt] = useState(0)
  const lastFetchRef = useRef(0)

  useEffect(() => {
    if (!supabaseConfigured) {
      setStatus('error')
      setErrorMessage('O catálogo não está disponível neste ambiente. Confirme a configuração e tente novamente.')
      return
    }
    let active = true
    const cached = readCache()
    if (cached) {
      // Mostra logo o cache (sem ecrã de loading) e valida em segundo plano.
      setTracks(cached.tracks)
      setStatus('ready')
    } else {
      setStatus('loading')
    }
    supabase.from('tracks').select('*').order('created_at', { ascending: false })
      .then(({ data, error }) => {
        if (!active) return
        lastFetchRef.current = Date.now()
        if (error) {
          // Com cache disponível, segue com ele em vez de bloquear por um erro de rede.
          if (!cached) { setStatus('error'); setErrorMessage(error.message) }
          return
        }
        const fresh = (data ?? []) as Track[]
        setTracks(fresh)
        setStatus('ready')
        try { localStorage.setItem(CACHE_KEY, JSON.stringify({ ts: Date.now(), tracks: fresh })) } catch { /* armazenamento cheio: ignora */ }
      })
    return () => { active = false }
  }, [attempt])

  // Refrescagem automática: app volta ao primeiro plano ou evento do APK.
  useEffect(() => {
    const refresh = () => {
      if (document.hidden || !supabaseConfigured) return
      if (Date.now() - lastFetchRef.current < REFRESH_COOLDOWN_MS) return
      lastFetchRef.current = Date.now()
      supabase.from('tracks').select('*').order('created_at', { ascending: false })
        .then(({ data, error }) => {
          if (error || !data || data.length === 0) return
          setTracks(data as Track[])
          setStatus('ready')
          try { localStorage.setItem(CACHE_KEY, JSON.stringify({ ts: Date.now(), tracks: data })) } catch { /* ignora */ }
        })
    }
    document.addEventListener('visibilitychange', refresh)
    window.addEventListener('cm-catalog-refresh', refresh)
    return () => {
      document.removeEventListener('visibilitychange', refresh)
      window.removeEventListener('cm-catalog-refresh', refresh)
    }
  }, [])

  const reload = useCallback(() => setAttempt(value => value + 1), [])
  const value = useMemo(() => ({ tracks, status, errorMessage, reload }), [tracks, status, errorMessage, reload])

  return <CatalogContext.Provider value={value}>{children}</CatalogContext.Provider>
}

export const useCatalog = () => useContext(CatalogContext)
