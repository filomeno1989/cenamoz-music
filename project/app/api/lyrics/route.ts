import { NextRequest, NextResponse } from 'next/server'

/** Proxy gratuito para o LRCLIB (https://lrclib.net) — base aberta de letras
 *  sincronizadas, sem chave de API. Escolhe o resultado com a duração mais
 *  próxima da faixa e prefere letra sincronizada (LRC) sobre texto simples. */

type LrcLibItem = {
  id: number
  trackName: string
  artistName: string
  duration: number | null
  instrumental: boolean
  plainLyrics: string | null
  syncedLyrics: string | null
}

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url)
  const title = (searchParams.get('title') ?? '').trim()
  const artist = (searchParams.get('artist') ?? '').trim()
  const duration = Number(searchParams.get('duration') ?? '0')
  if (!title) return NextResponse.json({ error: 'Parâmetro "title" é obrigatório.' }, { status: 400 })

  const query = new URLSearchParams({ track_name: title })
  if (artist) query.set('artist_name', artist)

  try {
    const response = await fetch(`https://lrclib.net/api/search?${query.toString()}`, {
      headers: { 'User-Agent': 'CenaMozMusic/1.0 (+https://cenamoz-music.vercel.app)' },
      next: { revalidate: 86_400 },
    })
    if (!response.ok) return NextResponse.json({ synced: null, plain: null })
    const items = (await response.json()) as LrcLibItem[]
    const usable = items.filter(item => !item.instrumental
      && ((item.syncedLyrics ?? '').trim().length > 0 || (item.plainLyrics ?? '').trim().length > 0))

    const closest = (list: LrcLibItem[]): LrcLibItem | null => {
      if (list.length === 0) return null
      if (!Number.isFinite(duration) || duration <= 0) return list[0]
      return [...list].sort((a, b) => Math.abs((a.duration ?? 0) - duration) - Math.abs((b.duration ?? 0) - duration))[0]
    }

    const withSync = usable.filter(item => (item.syncedLyrics ?? '').trim().length > 0)
    const synced = closest(withSync)
    if (synced?.syncedLyrics?.trim()) {
      return NextResponse.json({ synced: synced.syncedLyrics, plain: null, trackName: synced.trackName, artistName: synced.artistName })
    }
    const plain = closest(usable)
    return NextResponse.json({ synced: null, plain: plain?.plainLyrics?.trim() ?? null, trackName: plain?.trackName ?? null, artistName: plain?.artistName ?? null })
  } catch {
    // LRCLIB indisponível: resposta vazia — a UI mostra o estado "sem letra".
    return NextResponse.json({ synced: null, plain: null })
  }
}
