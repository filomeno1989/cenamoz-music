'use client'

import Link from 'next/link'
import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowUpRight, AudioLines, Check, Disc3, Heart, ListMusic, Music2, Pause, Play, Plus, Radio, RotateCcw, Search, Sparkles, Trash2, X } from 'lucide-react'
import { useShell } from './shell-context'
import { usePlayer } from './player-provider'
import { useCatalog } from './catalog'
import { usePlaylists } from './playlists'
import { formatDuration, formatPlays, normalizeText, type Track } from '@/lib/tracks'

/* ---------- Cartão compacto (carrosséis do Início) ---------- */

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

/* ---------- Menu "guardar em playlist" ---------- */

function AddToPlaylistButton({ track }: { track: Track }) {
  const { playlists, createPlaylist, addTo } = usePlaylists()
  const [open, setOpen] = useState(false)
  const [name, setName] = useState('')
  const [addedIn, setAddedIn] = useState(false)

  const commit = (playlistId: string) => {
    addTo(playlistId, track.id)
    setAddedIn(true)
    setTimeout(() => { setAddedIn(false); setOpen(false) }, 850)
  }

  return (
    <span className="pl-wrap">
      <button className="row-add" onClick={() => setOpen(value => !value)} aria-label={`Guardar ${track.title} numa playlist`} aria-expanded={open}>
        {open ? <X size={15} /> : <Plus size={15} />}
      </button>
      {open && (
        <>
          <span className="pl-backdrop" onClick={() => setOpen(false)} aria-hidden />
          <span className="pl-menu" role="menu" aria-label={`Guardar ${track.title} numa playlist`}>
            <strong>GUARDAR EM:</strong>
            {playlists.length === 0 && <p>Ainda não há playlists — crie a primeira abaixo.</p>}
            {playlists.map(playlist => {
              const inside = playlist.trackIds.includes(track.id)
              return (
                <button key={playlist.id} role="menuitem" disabled={inside} onClick={() => !inside && commit(playlist.id)}>
                  {inside ? <Check size={13} /> : <ListMusic size={13} />} {playlist.name}
                </button>
              )
            })}
            {addedIn && <span className="pl-added"><Check size={12} /> Guardada!</span>}
            <form onSubmit={event => { event.preventDefault(); if (!name.trim()) return; commit(createPlaylist(name)); setName('') }}>
              <input value={name} onChange={event => setName(event.target.value)} placeholder="Nova playlist..." aria-label="Nome da nova playlist" maxLength={60} />
              <button type="submit" aria-label="Criar playlist e guardar faixa"><Plus size={14} /></button>
            </form>
          </span>
        </>
      )}
    </span>
  )
}

/* ---------- Linha de lista (Buscar, Favoritas, Playlists) ---------- */

function TrackRow({ track, list, extra }: { track: Track; list: Track[]; extra?: React.ReactNode }) {
  const { current, playing, playTrack, toggle, isFavorite, toggleFavorite } = usePlayer()
  const [imgFailed, setImgFailed] = useState(false)
  const isCurrent = current?.id === track.id
  const active = isCurrent && playing
  const favorite = isFavorite(track.id)

  return (
    <div className={isCurrent ? 'track-row is-current' : 'track-row'}>
      <button className="row-art" onClick={() => (isCurrent ? toggle() : playTrack(track, list))} aria-label={active ? `Pausar ${track.title}` : `Tocar ${track.title}`}>
        {track.cover_url && !imgFailed
          ? <img src={track.cover_url} alt="" loading="lazy" onError={() => setImgFailed(true)} />
          : <img src="/logo-cm.png" alt="" className="row-art-fallback" aria-hidden />}
        <span className={active ? 'row-art-play is-playing' : 'row-art-play'} aria-hidden>{active ? <Pause size={15} fill="currentColor" /> : <Play size={15} fill="currentColor" />}</span>
      </button>
      <div className="row-info">
        <strong>{track.title}</strong>
        <span>{track.artist ?? 'Artista desconhecido'}{track.genre ? ` · ${track.genre}` : ''}</span>
      </div>
      <span className="row-stat"><Radio size={12} /> {formatPlays(track.plays)}</span>
      <span className="row-duration">{formatDuration(track.duration)}</span>
      <div className="row-actions">
        {extra}
        <AddToPlaylistButton track={track} />
        <button className={favorite ? 'row-heart is-fav' : 'row-heart'} onClick={() => toggleFavorite(track.id)} aria-label={favorite ? `Remover ${track.title} dos favoritos` : `Guardar ${track.title} nas favoritas`} aria-pressed={favorite}>
          <Heart size={16} fill={favorite ? 'currentColor' : 'none'} />
        </button>
      </div>
    </div>
  )
}

