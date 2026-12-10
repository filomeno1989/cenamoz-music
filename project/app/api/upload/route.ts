import { NextResponse } from 'next/server'
import { bearerFrom, createVerifierClient } from '@/lib/supabase'
import { deleteFromR2, r2PublicUrl, r2KeyFromUrl, uploadToR2, validateUpload, type UploadKind } from '@/lib/r2'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/** Exige um JWT válido do Supabase; devolve o user ou null. */
async function requireUser(request: Request) {
  const token = bearerFrom(request)
  if (!token) return null
  const { data, error } = await createVerifierClient().auth.getUser(token)
  if (error || !data?.user) return null
  return data.user
}

function fail(message: string, status: number) {
  return NextResponse.json({ error: message }, { status })
}

/** POST /api/upload — recebe multipart (file + kind) e envia o ficheiro para o R2. */
export async function POST(request: Request) {
  const user = await requireUser(request)
  if (!user) return fail('Sessão inválida. Entre na área administrativa antes de enviar ficheiros.', 401)

  let form: FormData
  try {
    form = await request.formData()
  } catch {
    return fail('Pedido multipart inválido.', 400)
  }

  const kind = String(form.get('kind') ?? '')
  if (kind !== 'audio' && kind !== 'cover') return fail("Campo 'kind' tem de ser 'audio' ou 'cover'.", 400)

  const file = form.get('file')
  if (!(file instanceof File) || file.size === 0) return fail("Campo 'file' ausente ou vazio.", 400)

  const target = validateUpload(kind as UploadKind, file.name, file.size)
  if ('error' in target) return fail(target.error, 415)

  try {
    const body = await file.arrayBuffer()
    await uploadToR2(target.key, body, target.contentType)
    return NextResponse.json({ key: target.key, url: r2PublicUrl(target.key), size: file.size })
  } catch (error) {
    console.error('Falha no upload para o R2:', error)
    return fail('Não foi possível enviar o ficheiro para o armazenamento (R2). Verifique as credenciais e o bucket.', 502)
  }
}

/** DELETE /api/upload?key=... — remove um objeto do R2 (áudio ou capa). */
export async function DELETE(request: Request) {
  const user = await requireUser(request)
  if (!user) return fail('Sessão inválida.', 401)

  const key = new URL(request.url).searchParams.get('key')
  const safeKey = key ? r2KeyFromUrl(key) ?? key : null
  if (!safeKey) return fail("Parâmetro 'key' obrigatório.", 400)

  try {
    await deleteFromR2(safeKey)
    return NextResponse.json({ ok: true })
  } catch (error) {
    console.error('Falha ao remover objeto do R2:', error)
    return fail('Não foi possível remover o ficheiro do armazenamento.', 502)
  }
}
