'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { Check, Disc3, Loader2, Pause, Play, RotateCcw, Save, Sparkles, Timer, X } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { formatDuration, SUGGESTED_GENRES, type Track } from '@/lib/tracks'

type Feedback = { kind: 'ok' | 'error'; message: string } | null

function stampFormat(seconds: number): string {
  const total = Math.max(0, seconds)
  const minutes = Math.floor(total / 60)
  const rest = total - minutes * 60
  return `${String(minutes).padStart(2, '0')}:${rest.toFixed(2).padStart(5, '0')}`
}

/** Remove timestamps LRC existentes para permitir sincronizar de novo do zero. */
function stripStamps(text: string): string {
  return text.replace(/^\s*\[[^\]]*\]\s*/gm, '')
}

/** Sincronizador LRC grátis, dentro do CenaMoz: ouça a faixa e marque cada linha no ritmo. */
function LrcSyncTool({ track, text, onApply }: { track: Track; text: string; onApply: (lrc: string) => void }) {
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const [playing, setPlaying] = useState(false)
  const [time, setTime] = useState(0)
  const [total, setTotal] = useState(track.duration ?? 0)
  const [stamps, setStamps] = useState<number[]>([])
  const [generated, setGenerated] = useState(false)

  const lines = useMemo(() => stripStamps(text).split(/\r?\n/).map(line => line.trim()).filter(line => line.length > 0), [text])

  // O texto mudou (ex.: letra importada do LRCLIB): limpa marcações antigas.
  useEffect(() => { setStamps([]); setGenerated(false) }, [text])

  const toggle = () => {
    const audio = audioRef.current
    if (!audio) return
    if (audio.paused) audio.play().catch(() => {})
    else audio.pause()
  }

  const stamp = () => {
    const audio = audioRef.current
    if (!audio) return
    setStamps(list => (list.length < lines.length ? [...list, audio.currentTime] : list))
  }

  const generate = () => {
    onApply(lines.map((line, index) => (stamps[index] != null ? `[${stampFormat(stamps[index])}]${line}` : line)).join('\n'))
    setGenerated(true)
  }

  const done = lines.length > 0 && stamps.length >= lines.length
  const nextLine = Math.min(stamps.length + 1, Math.max(lines.length, 1))

  return (
    <div className="lrc-tool">
      <p className="admin-hint"><Disc3 size={13} /> Grátis e dentro do CenaMoz: ouça a faixa e clique “Marcar” no início de cada linha — os timestamps LRC são criados automaticamente.</p>
      <audio ref={audioRef} src={track.audio_url} preload="metadata" onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onTimeUpdate={event => setTime(event.currentTarget.currentTime)} onLoadedMetadata={event => setTotal(event.currentTarget.duration || track.duration || 0)} />
      <div className="lrc-player">
        <button className="primary-button" type="button" onClick={toggle}>{playing ? <Pause size={14} /> : <Play size={14} />}{playing ? 'Pausar' : 'Ouvir'}</button>
        <span className="lrc-time">{stampFormat(time)} / {formatDuration(total || track.duration)}</span>
        <button className="ghost-button" type="button" onClick={stamp} disabled={done || lines.length === 0}><Timer size={14} /> Marcar linha {nextLine}/{lines.length || 1}</button>
        <button className="ghost-button" type="button" onClick={() => setStamps([])}><RotateCcw size={14} /> Recomeçar</button>
        <button className="primary-button" type="button" onClick={generate} disabled={stamps.length === 0}><Save size={14} /> Gerar LRC</button>
      </div>
      {lines.length === 0
        ? <p className="admin-hint">Escreva o texto da letra no campo acima (uma linha por verso) para poder sincronizar.</p>
        : (
            <ol className="lrc-lines">
              {lines.map((line, index) => (
                <li key={`${index}-${line}`} className={index === stamps.length ? 'is-next' : index < stamps.length ? 'is-done' : ''}>
                  <span className="lrc-stamp">{stamps[index] != null ? `[${stampFormat(stamps[index])}]` : '--:--.--'}</span>
                  <span>{line}</span>
                </li>
              ))}
            </ol>
          )}
      {generated && <p className="feedback ok"><Check size={15} /> LRC colocado no campo “Letra”. Ajuste se quiser e guarde no fim.</p>}
    </div>
  )
}

