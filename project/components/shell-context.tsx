'use client'

import { createContext, useContext } from 'react'

/** Estado partilhado do "shell" (barra de busca + vista A Tocar Agora). */
export type ShellContextValue = {
  search: string
  setSearch: (value: string) => void
  nowPlayingOpen: boolean
  setNowPlaying: (open: boolean) => void
}

export const ShellContext = createContext<ShellContextValue>({
  search: '',
  setSearch: () => {},
  nowPlayingOpen: false,
  setNowPlaying: () => {},
})

export const useShell = () => useContext(ShellContext)
