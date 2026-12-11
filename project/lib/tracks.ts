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
  /** Prompt/letra gerada no Suno (coluna opcional `suno_prompt`), usada como alternativa à letra. */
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

/**
 * Chave de género: só letras e números, minúsculas e sem acentos.
 * "Hip-Hop", "hip hop" e "hiphop" produzem a mesma chave ("hiphop").
 */
export function genreKey(value: string | null | undefined): string {
  return normalizeText(value ?? '').replace(/[^a-z0-9]/g, '')
}

/**
 * Dicionário de géneros: variações escritas de formas diferentes (maiúsculas,
 * acentos, hífens, erros de batimento) apontam para um único nome canónico.
 * As chaves já estão normalizadas via genreKey.
 */
const GENRE_ALIASES: Record<string, string> = {
  rap: 'Rap', rep: 'Rap', repp: 'Rap', rrap: 'Rap', rapmoz: 'Rap',
  hiphop: 'Hip Hop', hihop: 'Hip Hop', hipop: 'Hip Hop', hiphopa: 'Hip Hop',
  rnb: 'R&B', rb: 'R&B', reb: 'R&B', eeb: 'R&B', eb: 'R&B', enb: 'R&B', randb: 'R&B',
  marrabenta: 'Marrabenta', marabenta: 'Marrabenta', marrabent: 'Marrabenta',
  pandza: 'Pandza', pansa: 'Pandza', pandz: 'Pandza',
  xigubo: 'Xigubo', chigubo: 'Xigubo',
  amakondo: 'Amakondo', makondo: 'Amakondo',
  kizomba: 'Kizomba', kizomb: 'Kizomba',
  semba: 'Semba',
  samba: 'Samba',
  zouk: 'Zouk', zouklove: 'Zouk',
  pop: 'Pop',
  afrohouse: 'Afro House', afrohous: 'Afro House', afrohousez: 'Afro House',
  afrobeat: 'Afrobeat', afrobeats: 'Afrobeat',
  amapiano: 'Amapiano', amapino: 'Amapiano', yanos: 'Amapiano',
  gospel: 'Gospel',
  jazz: 'Jazz',
  tradicional: 'Tradicional', folclore: 'Tradicional',
  instrumental: 'Instrumental',
  funk: 'Funk',
  house: 'House',
  reggae: 'Reggae', regge: 'Reggae',
  kwaito: 'Kwaito',
  trap: 'Trap',
}

/** Verdadeiro quando duas chaves diferem por, no máximo, uma edição simples. */
function withinOneEdit(a: string, b: string): boolean {
  if (a === b) return true
  if (a.length < b.length) return withinOneEdit(b, a)
  if (a.length - b.length > 1) return false
  if (a.length === b.length) {
    let diff = 0
    for (let i = 0; i < a.length; i += 1) {
      if (a[i] !== b[i]) { diff += 1; if (diff > 1) return false }
    }
    return diff === 1
  }
  let i = 0
  let j = 0
  let skipped = false
  while (i < b.length && j < a.length) {
    if (b[i] === a[j]) { i += 1; j += 1 } else if (skipped) return false; else { skipped = true; j += 1 }
  }
  return true
}

/**
 * Devolve o nome canónico do género: junta variações ("Rep", "rap", "REP")
 * num único rótulo ("Rap"). Quando não há equivalente no dicionário, devolve
 * o valor original sem espaços extra.
 */
export function canonicalGenre(value: string | null | undefined): string | null {
  const raw = (value ?? '').trim()
  if (!raw) return null
  const key = genreKey(raw)
  if (!key) return raw
  const direct = GENRE_ALIASES[key]
  if (direct) return direct
  if (key.length >= 3) {
    for (const [alias, canonical] of Object.entries(GENRE_ALIASES)) {
      if (alias.length < 3) continue
      if (withinOneEdit(key, alias)) return canonical
    }
  }
  return raw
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
