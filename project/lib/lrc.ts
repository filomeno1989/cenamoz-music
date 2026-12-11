/** Suporte às letras do ecrã "A Tocar Agora" nos dois formatos:
 *  1. LRC sincronizado — linhas com timestamps [mm:ss.xx] ou [mm:ss];
 *  2. Texto simples — etiquetas de secção (INTRO, VERSO, CORO...) estilizadas. */

import { normalizeText } from './tracks'

export type LrcLine = { time: number; text: string }

// [mm:ss] / [mm:ss.xx] / [mm:ss.xxx] (ponto ou vírgula nos décimos)
const LRC_TIME_TAG = /\[(\d{1,2}):(\d{2})(?:[.,:](\d{1,3}))?\]/g
const LRC_META_TAG = /^\[(ti|ar|al|au|by|offset|re|ve|length|tool|encoding|author):([^\]]*)\]$/i

// Etiquetas de secção aceites (comparadas sem acentos/maiúsculas), com
// numeração opcional: VERSO 2, PRÉ-CORO, CORO I, PONTE...
const SECTION_RE = /^(intro|verso|verse|pre[-\s]?coro|pre[-\s]?chorus|coro|chorus|refrao|ponte|bridge|hook|outro|final|solo|instrumental|coda)(\s*(?:\d{1,2}|[ivxlcdm]{1,5}))?$/

function tagToSeconds(minutes: string, seconds: string, fraction?: string): number {
  const frac = fraction ? parseInt(fraction, 10) / 10 ** fraction.length : 0
  return parseInt(minutes, 10) * 60 + parseInt(seconds, 10) + frac
}

/**
 * Analisa uma letra no formato LRC e devolve as linhas ordenadas por tempo
 * (uma entrada por timestamp — linhas com [00:10][01:40] geram duas entradas).
 * Suporta a etiqueta de ajuste [offset:±ms]. Devolve null quando o texto não
 * contém timestamps válidos (é letra em texto simples).
 */
export function parseLrc(raw: string): LrcLine[] | null {
  if (!raw) return null
  let offsetSeconds = 0
  const out: LrcLine[] = []
  let sawTimestamp = false

  for (const rawLine of raw.split(/\r?\n/)) {
    const line = rawLine.trim()
    if (!line) continue

    const meta = line.match(LRC_META_TAG)
    if (meta) {
      if (meta[1].toLowerCase() === 'offset') {
        const value = parseFloat(meta[2])
        if (Number.isFinite(value)) offsetSeconds = value / 1000
      }
      continue
    }

    // Apanha todos os timestamps no início da linha ([00:12.00][01:45] texto).
    const matches = [...line.matchAll(LRC_TIME_TAG)]
    const times: number[] = []
    let cursor = 0
    for (const match of matches) {
      const index = match.index ?? -1
      if (index !== cursor) break
      times.push(tagToSeconds(match[1], match[2], match[3]))
      cursor += match[0].length
    }
    const text = line.slice(cursor).trim()
    if (times.length === 0) continue // linha solta sem timestamp: ignorada
    sawTimestamp = true
    for (const time of times) out.push({ time, text })
  }

  if (!sawTimestamp || out.length === 0) return null
  if (offsetSeconds !== 0) {
    for (const line of out) line.time = Math.max(0, line.time - offsetSeconds)
  }
  out.sort((a, b) => a.time - b.time)
  return out
}

/** Verdadeiro se a linha for uma etiqueta de secção (aceita [CORO], "Verso 2", PRÉ-CORO...). */
export function isSectionLabel(line: string): boolean {
  const bare = line.replace(/^[\s([{]+/, '').replace(/[\s)\]}]+$/, '')
  return SECTION_RE.test(normalizeText(bare))
}

/** Texto a exibir na etiqueta de secção (sem parênteses/parênteses retos). */
export function sectionLabelText(line: string): string {
  return line.replace(/[[\](){}]/g, '').trim()
}