/* ---------- Carrossel horizontal ---------- */

function CarouselRow({ title, tracks }: { title: string; tracks: Track[] }) {
  if (tracks.length === 0) return null
  return (
    <section className="carousel-block">
      <div className="carousel-head"><h3>{title}</h3><span>{tracks.length} {tracks.length === 1 ? 'faixa' : 'faixas'}</span></div>
      <div className="carousel">{tracks.map(track => <TrackCard key={track.id} track={track} list={tracks} />)}</div>
    </section>
  )
}

/* ---------- Estados partilhados do catálogo ---------- */

function CatalogStates({ note }: { note?: string }) {
  const { status, errorMessage, tracks, reload } = useCatalog()
  if (status === 'error') {
    return (
      <div className="library-empty"><div className="empty-icon"><Disc3 size={27} /></div><div><h3>Não foi possível carregar o catálogo</h3><p>Erro do Supabase: {errorMessage}. Verifique a sua ligação e as políticas do SQL (supabase-schema.sql).</p></div><button className="ghost-button" onClick={reload}><RotateCcw size={14} /> Tentar novamente</button></div>
    )
  }
  if (status === 'loading') {
    return <div className="library-empty"><span className="loading-logo"><img src="/logo-cm.png" alt="" /></span><div><h3>Sintonizando a cena...</h3><p>A carregar o catálogo do Supabase.</p></div></div>
  }
  if (tracks.length === 0) {
    return (
      <div className="library-empty"><div className="empty-icon"><Disc3 size={27} /></div><div><h3>A cena começa aqui</h3><p>{note ?? 'As suas músicas vão aparecer aqui assim que o catálogo estiver conectado.'}</p></div><Link href="/admin" className="ghost-button">Abrir painel <ArrowUpRight size={14} /></Link></div>
    )
  }
  return null
}

/* ---------- Ecrã INÍCIO: destaque + carrosséis por secção ---------- */

export function HomeScreen() {
  const { tracks, status } = useCatalog()
  const { playTrack } = usePlayer()

  const byPlays = useMemo(() => [...tracks].sort((a, b) => (b.plays ?? 0) - (a.plays ?? 0)), [tracks])
  const recents = useMemo(() => [...tracks].sort((a, b) => (b.created_at ?? '').localeCompare(a.created_at ?? '')), [tracks])
  const genreRows = useMemo(() => {
    const map = new Map<string, Track[]>()
    for (const track of tracks) {
      const genre = (track.genre ?? '').trim()
      if (!genre) continue
      const bucket = map.get(genre) ?? []
      bucket.push(track)
      map.set(genre, bucket)
    }
    return [...map.entries()].sort((a, b) => b[1].length - a[1].length).slice(0, 6)
  }, [tracks])

  const playFromHero = () => {
    if (tracks.length === 0) return
    playTrack(tracks[Math.floor(Math.random() * tracks.length)], tracks)
  }

  return (
    <div className="discovery">
      <div className="welcome"><div><span className="eyebrow"><span className="status-dot" /> A TUA MÚSICA, O TEU ESPAÇO</span><h1>Bem-vindo à sua cena<span>.</span></h1><p>Descubra, ouça e sinta o som que é nosso.</p></div><div className="welcome-date">{status === 'ready' && tracks.length > 0 ? `${tracks.length} FAIXAS NA CENA` : 'MÚSICA SEM FRONTEIRAS'} <AudioLines size={18} /></div></div>
      <section className="hero" aria-labelledby="hero-title"><div className="hero-copy"><span className="hero-label"><span /> SOM ORIGINAL, SEMPRE</span><h2 id="hero-title">A nossa música.<br /><em>A nossa história.</em></h2><p>Um lugar para guardar as ideias, vozes e sons que nos conectam.</p><button className="hero-button" onClick={playFromHero} disabled={status !== 'ready' || tracks.length === 0}>{status === 'ready' && tracks.length > 0 ? 'Ouvir algo da cena' : 'A sintonizar a cena'} <Play size={16} fill="currentColor" /></button></div><div className="hero-index"><span>{status === 'ready' && tracks.length > 0 ? 'FEITO PARA OUVIR AGORA' : 'FEITO PARA OUVIR'}</span><AudioLines size={20} /></div></section>

      <CatalogStates />

      {status === 'ready' && tracks.length > 0 && (
        <>
          <CarouselRow title="A dar que falar" tracks={byPlays.slice(0, 14)} />
          <CarouselRow title="Chegadas novas" tracks={recents.slice(0, 14)} />
          {genreRows.map(([genre, list]) => <CarouselRow key={genre} title={genre} tracks={list.slice(0, 14)} />)}
        </>
      )}

      <div className="footnote"><span><Sparkles size={15} /> CRIADO PARA A NOSSA CENA</span><span>CenaMoz Music · Onde o som encontra casa.</span></div>
    </div>
  )
}

