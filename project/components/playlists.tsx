'use client'

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'

/** Playlist local do utilizador — guardada no navegador (localStorage), sem conta. */
export type Playlist = { id: string; name: string; trackIds: string[] }

const STORAGE_KEY = 'cenamoz_playlists_v1'

type PlaylistsContextValue = {
  playlists: Playlist[]
  createPlaylist: (name: string) => string
  addTo: (playlistId: string, trackId: string) => void
  removeFrom: (playlistId: string, trackId: string) => void
  deletePlaylist: (playlistId: string) => void
  renamePlaylist: (playlistId: string, name: string) => void
}

const PlaylistsContext = createContext<PlaylistsContextValue>({
  playlists: [],
  createPlaylist: () => '',
  addTo: () => {},
  removeFrom: () => {},
  deletePlaylist: () => {},
  renamePlaylist: () => {},
})

function loadPlaylists(): Playlist[] {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]')
    if (!Array.isArray(raw)) return []
    return raw
      .filter(item => item && typeof item.id === 'string' && typeof item.name === 'string' && Array.isArray(item.trackIds))
      .map(item => ({ id: item.id as string, name: item.name as string, trackIds: item.trackIds.filter((id: unknown) => typeof id === 'string') }))
  } catch {
    return []
  }
}

function persistPlaylists(list: Playlist[]) {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(list)) } catch { /* armazenamento indisponível */ }
}

/** Provider das playlists locais: criar, guardar faixas, remover — sincronizado entre ecrãs. */
export function PlaylistsProvider({ children }: { children: React.ReactNode }) {
  const [playlists, setPlaylists] = useState<Playlist[]>([])

  useEffect(() => { setPlaylists(loadPlaylists()) }, [])

  const mutate = useCallback((updater: (list: Playlist[]) => Playlist[]) => {
    setPlaylists(current => {
      const next = updater(current)
      persistPlaylists(next)
      return next
    })
  }, [])

  const createPlaylist = useCallback((name: string) => {
    const id = `pl_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`
    const clean = name.trim().slice(0, 60) || 'Nova playlist'
    mutate(list => [...list, { id, name: clean, trackIds: [] }])
    return id
  }, [mutate])

  const addTo = useCallback((playlistId: string, trackId: string) => {
    mutate(list => list.map(item => (item.id === playlistId && !item.trackIds.includes(trackId) ? { ...item, trackIds: [...item.trackIds, trackId] } : item)))
  }, [mutate])

  const removeFrom = useCallback((playlistId: string, trackId: string) => {
    mutate(list => list.map(item => (item.id === playlistId ? { ...item, trackIds: item.trackIds.filter(id => id !== trackId) } : item)))
  }, [mutate])

  const deletePlaylist = useCallback((playlistId: string) => {
    mutate(list => list.filter(item => item.id !== playlistId))
  }, [mutate])

  const renamePlaylist = useCallback((playlistId: string, name: string) => {
    const clean = name.trim().slice(0, 60)
    if (!clean) return
    mutate(list => list.map(item => (item.id === playlistId ? { ...item, name: clean } : item)))
  }, [mutate])

  const value = useMemo(() => ({ playlists, createPlaylist, addTo, removeFrom, deletePlaylist, renamePlaylist }), [playlists, createPlaylist, addTo, removeFrom, deletePlaylist, renamePlaylist])

  return <PlaylistsContext.Provider value={value}>{children}</PlaylistsContext.Provider>
}

export const usePlaylists = () => useContext(PlaylistsContext)
