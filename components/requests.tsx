'use client'

import { useCallback, useEffect, useState } from 'react'
import { AlertCircle, Check, Music2, Send } from 'lucide-react'
import { supabase, supabaseConfigured } from '@/lib/supabase'

type MusicRequest = {
  id: string
  title: string
  artist: string | null
  requested_by: string | null
  status: string
  created_at: string
}

const STATUS: Record<string, { label: string; cls: string }> = {
  pendente: { label: 'Na fila', cls: 'req-status' },
  adicionada: { label: 'Já no catálogo', cls: 'req-status is-adicionada' },
  recusada: { label: 'Não entra', cls: 'req-status is-recusada' },
}

function formatWhen(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  return date.toLocaleDateString('pt', { day: 'numeric', month: 'short' })
}

/**
 * "Pedir uma música": quem visita pede faixas para entrar no catálogo e vê
 * os últimos pedidos da cena com o estado de cada um. Grava na tabela
 * music_requests (Supabase); se a tabela ainda não existir neste ambiente,
 * mostra um aviso discreto em vez de quebrar a tela.
 */
export function RequestsSection() {
  const [list, setList] = useState<MusicRequest[]>([])
  const [loaded, setLoaded] = useState(false)
  const [unavailable, setUnavailable] = useState(false)
  const [title, setTitle] = useState('')
  const [artist, setArtist] = useState('')
  const [requestedBy, setRequestedBy] = useState('')
  const [sending, setSending] = useState(false)
  const [done, setDone] = useState(false)
  const [error, setError] = useState('')

  const load = useCallback(() => {
    if (!supabaseConfigured) { setUnavailable(true); setLoaded(true); return }
    supabase.from('music_requests').select('*').order('created_at', { ascending: false }).limit(8)
      .then(({ data, error: fetchError }) => {
        if (fetchError) { setUnavailable(true); setLoaded(true); return }
        setList((data ?? []) as MusicRequest[])
        setUnavailable(false)
        setLoaded(true)
      })
  }, [])

  useEffect(() => { load() }, [load])

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    const clean = title.trim()
    if (!clean || sending) return
    setSending(true)
    setError('')
    setDone(false)
    const { error: insertError } = await supabase.from('music_requests').insert({
      title: clean.slice(0, 120),
      artist: artist.trim().slice(0, 120) || null,
      requested_by: requestedBy.trim().slice(0, 60) || null,
    })
    setSending(false)
    if (insertError) {
      setError('Não foi possível enviar agora. Verifique a ligação e tente de novo.')
      return
    }
    setDone(true)
    setTitle('')
    setArtist('')
    load()
  }

  return (
    <section className="requests" id="pedir-musica" aria-label="Pedir uma música">
      <div className="mini-heading">
        <div>
          <span className="section-kicker">A CENA PEDE, O CENAMOZ ATENDE</span>
          <h2>Pedir uma música</h2>
        </div>
        <Music2 size={20} />
      </div>
      <p className="requests-note">Não encontrou o que procurava? Diga o nome da faixa (e do criador, se souber) e ela entra na fila para ser adicionada ao catálogo.</p>

      {unavailable
        ? <p className="requests-note is-off">O serviço de pedidos ainda não está ativo neste ambiente. Volte em breve.</p>
        : (
            <>
              <form className="requests-form" onSubmit={submit}>
                <input value={title} onChange={event => setTitle(event.target.value)} placeholder="Nome da música (ex.: Marrabenta de hoje)" aria-label="Nome da música que quer pedir" maxLength={120} required />
                <div className="requests-row">
                  <input value={artist} onChange={event => setArtist(event.target.value)} placeholder="Criador / artista (opcional)" aria-label="Criador ou artista da música" maxLength={120} />
                  <input value={requestedBy} onChange={event => setRequestedBy(event.target.value)} placeholder="O seu nome (opcional)" aria-label="O seu nome" maxLength={60} />
                </div>
                <button className="request-send" type="submit" disabled={!title.trim() || sending}>
                  {sending ? 'A enviar...' : done ? (<><Check size={14} /> Pedido enviado!</>) : (<><Send size={14} /> Enviar pedido</>)}
                </button>
                {error && <span className="request-err" role="alert"><AlertCircle size={13} /> {error}</span>}
              </form>

              {loaded && list.length > 0 && (
                <div className="request-list" aria-label="Últimos pedidos da cena">
                  <span className="section-kicker">ÚLTIMOS PEDIDOS DA CENA</span>
                  {list.map(item => {
                    const badge = STATUS[item.status] ?? STATUS.pendente
                    return (
                      <div key={item.id} className="request-row">
                        <span className="request-song">
                          <strong>{item.title}</strong>
                          <small>{[item.artist, item.requested_by ? `pedido por ${item.requested_by}` : '', formatWhen(item.created_at)].filter(Boolean).join(' · ')}</small>
                        </span>
                        <span className={badge.cls}>{badge.label}</span>
                      </div>
                    )
                  })}
                </div>
              )}
            </>
          )}
    </section>
  )
}