/* ---------- Ecrã BUSCAR: pesquisa instantânea + géneros ---------- */

export function SearchScreen() {
  const { tracks, status } = useCatalog()
  const [query, setQuery] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => { inputRef.current?.focus({ preventScroll: true }) }, [])

  const matches = useMemo(() => {
    const needle = normalizeText(query)
    if (!needle) return tracks
    return tracks.filter(track => [track.title, track.artist ?? '', track.genre ?? ''].some(field => normalizeText(field).includes(needle)))
  }, [tracks, query])

  const genreTiles = useMemo(() => {
    const map = new Map<string, number>()
    for (const track of tracks) {
      const genre = (track.genre ?? '').trim()
      if (!genre) continue
      map.set(genre, (map.get(genre) ?? 0) + 1)
    }
    return [...map.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8)
  }, [tracks])

  const searching = query.trim().length > 0
  const noResults = searching && status === 'ready' && matches.length === 0

  return (
    <div className="discovery">
      <div className="welcome"><div><span className="eyebrow"><span className="status-dot" /> ENCONTRE O SEU SOM</span><h1>Buscar<span>.</span></h1><p>Procure por título, criador ou género — sem se preocupar com acentos ou maiúsculas.</p></div></div>

      <label className="search-box search-hero">
        <Search size={18} />
        <span className="sr-only">Buscar por música ou criador</span>
        <input ref={inputRef} value={query} onChange={event => setQuery(event.target.value)} placeholder="Música, criador ou género..." autoComplete="off" enterKeyHint="search" />
        {query && <button className="search-clear" onClick={() => setQuery('')} aria-label="Limpar busca"><X size={15} /></button>}
      </label>

      <CatalogStates />

      {status === 'ready' && tracks.length > 0 && !searching && genreTiles.length > 0 && (
        <section className="section"><div className="section-head"><div><div className="section-kicker">EXPLORE POR GÉNERO</div><h2>O som da nossa terra</h2></div></div>
          <div className="genre-grid">{genreTiles.map(([genre, count]) => <button key={genre} className="genre-tile" onClick={() => setQuery(genre)}><strong>{genre}</strong><span>{count} {count === 1 ? 'faixa' : 'faixas'}</span></button>)}</div>
        </section>
      )}

      {status === 'ready' && tracks.length > 0 && (
        <section className="section">
          <div className="section-head"><div><div className="section-kicker">{searching ? 'RESULTADOS' : 'RECENTES NA CENA'}</div><h2>{searching ? `${matches.length} ${matches.length === 1 ? 'resultado' : 'resultados'} para “${query.trim()}”` : 'As últimas a chegar'}</h2></div></div>
          {noResults
            ? <div className="library-empty"><div className="empty-icon"><Disc3 size={27} /></div><div><h3>Nenhum resultado</h3><p>Tente outro termo — a busca ignora acentos e maiúsculas.</p></div></div>
            : <div className="row-list">{matches.map(track => <TrackRow key={track.id} track={track} list={matches} />)}</div>}
        </section>
      )}
    </div>
  )
}

/* ---------- Ecrã BIBLIOTECA: favoritas + playlists locais ---------- */

