/** Shared config for the Vercel-hosted GoTrue-compatible auth API. */

export function authDbUrl(): string {
  return (
    process.env.AUTH_DATABASE_URL ||
    process.env.GOTRUE_DB_DATABASE_URL ||
    process.env.DATABASE_URL ||
    ''
  )
}

export function jwtSecret(): string {
  const s = process.env.GOTRUE_JWT_SECRET || process.env.JWT_SECRET || ''
  if (!s) throw new Error('GOTRUE_JWT_SECRET missing')
  return s
}

export function siteUrl(): string {
  return (process.env.GOTRUE_SITE_URL || process.env.NEXT_PUBLIC_SITE_URL || 'https://maal.rabaz.co.il').replace(/\/$/, '')
}

export function apiExternalUrl(): string {
  // Auth lives on the same origin as the Next app.
  return (
    process.env.API_EXTERNAL_URL ||
    process.env.NEXT_PUBLIC_SUPABASE_URL ||
    siteUrl()
  ).replace(/\/$/, '')
}

export function googleClientId(): string {
  return process.env.GOTRUE_EXTERNAL_GOOGLE_CLIENT_ID || process.env.GOOGLE_CLIENT_ID || ''
}

export function googleClientSecret(): string {
  return process.env.GOTRUE_EXTERNAL_GOOGLE_SECRET || process.env.GOOGLE_CLIENT_SECRET || ''
}

export function googleRedirectUri(): string {
  return (
    process.env.GOTRUE_EXTERNAL_GOOGLE_REDIRECT_URI ||
    `${apiExternalUrl()}/auth/v1/callback`
  )
}

export const JWT_AUD = 'authenticated'
export const JWT_EXP_SEC = 3600
