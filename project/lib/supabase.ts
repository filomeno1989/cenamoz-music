import { createClient, type SupabaseClient } from '@supabase/supabase-js'

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? ''
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? ''

/**
 * Indica se as variáveis públicas do Supabase estão presentes neste ambiente.
 * Em produção (Vercel) são configuradas no painel do projeto; em builds locais
 * sem .env.local a app continua a funcionar, apenas sem catálogo.
 */
export const supabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey)

/** Cliente Supabase para uso no navegador (sessão persistida no localStorage).
 *  Sem variáveis configuradas, cria um cliente de contingência apontando a um
 *  domínio inválido: as consultas falham de forma controlada em vez de quebrar
 *  a app no arranque (o anon key é público por desenho — sem risco adicional). */
export const supabase: SupabaseClient = createClient(
  supabaseUrl || 'https://supabase-nao-configurado.invalid',
  supabaseAnonKey || 'chave-publica-nao-configurada',
  {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
  },
)

/** Cliente sem estado para validar um JWT recebido numa rota de API (servidor). */
export function createVerifierClient() {
  return createClient(supabaseUrl, supabaseAnonKey, { auth: { persistSession: false, autoRefreshToken: false } })
}

/** Extrai o token Bearer do cabeçalho Authorization, se existir. */
export function bearerFrom(request: Request): string | null {
  const header = request.headers.get('authorization') ?? ''
  const match = /^Bearer (.+)$/i.exec(header.trim())
  return match ? match[1] : null
}