export function LibraryScreen() {
  const { tracks, status } = useCatalog()
  const { favorites, toggleFavorite, playTrack } = usePlayer()
  const { playlists, createPlaylist, removeFrom, deletePlaylist } = usePlaylists()
  const [newName, setNewName] = useState('')
  const [openId, setOpenId] = useState<string | null>(null)

  const favoriteTracks = useMemo(() => favorites
    .map(id => tracks.find(track => track.id === id))
    .filter((track): track is Track => Boolean(track)), [favorites, tracks])

  const open = openId ? playlists.find(playlist => playlist.id === openId) ?? null : null
  const openTracks = useMemo(() => (open
    ? open.trackIds.map(id => tracks.find(track => track.id === id)).filter((track): track is Track => Boolean(track))
    : []), [open, tracks])

  const createFromForm = (event: React.FormEvent) => {
    event.preventDefault()
    if (!newName.trim()) return
    createPlaylist(newName)
    setNewName('')
  }

  return (
    <div className="discovery">
      <div className="welcome"><div><span className="eyebrow"><span className="status-dot" /> GUARDADO POR VOCÊ</span><h1>A sua biblioteca<span>.</span></h1><p>Favoritas e playlists que você mesmo organiza — ficam guardadas neste navegador.</p></div></div>

      <CatalogStates note="Publique a primeira faixa e comece a guardar as suas preferidas aqui." />

      {status === 'ready' && tracks.length > 0 && (
        <>
          <section className="mini-section" id="favoritas">
            <div className="mini-heading"><div><span className="section-kicker">GUARDE PARA DEPOIS</span><h2>Músicas favoritas</h2></div><Heart size={20} /></div>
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

          <section className="mini-section" id="playlists">
            <div className="mini-heading"><div><span className="section-kicker">A SUA VIBE, A SUA ESCOLHA</span><h2>Minhas playlists</h2></div><ListMusic size={20} /></div>

            <form className="playlist-create" onSubmit={createFromForm}>
              <input value={newName} onChange={event => setNewName(event.target.value)} placeholder="Nome da nova playlist — ex.: Noite de Marrabenta" aria-label="Nome da nova playlist" maxLength={60} />
              <button className="primary-button" type="submit" disabled={!newName.trim()}><Plus size={14} /> Criar</button>
            </form>

            {playlists.length === 0
              ? <div className="mini-empty"><div className="mini-icon"><ListMusic size={18} /></div><div><strong>Uma playlist para cada momento.</strong><p>Crie acima e guarde faixas pelo botão + em qualquer lista.</p></div></div>
              : (
                  <>
                    <div className="playlist-grid">
                      {playlists.map(playlist => (
                        <div key={playlist.id} className={openId === playlist.id ? 'playlist-card is-open' : 'playlist-card'} onClick={() => setOpenId(openId === playlist.id ? null : playlist.id)} role="button" tabIndex={0} onKeyDown={event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); setOpenId(openId === playlist.id ? null : playlist.id) } }} aria-expanded={openId === playlist.id}>
                          <span className="playlist-icon"><ListMusic size={19} /></span>
                          <span className="playlist-info"><strong>{playlist.name}</strong><small>{playlist.trackIds.length} {playlist.trackIds.length === 1 ? 'faixa' : 'faixas'}</small></span>
                          <span className="row-actions">
                            {playlist.trackIds.length > 0 && (
                              <button className="row-add" aria-label={`Tocar ${playlist.name}`} onClick={event => { event.stopPropagation(); const list = playlist.trackIds.map(id => tracks.find(item => item.id === id)).filter((item): item is Track => Boolean(item)); if (list[0]) playTrack(list[0], list) }}><Play size={14} fill="currentColor" /></button>
                            )}
                            <button className="row-remove" aria-label={`Apagar ${playlist.name}`} onClick={event => { event.stopPropagation(); if (confirm(`Apagar a playlist “${playlist.name}”? As faixas continuam no catálogo.`)) { deletePlaylist(playlist.id); if (openId === playlist.id) setOpenId(null) } }}><Trash2 size={14} /></button>
                          </span>
                        </div>
                      ))}
                    </div>
                    {open && (
                      <div className="pl-detail">
                        <div className="pl-detail-head">
                          <h3>{open.name}</h3>
                          {openTracks.length > 0 && <button className="primary-button" onClick={() => playTrack(openTracks[0], openTracks)}><Play size={14} /> Tocar tudo</button>}
                        </div>
                        {openTracks.length === 0
                          ? <p className="admin-hint">Playlist vazia — guarde faixas pelo botão + nas listas de Buscar ou Início.</p>
                          : (
                              <div className="row-list">
                                {openTracks.map(track => (
                                  <TrackRow key={track.id} track={track} list={openTracks} extra={
                                    <button className="row-remove" onClick={() => removeFrom(open.id, track.id)} aria-label={`Remover ${track.title} da playlist`}><Trash2 size={14} /></button>
                                  } />
                                ))}
                              </div>
                            )}
                      </div>
                    )}
                  </>
                )}
          </section>

          <section className="mini-section admin-link-card">
            <div className="admin-icon"><Music2 size={20} /></div>
            <div className="admin-link-copy"><strong>Painel do criador</strong><p>Envie faixas, edite letras, busque letras no LRCLIB e sincronize LRC — tudo grátis, dentro do CenaMoz.</p></div>
            <Link href="/admin" className="ghost-button">Abrir <ArrowUpRight size={14} /></Link>
          </section>
        </>
      )}

      <div className="footnote"><span><Sparkles size={15} /> CRIADO PARA A NOSSA CENA</span><span>CenaMoz Music · Onde o som encontra casa.</span></div>
    </div>
  )
}
