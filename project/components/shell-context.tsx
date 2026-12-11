'use client'

import { createContext, useContext } from 'react'

/** Ecrãs principais do app (tabs no mobile, sidebar no desktop). */
export type ScreenTab = 'inicio' | 'buscar' | 'biblioteca'

/** Estado partilhado do "shell": ecrã ativo + vista A Tocar Agora. */
export type ShellContextValue = {
  activeTab: ScreenTab
  setTab: (tab: ScreenTab) => void
  nowPlayingOpen: boolean
  setNowPlaying: (open: boolean) => void
}

export const ShellContext = createContext<ShellContextValue>({
  activeTab: 'inicio',
  setTab: () => {},
  nowPlayingOpen: false,
  setNowPlaying: () => {},
})

export const useShell = () => useContext(ShellContext)
