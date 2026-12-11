'use client'

import { useEffect, useMemo, useState } from 'react'
import { ArrowDownRight, AudioLines, Disc3, Heart, ListMusic, Music2, Pause, Play, Radio, RotateCcw, Sparkles } from 'lucide-react'
import { useShell } from './shell-context'
import { usePlayer } from './player-provider'
import { supabase, supabaseConfigured } from '@/lib/supabase'
import { formatDuration, formatPlays, normalizeText, type Track } from '@/lib/tracks'

const FILTERS = ['Tudo', 'Lançamentos', 'Mais ouvidas', 'Criadores', 'Gêneros'] as const
type Filter = (typeof FILTERS)[number]

function TrackCard({ track, list }: { track: Track; list: Track[] }) {
  const { current, playing, playTrack, toggle } = usePlayer()
  const [imgFailed, setImgFailed] = useState(false)
  const isCurrent = current?.id === track.id
  const active = isCurrent && playing

  return (
    <article className={isCurrent ? 'track-card is-current' : 'track-card'}>
      <div className="track-cover">
        {track.cover_url && !imgFailed
          ? <img src={track.cover_url} alt={`Capa de ${track.title}`} loading="lazy" onError={() => setImgFailed(true)} />
          : <img src="/logo-cm.png" alt="" className="cover-fallback" aria-hidden />}
        <button className={active ? 'cover-play is-playing' : 'cover-play'} onClick={() => (isCurrent ? toggle() : playTrack(track, list))} aria-label={active ? `Pausar ${track.title}` : `Tocar ${track.title}`}>
          {active ? <Pause size={18} fill="currentColor" /> : <Play size={18} fill="currentColor" />}
        </button>
      </div>
      <strong className="track-title" title={track.title}>{track.title}</strong>
      <span className="track-artist">{track.artist ?? 'Artista desconhecido'}</span>
      <div className="track-meta">
        {track.genre && <span className="chip">{track.genre}</span>}
        <span className="track-stat"><Radio size={12} /> {formatPlays(track.plays)}</span>
        <span className="track-stat">{formatDuration(track.duration)}</span>
      </div>
    </article>
  )
}

function GroupSection({ label, tracks }: { label: string; tracks: Track[] }) {
  return (
    <section className="group-block">
      <div className="group-head"><h3>{label}</h3><span>{tracks.length} {tracks.length === 1 ? 'faixa' : 'faixas'}</span></div>
      <div className="track-grid">{tracks.map(track => <TrackCard key={track.id} track={track} list={tracks} />)}</div>
    </section>
  )
}