/** Diálogo de edição da faixa: metadados, letra, importação do LRCLIB e sincronizador LRC. */
export function TrackEditDialog({ track, onClose, onSaved }: { track: Track; onClose: () => void; onSaved: (message: string) => void }) {
  const [title, setTitle] = useState(track.title)
  const [artist, setArtist] = useState(track.artist ?? '')
  const [genre, setGenre] = useState(track.genre ?? '')
  const [lyrics, setLyrics] = useState(track.lyrics ?? '')
  const [suno, setSuno] = useState(track.suno_prompt ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [lrclibBusy, setLrclibBusy] = useState(false)
  const [lrclibMsg, setLrclibMsg] = useState<Feedback>(null)

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose() }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose])

  const fetchLrclib = async () => {
    setLrclibBusy(true)
    setLrclibMsg(null)
    try {
      const params = new URLSearchParams({ title: title.trim() || track.title })
      const artistName = artist.trim()
      if (artistName) params.set('artist', artistName)
      if (track.duration && track.duration > 0) params.set('duration', String(track.duration))
      const response = await fetch(`/api/lyrics?${params.toString()}`)
      const data = await response.json()
      const text = typeof data.synced === 'string' && data.synced.trim() ? data.synced : (typeof data.plain === 'string' && data.plain.trim() ? data.plain : null)
      if (!text) {
        setLrclibMsg({ kind: 'error', message: 'Nada encontrado no LRCLIB para esta faixa — escreva a letra abaixo e use o sincronizador.' })
        return
      }
      setLyrics(text)
      setLrclibMsg({ kind: 'ok', message: data.synced ? 'Letra sincronizada (LRC) importada do LRCLIB — confira os tempos e guarde.' : 'Letra simples importada do LRCLIB — use o sincronizador abaixo se quiser timestamps.' })
    } catch {
      setLrclibMsg({ kind: 'error', message: 'Não foi possível falar com o LRCLIB agora — tente de novo.' })
    } finally {
      setLrclibBusy(false)
    }
  }

  const save = async (event: React.FormEvent) => {
    event.preventDefault()
    setBusy(true)
    setError('')
    const { error: updateError } = await supabase.from('tracks').update({
      title: title.trim() || track.title,
      artist: artist.trim() || null,
      genre: genre.trim() || null,
      lyrics: lyrics.trim() || null,
      suno_prompt: suno.trim() || null,
    }).eq('id', track.id)
    setBusy(false)
    if (updateError) { setError(updateError.message); return }
    onSaved(`“${title.trim() || track.title}” atualizada com sucesso.`)
  }

  return (
    <div className="admin-modal-backdrop" onClick={onClose}>
      <div className="admin-modal" role="dialog" aria-modal="true" aria-label={`Editar ${track.title}`} onClick={event => event.stopPropagation()}>
        <div className="admin-modal-head">
          <h2>Editar faixa</h2>
          <button className="delete-button" onClick={onClose} aria-label="Fechar edição"><X size={15} /></button>
        </div>
        <form className="upload-form" onSubmit={save}>
          <div className="form-grid">
            <label className="field"><span>Título</span><input className="input" value={title} onChange={event => setTitle(event.target.value)} /></label>
            <label className="field"><span>Artista / criador</span><input className="input" value={artist} onChange={event => setArtist(event.target.value)} /></label>
            <label className="field"><span>Gênero</span><input className="input" value={genre} onChange={event => setGenre(event.target.value)} list="edit-genres" /><datalist id="edit-genres">{SUGGESTED_GENRES.map(name => <option key={name} value={name} />)}</datalist></label>
          </div>
          <label className="field"><span>Letra — LRC ou texto simples <small>([mm:ss.xx] sincroniza; INTRO/VERSO/CORO viram secções)</small></span>
            <textarea className="input" value={lyrics} onChange={event => setLyrics(event.target.value)} rows={9} placeholder={'[00:12.50]Primeiro verso...\nou texto simples com INTRO, VERSO, CORO...'} />
          </label>
          <div className="lrc-player">
            <button className="ghost-button" type="button" onClick={fetchLrclib} disabled={lrclibBusy}>{lrclibBusy ? <Loader2 size={14} className="spin" /> : <Sparkles size={14} />} Buscar letra no LRCLIB</button>
          </div>
          {lrclibMsg && <p className={lrclibMsg.kind === 'ok' ? 'feedback ok' : 'feedback error'}>{lrclibMsg.kind === 'ok' ? <Check size={15} /> : <X size={15} />} {lrclibMsg.message}</p>}
          <label className="field"><span>Suno prompt (opcional)</span><textarea className="input" value={suno} onChange={event => setSuno(event.target.value)} rows={3} /></label>
          <LrcSyncTool track={track} text={lyrics} onApply={setLyrics} />
          {error && <p className="feedback error"><X size={15} /> {error}</p>}
          <div className="login-actions">
            <button className="primary-button" type="submit" disabled={busy}>{busy ? <Loader2 size={15} className="spin" /> : <Save size={15} />}Guardar alterações</button>
            <button className="ghost-button" type="button" onClick={onClose}>Cancelar</button>
          </div>
        </form>
      </div>
    </div>
  )
}
