'use client'

import Link from 'next/link'
import { useCallback, useEffect, useRef, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { ArrowLeft, CheckCircle2, Database, Disc3, Loader2, LockKeyhole, LogOut, Music, Trash2, UploadCloud, XCircle } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { formatDuration, formatDate, formatPlays, SUGGESTED_GENRES, type Track } from '@/lib/tracks'

type Feedback = { kind: 'ok' | 'error'; message: string } | null

/** Envia um ficheiro para o R2 via /api/upload com barra de progresso (XHR). */
function uploadFile(file: File, kind: 'audio' | 'cover', token: string, onProgress: (percent: number) => void): Promise<{ key: string; url: string }> {
  return new Promise((resolve, reject) => {
    const form = new FormData()
    form.append('file', file)
    form.append('kind', kind)
    const xhr = new XMLHttpRequest()
    xhr.open('POST', '/api/upload')
    xhr.setRequestHeader('Authorization', `Bearer ${token}`)
    xhr.upload.addEventListener('progress', event => {
      if (event.lengthComputable) onProgress(Math.round((event.loaded / event.total) * 100))
    })
    xhr.addEventListener('load', () => {
      try {
        const body = JSON.parse(xhr.responseText)
        if (xhr.status >= 200 && xhr.status < 300) resolve(body)
        else reject(new Error(body.error ?? `Falha no upload (HTTP ${xhr.status}).`))
      } catch {
        reject(new Error(`Falha no upload (HTTP ${xhr.status}).`))
      }
    })
    xhr.addEventListener('error', () => reject(new Error('Erro de rede durante o upload.')))
    xhr.send(form)
  })
}

function keyFromUrl(url: string | null | undefined): string | null {
  if (!url) return null
  try { return new URL(url).pathname.replace(/^\//, '') || null } catch { return null }
}

export default function AdminPage() {
  const [session, setSession] = useState<Session | null>(null)
  const [checking, setChecking] = useState(true)
  const [mode, setMode] = useState<'login' | 'signup'>('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [authBusy, setAuthBusy] = useState(false)
  const [authError, setAuthError] = useState('')
  const [authNotice, setAuthNotice] = useState('')

  // Formulário de upload
  const [title, setTitle] = useState('')
  const [artist, setArtist] = useState('')
  const [genre, setGenre] = useState('')
  const [audioFile, setAudioFile] = useState<File | null>(null)
  const [coverFile, setCoverFile] = useState<File | null>(null)
  const [durationSec, setDurationSec] = useState<number | null>(null)
  const [durationHint, setDurationHint] = useState('')
  const [audioPercent, setAudioPercent] = useState<number | null>(null)
  const [coverPercent, setCoverPercent] = useState<number | null>(null)
  const [saving, setSaving] = useState(false)
  const [feedback, setFeedback] = useState<Feedback>(null)

  // Catálogo
  const [tracks, setTracks] = useState<Track[]>([])
  const [catalogBusy, setCatalogBusy] = useState(false)

  useEffect(() => {
    const { data: subscription } = supabase.auth.onAuthStateChange((_event, newSession) => {
      setSession(newSession)
      setChecking(false)
    })
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session)
      setChecking(false)
    })
    return () => subscription.subscription.unsubscribe()
  }, [])

  const loadCatalog = useCallback(async () => {
    setCatalogBusy(true)
    const { data, error } = await supabase.from('tracks').select('*').order('created_at', { ascending: false })
    if (!error) setTracks((data ?? []) as Track[])
    setCatalogBusy(false)
  }, [])

  useEffect(() => {
    if (session) loadCatalog()
  }, [session, loadCatalog])

  const handleAuth = async (event: React.FormEvent) => {
    event.preventDefault()
    setAuthBusy(true)
    setAuthError('')
    setAuthNotice('')
    const { error, data } = mode === 'login'
      ? await supabase.auth.signInWithPassword({ email, password })
      : await supabase.auth.signUp({ email, password })
    setAuthBusy(false)
    if (error) { setAuthError(error.message); return }
    if (mode === 'signup') {
      if (data.session) { setSession(data.session); return }
      setAuthNotice('Conta criada! Confirme o e-mail na sua caixa de entrada antes de entrar.')
      setMode('login')
    }
  }

  const handleLogout = async () => {
    await supabase.auth.signOut()
    setSession(null)
  }

  const pickAudio = (file: File | null) => {
    setAudioFile(file)
    setDurationSec(null)
    setDurationHint('')
    if (!file) return
    const objectUrl = URL.createObjectURL(file)
    const probe = new Audio()
    probe.preload = 'metadata'
    probe.addEventListener('loadedmetadata', () => {
      if (Number.isFinite(probe.duration)) setDurationSec(Math.round(probe.duration))
      URL.revokeObjectURL(objectUrl)
    })
    probe.addEventListener('error', () => setDurationHint('Não foi possível ler a duração; fica como --:-- até tocar.'))
    probe.src = objectUrl
  }

  const handleUpload = async (event: React.FormEvent) => {
    event.preventDefault()
    setFeedback(null)
    if (!audioFile) { setFeedback({ kind: 'error', message: 'Escolha o ficheiro de áudio antes de publicar.' }); return }
    if (!title.trim()) { setFeedback({ kind: 'error', message: 'Dê um título à faixa.' }); return }
    const token = (await supabase.auth.getSession()).data.session?.access_token
    if (!token) { setFeedback({ kind: 'error', message: 'Sessão expirada. Entre novamente.' }); return }

    setSaving(true)
    try {
      setAudioPercent(0)
      const audio = await uploadFile(audioFile, 'audio', token, setAudioPercent)
      let coverUrl: string | null = null
      if (coverFile) {
        setCoverPercent(0)
        const cover = await uploadFile(coverFile, 'cover', token, setCoverPercent)
        coverUrl = cover.url
      }
      const { error: insertError } = await supabase.from('tracks').insert({
        title: title.trim(),
        artist: artist.trim() || null,
        genre: genre.trim() || null,
        duration: durationSec,
        audio_url: audio.url,
        cover_url: coverUrl,
      })
      if (insertError) throw new Error(`Faixa enviada para o R2, mas o catálogo recusou o registo: ${insertError.message}`)
      setFeedback({ kind: 'ok', message: `“${title.trim()}” está na cena! Publicada com sucesso.` })
      setTitle(''); setArtist(''); setGenre(''); setAudioFile(null); setCoverFile(null)
      setDurationSec(null); setAudioPercent(null); setCoverPercent(null)
      await loadCatalog()
    } catch (error) {
      setFeedback({ kind: 'error', message: error instanceof Error ? error.message : 'Falha inesperada no envio.' })
    } finally {
      setSaving(false)
      setAudioPercent(null)
      setCoverPercent(null)
    }
  }

  const handleDelete = async (track: Track) => {
    if (!confirm(`Remover “${track.title}” do catálogo? O ficheiro de áudio também será apagado do R2.`)) return
    const token = (await supabase.auth.getSession()).data.session?.access_token
    if (!token) { setFeedback({ kind: 'error', message: 'Sessão expirada. Entre novamente.' }); return }
    setFeedback(null)
    // 1. apaga objetos do R2 (áudio + capa), tolerando falha parcial
    for (const url of [track.audio_url, track.cover_url]) {
      const key = keyFromUrl(url)
      if (key) await fetch(`/api/upload?key=${encodeURIComponent(key)}`, { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } }).catch(() => {})
    }
    // 2. apaga o registo do catálogo
    const { error } = await supabase.from('tracks').delete().eq('id', track.id)
    if (error) { setFeedback({ kind: 'error', message: `Não foi possível remover o registo: ${error.message}` }); return }
    setFeedback({ kind: 'ok', message: `“${track.title}” foi removida.` })
    await loadCatalog()
  }

  const artists = [...new Set(tracks.map(track => track.artist).filter((value): value is string => Boolean(value)))]

  if (checking) {
    return <div className="admin-page"><span className="eyebrow"><span className="status-dot" /> ÁREA ADMINISTRATIVA</span><h1>O seu espaço criativo<span>.</span></h1><p className="admin-intro"><Loader2 size={16} className="spin" /> A verificar a sessão...</p></div>
  }

  if (!session) {
    return (
      <div className="admin-page">
        <Link href="/" className="back-link"><ArrowLeft size={16} /> Voltar para a biblioteca</Link>
        <span className="eyebrow"><span className="status-dot" /> ÁREA ADMINISTRATIVA</span>
        <h1>O seu espaço criativo<span>.</span></h1>
        <p className="admin-intro">Entre para gerir o catálogo e enviar faixas para a cena.</p>
        <div className="admin-card">
          <div className="admin-icon"><LockKeyhole size={24} /></div>
          <h2>{mode === 'login' ? 'Entrar na administração' : 'Criar conta de gestor'}</h2>
          <form className="login-form" onSubmit={handleAuth}>
            <label className="field"><span>E-mail</span><input className="input" type="email" required value={email} onChange={event => setEmail(event.target.value)} placeholder="voce@exemplo.com" autoComplete="email" /></label>
            <label className="field"><span>Senha</span><input className="input" type="password" required minLength={6} value={password} onChange={event => setPassword(event.target.value)} placeholder="Mínimo de 6 caracteres" autoComplete={mode === 'login' ? 'current-password' : 'new-password'} /></label>
            {authError && <p className="feedback error"><XCircle size={15} /> {authError}</p>}
            {authNotice && <p className="feedback ok"><CheckCircle2 size={15} /> {authNotice}</p>}
            <div className="login-actions">
              <button className="primary-button" type="submit" disabled={authBusy}>{authBusy ? <Loader2 size={15} className="spin" /> : <LockKeyhole size={15} />}{mode === 'login' ? 'Entrar' : 'Criar conta'}</button>
              <button className="ghost-button" type="button" onClick={() => { setMode(mode === 'login' ? 'signup' : 'login'); setAuthError(''); setAuthNotice('') }}>
                {mode === 'login' ? 'Não tem conta? Criar agora' : 'Já tem conta? Entrar'}
              </button>
            </div>
          </form>
          <p className="admin-hint">As contas são geridas pelo Supabase Auth. No primeiro acesso criado hoje, confirme o e-mail antes de entrar.</p>
        </div>
      </div>
    )
  }

  return (
    <div className="admin-page">
      <Link href="/" className="back-link"><ArrowLeft size={16} /> Voltar para a biblioteca</Link>
      <div className="admin-top">
        <div>
          <span className="eyebrow"><span className="status-dot" /> ÁREA ADMINISTRATIVA</span>
          <h1>O seu espaço criativo<span>.</span></h1>
        </div>
        <button className="ghost-button" onClick={handleLogout}><LogOut size={15} /> Terminar sessão</button>
      </div>
      <p className="admin-intro">Gerencie o catálogo e dê às suas criações um lugar para serem ouvidas.</p>

      <div className="admin-requirements admin-connected">
        <div><Database size={19} /><span><strong>Supabase</strong><small>Autenticação e catálogo</small></span><b className="badge-ok"><CheckCircle2 size={13} /> Conectado</b></div>
        <div><UploadCloud size={19} /><span><strong>Cloudflare R2</strong><small>Áudios e capas</small></span><b className="badge-ok"><CheckCircle2 size={13} /> Configurado</b></div>
      </div>

      <div className="admin-card">
        <div className="admin-icon"><Music size={24} /></div>
        <h2>Publicar nova faixa</h2>
        <form className="upload-form" onSubmit={handleUpload}>
          <div className="form-grid">
            <label className="field"><span>Título *</span><input className="input" value={title} onChange={event => setTitle(event.target.value)} placeholder="Nome da faixa" required /></label>
            <label className="field"><span>Artista / criador</span><input className="input" value={artist} onChange={event => setArtist(event.target.value)} placeholder="Quem fez a faixa" list="admin-artists" /><datalist id="admin-artists">{artists.map(name => <option key={name} value={name} />)}</datalist></label>
            <label className="field"><span>Gênero</span><input className="input" value={genre} onChange={event => setGenre(event.target.value)} placeholder="Ex.: Marrabenta" list="admin-genres" /><datalist id="admin-genres">{SUGGESTED_GENRES.map(name => <option key={name} value={name} />)}</datalist></label>
            <label className="field"><span>Áudio * <small>(mp3, wav, ogg, m4a, flac — até 80 MB)</small></span><input className="file-input" type="file" accept="audio/*,.mp3,.wav,.ogg,.m4a,.aac,.flac,.opus" onChange={event => pickAudio(event.target.files?.[0] ?? null)} /></label>
            <label className="field"><span>Capa <small>(jpg, png, webp — até 10 MB)</small></span><input className="file-input" type="file" accept="image/*" onChange={event => setCoverFile(event.target.files?.[0] ?? null)} /></label>
          </div>
          {durationSec != null && <p className="admin-hint"><Disc3 size={13} /> Duração detectada: {formatDuration(durationSec)}</p>}
          {durationHint && <p className="admin-hint">{durationHint}</p>}
          {audioPercent != null && <div className="upload-progress"><span>Áudio {audioPercent}%</span><div className="progress-hit static"><div className="progress-fill" style={{ width: `${audioPercent}%` }} /></div></div>}
          {coverPercent != null && <div className="upload-progress"><span>Capa {coverPercent}%</span><div className="progress-hit static"><div className="progress-fill" style={{ width: `${coverPercent}%` }} /></div></div>}
          {feedback && <p className={feedback.kind === 'ok' ? 'feedback ok' : 'feedback error'}>{feedback.kind === 'ok' ? <CheckCircle2 size={15} /> : <XCircle size={15} />} {feedback.message}</p>}
          <button className="primary-button" type="submit" disabled={saving}>{saving ? <Loader2 size={15} className="spin" /> : <UploadCloud size={15} />}{saving ? 'A publicar...' : 'Publicar na cena'}</button>
        </form>
      </div>

      <div className="admin-card">
        <div className="admin-icon"><Database size={24} /></div>
        <h2>Catálogo ({tracks.length} {tracks.length === 1 ? 'faixa' : 'faixas'})</h2>
        {tracks.length === 0 ? (
          <p className="admin-hint">Ainda não há faixas. Publique a primeira acima.</p>
        ) : (
          <div className="table-wrap">
            <table className="admin-table">
              <thead><tr><th>Faixa</th><th>Gênero</th><th>Duração</th><th>Reproduções</th><th>Publicada</th><th /></tr></thead>
              <tbody>
                {tracks.map(track => (
                  <tr key={track.id}>
                    <td><div className="track-cell">{track.cover_url ? <img src={track.cover_url} alt="" className="thumb" /> : <span className="thumb thumb-fallback"><Music size={14} /></span>}<div><strong>{track.title}</strong><small>{track.artist ?? 'Sem artista'}</small></div></div></td>
                    <td>{track.genre ?? '—'}</td>
                    <td>{formatDuration(track.duration)}</td>
                    <td>{formatPlays(track.plays)}</td>
                    <td>{formatDate(track.created_at)}</td>
                    <td><button className="delete-button" onClick={() => handleDelete(track)} aria-label={`Remover ${track.title}`}><Trash2 size={15} /></button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {catalogBusy && <p className="admin-hint">A sincronizar o catálogo...</p>}
      </div>
    </div>
  )
}
