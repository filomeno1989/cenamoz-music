/** Tipos e helpers partilhados para o catálogo musical (tabela `tracks` no Supabase). */

export type Track = {
  id: string
  title: string
  artist: string | null
  genre: string | null
  duration: number | null
  plays: number
  audio_url: string
  cover_url: string | null
  /** Letra da faixa (coluna opcional `lyrics` na tabela tracks). */
  lyrics?: string | null
  /** Prompt/letra gerada no Suno (coluna opcional `suno_prompt`) — usado como alternativa à letra. */
  suno_prompt?: string | null
  created_at: string
}

/** Devolve a letra a exibir no "A Tocar Agora": lyrics, depois suno_prompt, ou vazio. */
export function getLyrics(track: Pick<Track, 'lyrics' | 'suno_prompt'> | null | undefined): string {
  const lyrics = (track?.lyrics ?? '').trim()
  if (lyrics) return lyrics
  return (track?.suno_prompt ?? '').trim()
}

/** Normaliza texto para busca: minúsculas, sem acentos e sem espaços extra. */
export function normalizeText(value: string): string {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim()
}

export function formatDuration(seconds: number | null | undefined): string {
  if (seconds == null || !Number.isFinite(seconds) || seconds < 0) return '--:--'
  const total = Math.floor(seconds)
  const m = Math.floor(total / 60)
  const s = total % 60
  return `${m}:${String(s).padStart(2, '0')}`
}

export function formatPlays(plays: number | null | undefined): string {
  const value = plays ?? 0
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1).replace('.0', '')}M`
  if (value >= 1_000) return `${(value / 1_000).toFixed(1).replace('.0', '')}k`
  return String(value)
}

export function formatDate(iso: string): string {
  return new Intl.DateTimeFormat('pt-PT', { day: '2-digit', month: 'short', year: 'numeric' }).format(new Date(iso))
}

/** Géneros sugeridos no formulário — raiz moçambicana + vizinhos. */
export const SUGGESTED_GENRES = [
  'Marrabenta', 'Pandza', 'Xigubo', 'Amakondo', 'Kizomba', 'Semba', 'Zouk',
  'Hip Hop', 'R&B', 'Pop', 'Afro House', 'Amapiano', 'Gospel', 'Jazz', 'Tradicional', 'Instrumental',
]

export const GENRE_CHIPS = ['Marrabenta', 'Pandza', 'Kizomba', 'Hip Hop', 'Afro House', 'Amapiano', 'Gospel', 'Tradicional']
