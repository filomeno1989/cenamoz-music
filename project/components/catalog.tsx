'use client'

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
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

/** Carrega o catálogo do Supabase uma única vez e partilha com todos os ecrãs. */
export function CatalogProvider({ children }: { children: React.ReactNode }) {
  const [tracks, setTracks] = useState<Track[]>([])
  const [status, setStatus] = useState<CatalogStatus>('loading')
  const [errorMessage, setErrorMessage] = useState('')
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (!supabaseConfigured) {
      setStatus('error')
      setErrorMessage('as variáveis NEXT_PUBLIC_SUPABASE_URL e NEXT_PUBLIC_SUPABASE_ANON_KEY não estão configuradas neste ambiente.')
      return
    }
    let active = true
    setStatus('loading')
    supabase.from('tracks').select('*').order('created_at', { ascending: false })
      .then(({ data, error }) => {
        if (!active) return
        if (error) { setStatus('error'); setErrorMessage(error.message); return }
        setTracks((data ?? []) as Track[])
        setStatus('ready')
      })
    return () => { active = false }
  }, [attempt])

  const reload = useCallback(() => setAttempt(value => value + 1), [])
  const value = useMemo(() => ({ tracks, status, errorMessage, reload }), [tracks, status, errorMessage, reload])

  return <CatalogContext.Provider value={value}>{children}</CatalogContext.Provider>
}

export const useCatalog = () => useContext(CatalogContext)