export function Discovery() {
  const { search } = useShell()
  const { favorites, toggleFavorite, playTrack } = usePlayer()
  const [filter, setFilter] = useState<Filter>('Tudo')
  const [tracks, setTracks] = useState<Track[]>([])
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [errorMessage, setErrorMessage] = useState('')

  useEffect(() => {
    if (!supabaseConfigured) {
      setStatus('error')
      setErrorMessage('as variáveis NEXT_PUBLIC_SUPABASE_URL e NEXT_PUBLIC_SUPABASE_ANON_KEY não estão configuradas neste ambiente.')
      return
    }
    let active = true
    supabase.from('tracks').select('*').order('created_at', { ascending: false })
      .then(({ data, error }) => {
        if (!active) return
        if (error) { setStatus('error'); setErrorMessage(error.message); return }
        setTracks((data ?? []) as Track[])
        setStatus('ready')
      })
    return () => { active = false }
  }, [])

  // Busca instantânea: compara em tempo real, sem acentos nem maiúsculas,
  // título + criador + género em simultâneo (o input filtra com onChange).
  const matchesSearch = useMemo(() => {
    const query = normalizeText(search)
    if (!query) return tracks
    return tracks.filter(track => [track.title, track.artist ?? '', track.genre ?? ''].some(field => normalizeText(field).includes(query)))
  }, [tracks, search])

  const isSearching = normalizeText(search).length > 0

  const byCreated = matchesSearch // já vem ordenado por created_at desc do Supabase
  const byPlays = useMemo(() => [...matchesSearch].sort((a, b) => (b.plays ?? 0) - (a.plays ?? 0)), [matchesSearch])

  const groups = useMemo(() => {
    const key = filter === 'Criadores' ? 'artist' : 'genre'
    const map = new Map<string, Track[]>()
    for (const track of matchesSearch) {
      const label = (track[key as 'artist' | 'genre'] ?? '').trim() || (filter === 'Criadores' ? 'Sem artista' : 'Sem gênero')
      const bucket = map.get(label) ?? []
      bucket.push(track)
      map.set(label, bucket)
    }
    return [...map.entries()].sort((a, b) => b[1].length - a[1].length)
  }, [matchesSearch, filter])

  const favoriteTracks = favorites
    .map(id => tracks.find(track => track.id === id))
    .filter((track): track is Track => Boolean(track))

  // Atalho de player: arranca uma faixa aleatória com o catálogo inteiro como fila.
  const playFromHero = () => {
    if (tracks.length === 0) return
    const start = Math.floor(Math.random() * tracks.length)
    playTrack(tracks[start], tracks)
  }

  const listView = filter === 'Tudo' ? byCreated : filter === 'Lançamentos' ? byCreated : byPlays
  const groupedView = filter === 'Criadores' || filter === 'Gêneros'
  const noResults = isSearching && matchesSearch.length === 0

  return <div className="discovery">
    <div className="welcome"><div><span className="eyebrow"><span className="status-dot" /> A TUA MÚSICA, O TEU ESPAÇO</span><h1>Bem-vindo à sua cena<span>.</span></h1><p>Descubra, ouça e sinta o som que é nosso.</p></div><div className="welcome-date">{status === 'ready' && tracks.length > 0 ? `${tracks.length} FAIXAS NA CENA` : 'MÚSICA SEM FRONTEIRAS'} <AudioLines size={18} /></div></div>
    <section className="hero" aria-labelledby="hero-title"><div className="hero-copy"><span className="hero-label"><span /> SOM ORIGINAL, SEMPRE</span><h2 id="hero-title">A nossa música.<br /><em>A nossa história.</em></h2><p>Um lugar para guardar as ideias, vozes e sons que nos conectam.</p><button className="hero-button" onClick={playFromHero} disabled={status !== 'ready' || tracks.length === 0}>{status === 'ready' && tracks.length > 0 ? 'Ouvir agora' : 'A sintonizar a cena'} <Play size={16} fill="currentColor" /></button></div><div className="hero-index"><span>{status === 'ready' && tracks.length > 0 ? 'FEITO PARA OUVIR AGORA' : 'FEITO PARA OUVIR'}</span><AudioLines size={20} /></div></section>
    <section id="descobrir" className="section"><div className="section-head"><div><div className="section-kicker">ENCONTRE O SEU SOM</div><h2>Descubra a sua próxima favorita</h2></div><span className="section-meta">A SUA BIBLIOTECA MUSICAL <ArrowDownRight size={17} /></span></div><div className="filter-row" role="group" aria-label="Filtrar biblioteca">{FILTERS.map(item => <button key={item} className={filter === item ? 'filter active-filter' : 'filter'} onClick={() => setFilter(item)} aria-pressed={filter === item}>{item}</button>)}</div>

      {status === 'error' && (
        <div className="library-empty"><div className="empty-icon"><Disc3 size={27} /></div><div><h3>Não foi possível carregar o catálogo</h3><p>Erro do Supabase: {errorMessage}. Verifique a sua ligação e as políticas do SQL (supabase-schema.sql).</p></div><button className="ghost-button" onClick={() => window.location.reload()}>Tentar novamente <RotateCcw size={14} /></button></div>
      )}

      {status === 'loading' && (
        <div className="library-empty"><span className="loading-logo"><img src="/logo-cm.png" alt="" /></span><div><h3>Sintonizando a cena...</h3><p>A carregar o catálogo do Supabase.</p></div></div>
      )}

      {status === 'ready' && tracks.length === 0 && (
        <div className="library-empty" id="biblioteca"><div className="empty-icon"><Disc3 size={27} /></div><div><h3>A sua biblioteca começa aqui</h3><p>As suas músicas vão aparecer aqui assim que o catálogo estiver conectado.</p></div></div>
      )}

      {status === 'ready' && tracks.length > 0 && noResults && (
        <div className="library-empty" id="biblioteca"><div className="empty-icon"><Disc3 size={27} /></div><div><h3>Nenhum resultado para “{search.trim()}”</h3><p>Procure pelo título, criador ou gênero — sem se preocupar com acentos ou maiúsculas.</p></div></div>
      )}

      {status === 'ready' && tracks.length > 0 && !noResults && (
        groupedView ? (
          groups.length > 0
            ? groups.map(([label, list]) => <GroupSection key={label} label={label} tracks={list} />)
            : <div className="library-empty" id="biblioteca"><div className="empty-icon"><Disc3 size={27} /></div><div><h3>Nada por aqui</h3><p>Escolha outro filtro ou limpe a busca para ver todo o catálogo.</p></div></div>
        ) : (
          <div className="track-grid" id="biblioteca">{listView.map(track => <TrackCard key={track.id} track={track} list={listView} />)}</div>
        )
      )}
    </section>
    <div className="bottom-grid">
      <section className="mini-section" id="favoritas">
        <div className="mini-heading"><div><span className="section-kicker">GUARDE PARA DEPOIS</span><h2>Suas favoritas</h2></div><Heart size={20} /></div>
        {favoriteTracks.length > 0 ? (
          <div className="fav-list">
            {favoriteTracks.map(track => (
              <div key={track.id} className="fav-row">
                <span className="mini-icon"><Music2 size={16} /></span>
                <div className="fav-info"><strong>{track.title}</strong><p>{track.artist ?? 'Artista desconhecido'} · {formatDuration(track.duration)}</p></div>
                <button className="fav-play" onClick={() => playTrack(track, favoriteTracks)} aria-label={`Tocar ${track.title}`}><Play size={14} fill="currentColor" /></button>
                <button className="fav-heart" onClick={() => toggleFavorite(track.id)} aria-label={`Remover ${track.title} dos favoritos`}><Heart size={15} fill="currentColor" /></button>
              </div>
            ))}
          </div>
        ) : (
          <div className="mini-empty"><div className="mini-icon"><Heart size={18} /></div><div><strong>As que tocam diferente.</strong><p>Toque no coração de uma faixa para guardá-la aqui.</p></div></div>
        )}
      </section>
      <section className="mini-section" id="playlists"><div className="mini-heading"><div><span className="section-kicker">A SUA VIBE, A SUA ESCOLHA</span><h2>Suas playlists</h2></div><ListMusic size={20} /></div><div className="mini-empty"><div className="mini-icon"><Music2 size={18} /></div><div><strong>Uma playlist para cada momento.</strong><p>Organize seus sons quando a biblioteca estiver pronta.</p></div></div></section>
    </div>
    <div className="footnote"><span><Sparkles size={15} /> CRIADO PARA A NOSSA CENA</span><span>CenaMoz Music · Onde o som encontra casa.</span></div>
  </div>
}
