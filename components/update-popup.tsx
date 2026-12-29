'use client'

import { useCallback, useEffect, useState } from 'react'
import { Bug, Download, Rocket, ShieldCheck, Sparkles, X } from 'lucide-react'

type NoteType = 'novidade' | 'melhoria' | 'seguranca' | 'correcao'

interface ReleaseNotes {
  version: string
  apkVersion: string
  date: string
  downloadUrl: string
  notes: Array<{ type: NoteType; text: string }>
}

interface VersionsFile {
  latest: ReleaseNotes
}

const GROUPS: Array<{ type: NoteType; label: string; icon: React.ReactNode }> = [
  { type: 'novidade', label: 'Novidades', icon: <Rocket size={13} /> },
  { type: 'melhoria', label: 'Melhorias', icon: <Sparkles size={13} /> },
  { type: 'seguranca', label: 'Segurança', icon: <ShieldCheck size={13} /> },
  { type: 'correcao', label: 'Correções', icon: <Bug size={13} /> },
]

const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']

const STORAGE_APK = 'cm_apk_version'
const STORAGE_DISMISSED = 'cm_update_dismissed'

/** Compara versões semânticas: devolve >0 se a primeira for mais recente. */
function compareVersions(a: string, b: string): number {
  const pa = a.split('.').map(part => parseInt(part, 10) || 0)
  const pb = b.split('.').map(part => parseInt(part, 10) || 0)
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const diff = (pa[i] ?? 0) - (pb[i] ?? 0)
    if (diff !== 0) return diff
  }
  return 0
}

function formatDate(iso: string): string {
  const parts = iso.split('-').map(n => parseInt(n, 10))
  if (parts.length !== 3 || parts.some(isNaN)) return iso
  return `${parts[2]} de ${MESES[parts[1] - 1]} de ${parts[0]}`
}

/**
 * Popup de atualização in-app do CenaMoz Music.
 * O APK (TWA) abre o site com o parâmetro ?apk=VERSÃO; aqui comparamos
 * com a versão mais recente em /updates/versions.json e avisamos o ouvinte
 * das novidades (segurança, melhorias, versão) de forma profissional.
 */
export function UpdatePopup() {
  const [info, setInfo] = useState<ReleaseNotes | null>(null)
  const [needsApk, setNeedsApk] = useState(false)

  useEffect(() => {
    let alive = true

    const params = new URLSearchParams(window.location.search)
    const fromUrl = params.get('apk')
    let appVersion = ''
    if (fromUrl) {
      appVersion = fromUrl
      try { localStorage.setItem(STORAGE_APK, fromUrl) } catch {}
      params.delete('apk')
      const query = params.toString()
      // Preserva o estado interno do roteador do Next: replaceState(null) aqui
      // quebra a navegação client-side nas aberturas seguintes.
      window.history.replaceState(window.history.state, '', window.location.pathname + (query ? `?${query}` : '') + window.location.hash)
    } else {
      try { appVersion = localStorage.getItem(STORAGE_APK) ?? '' } catch {}
    }

    if (!appVersion) return

    fetch('/updates/versions.json', { cache: 'no-store' })
      .then(res => (res.ok ? res.json() : null))
      .then((data: VersionsFile | null) => {
        if (!alive || !data || !data.latest) return
        const latest = data.latest
        if (compareVersions(latest.version, appVersion) <= 0) return
        let dismissed = ''
        try { dismissed = localStorage.getItem(STORAGE_DISMISSED) ?? '' } catch {}
        if (dismissed === latest.version) return
        setNeedsApk(compareVersions(latest.apkVersion || latest.version, appVersion) > 0)
        setInfo(latest)
      })
      .catch(() => {})

    return () => { alive = false }
  }, [])

  const dismiss = useCallback(() => {
    if (info) {
      try { localStorage.setItem(STORAGE_DISMISSED, info.version) } catch {}
    }
    setInfo(null)
  }, [info])

  const updateNow = useCallback(() => {
    const url = info?.downloadUrl
    if (!url) return
    // APK 1.4+ tem a ponte nativa: descarrega e instala dentro do próprio app
    // (o DownloadManager mostra o progresso e o instalador abre sozinho).
    // Sem ponte (apks antigos/navegador), mantém o comportamento do navegador.
    const native = window.CenaMozNative
    if (native && typeof native.startAppUpdate === 'function') {
      try { native.startAppUpdate(url) } catch { window.open(url, '_blank') }
    } else {
      window.open(url, '_blank')
    }
    dismiss()
  }, [info, dismiss])

  if (!info) return null

  const nativeUpdateAvailable = typeof window !== 'undefined'
    && !!window.CenaMozNative
    && typeof window.CenaMozNative.startAppUpdate === 'function'

  return (
    <div className="update-overlay" role="dialog" aria-modal="true" aria-label={`Atualização do CenaMoz Music, versão ${info.version}`}>
      <div className="update-card">
        <div className="update-head">
          <img src="/logo-cm.png" alt="" className="update-logo" />
          <div className="update-titles">
            <span className="update-kicker">{needsApk ? 'ATUALIZAÇÃO DISPONÍVEL' : 'NOVIDADES DA VERSÃO'}</span>
            <strong>CenaMoz Music {info.version}</strong>
            <span className="update-date">{formatDate(info.date)}</span>
          </div>
          <button className="update-close" onClick={dismiss} aria-label="Fechar aviso de atualização"><X size={15} /></button>
        </div>
        <div className="update-body">
          {GROUPS.map(group => {
            const items = info.notes.filter(note => note.type === group.type)
            if (items.length === 0) return null
            return (
              <div key={group.type} className="update-group">
                <div className="update-group-head">{group.icon} {group.label}</div>
                <ul>
                  {items.map((note, index) => <li key={index}>{note.text}</li>)}
                </ul>
              </div>
            )
          })}
        </div>
        <div className="update-actions">
          <button className="update-primary" onClick={needsApk ? updateNow : dismiss}>
            {needsApk && <Download size={15} />}
            {needsApk ? 'Atualizar agora' : 'Entendi, continuar'}
          </button>
          <button className="update-ghost" onClick={dismiss}>Mais tarde</button>
        </div>
        {needsApk && <p className="update-hint">{nativeUpdateAvailable ? 'A nova versão descarrega e instala dentro do próprio aplicativo — sem sair para o navegador.' : 'Descarregue o novo APK e abra o ficheiro para instalar.'}</p>}
      </div>
    </div>
  )
}
