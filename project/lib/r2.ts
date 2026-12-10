import { DeleteObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3'

/**
 * Cliente S3 apontando para o Cloudflare R2 — USAR APENAS NO SERVIDOR.
 * As chaves R2_* não têm o prefixo NEXT_PUBLIC_, por isso nunca chegam ao browser.
 */

const accountId = process.env.R2_ACCOUNT_ID
const accessKeyId = process.env.R2_ACCESS_KEY_ID
const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY
const bucketName = process.env.R2_BUCKET_NAME
const publicBaseUrl = process.env.NEXT_PUBLIC_R2_PUBLIC_URL

if (!accountId || !accessKeyId || !secretAccessKey || !bucketName || !publicBaseUrl) {
  throw new Error('Variáveis R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET_NAME e NEXT_PUBLIC_R2_PUBLIC_URL não configuradas no .env.local')
}

export const R2_BUCKET = bucketName
export const R2_PUBLIC_BASE = publicBaseUrl.replace(/\/$/, '')

export const r2 = new S3Client({
  region: 'auto',
  endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
  credentials: { accessKeyId, secretAccessKey },
})

/** URL pública de um objeto dentro do bucket (prefixo deve ser audio/ ou covers/). */
export function r2PublicUrl(key: string): string {
  return `${R2_PUBLIC_BASE}/${key.replace(/^\//, '')}`
}

/** Extrai a chave R2 de uma URL pública deste projeto; null se a URL for de outra origem. */
export function r2KeyFromUrl(url: string | null | undefined): string | null {
  if (!url) return null
  const normalized = url.replace(/\/$/, '')
  if (!normalized.startsWith(`${R2_PUBLIC_BASE}/`)) return null
  return normalized.slice(R2_PUBLIC_BASE.length + 1)
}

const AUDIO_EXTENSIONS = ['mp3', 'wav', 'ogg', 'oga', 'm4a', 'aac', 'flac', 'opus', 'webm']
const COVER_EXTENSIONS = ['jpg', 'jpeg', 'png', 'webp', 'avif']
const MAX_AUDIO_BYTES = 80 * 1024 * 1024 // 80 MB
const MAX_COVER_BYTES = 10 * 1024 * 1024 // 10 MB

export function extensionOf(filename: string): string {
  const dot = filename.lastIndexOf('.')
  const ext = dot >= 0 ? filename.slice(dot + 1).toLowerCase() : ''
  return ext.replace(/[^a-z0-9]/g, '')
}

export type UploadKind = 'audio' | 'cover'

/** Valida tipo/tamanho e devolve o destino no bucket para o ficheiro. */
export function validateUpload(kind: UploadKind, filename: string, size: number): { key: string; contentType: string } | { error: string } {
  const ext = extensionOf(filename)
  if (kind === 'audio') {
    if (!AUDIO_EXTENSIONS.includes(ext)) return { error: `Formato de áudio inválido (${ext || 'desconhecido'}). Use: ${AUDIO_EXTENSIONS.join(', ')}.` }
    if (size > MAX_AUDIO_BYTES) return { error: 'O ficheiro de áudio excede o limite de 80 MB.' }
    return { key: `audio/${crypto.randomUUID()}.${ext}`, contentType: `audio/${ext === 'webm' ? 'webm' : ext}` }
  }
  if (!COVER_EXTENSIONS.includes(ext)) return { error: `Formato de capa inválido (${ext || 'desconhecido'}). Use: ${COVER_EXTENSIONS.join(', ')}.` }
  if (size > MAX_COVER_BYTES) return { error: 'A capa excede o limite de 10 MB.' }
  const mime = ext === 'jpg' ? 'jpeg' : ext
  return { key: `covers/${crypto.randomUUID()}.${ext}`, contentType: `image/${mime}` }
}

/** Envia o conteúdo para o bucket e devolve a URL pública final. */
export async function uploadToR2(key: string, body: ArrayBuffer, contentType: string): Promise<void> {
  await r2.send(new PutObjectCommand({ Bucket: R2_BUCKET, Key: key, Body: new Uint8Array(body), ContentType: contentType }))
}

/** Remove um objeto do bucket (só aceita chaves dentro de audio/ ou covers/). */
export async function deleteFromR2(key: string): Promise<void> {
  if (!/^(audio|covers)\//.test(key)) throw new Error('Chave fora dos prefixos permitidos.')
  await r2.send(new DeleteObjectCommand({ Bucket: R2_BUCKET, Key: key }))
}
