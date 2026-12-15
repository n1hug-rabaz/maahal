import { createHash, randomUUID } from 'crypto'
import bcrypt from 'bcryptjs'
import {
  apiExternalUrl,
  googleClientId,
  googleClientSecret,
  googleRedirectUri,
  siteUrl,
} from './gotrueConfig'
import {
  findFlowByAuthCode,
  findUserByEmail,
  findUserById,
  issueAuthCode,
  revokeRefreshToken,
  saveFlowState,
  getFlowState,
  touchLastSignIn,
  updatePassword,
  upsertGoogleUser,
} from './gotrueDb'
import { createSession, publicUser, refreshSession, verifyAccessToken } from './gotrueTokens'

function json(data: unknown, status = 200, headers: Record<string, string> = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...corsHeaders(),
      ...headers,
    },
  })
}

function corsHeaders() {
  return {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info, x-supabase-api-version',
    'Access-Control-Allow-Methods': 'GET,POST,PUT,PATCH,DELETE,OPTIONS',
  }
}

function err(message: string, status = 400, code = 'invalid_request') {
  return json({ error: code, error_description: message, msg: message, message }, status)
}

function bearer(req: Request) {
  const h = req.headers.get('authorization') || ''
  const m = h.match(/^Bearer\s+(.+)$/i)
  return m?.[1] || null
}

function pathOf(req: Request) {
  const u = new URL(req.url)
  // /auth/v1/... → rest after /auth/v1
  const idx = u.pathname.indexOf('/auth/v1')
  const rest = idx >= 0 ? u.pathname.slice(idx + '/auth/v1'.length) : u.pathname
  return (rest || '/').replace(/\/+$/, '') || '/'
}

export async function handleGoTrue(req: Request): Promise<Response> {
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: corsHeaders() })
  }

  const path = pathOf(req)
  const url = new URL(req.url)

  try {
    if (req.method === 'GET' && (path === '/' || path === '/health')) {
      return json({ version: 'maal-gotrue-lite', name: 'GoTrue', description: 'Vercel-hosted GoTrue-compatible auth' })
    }

    if (req.method === 'GET' && path === '/settings') {
      return json({
        external: { google: true, email: true },
        disable_signup: false,
        mailer_autoconfirm: true,
      })
    }

    if (req.method === 'GET' && path === '/authorize') {
      return authorize(url)
    }

    if (req.method === 'GET' && path === '/callback') {
      return oauthCallback(url)
    }

    if (req.method === 'POST' && path === '/token') {
      return token(req, url)
    }

    if (req.method === 'GET' && path === '/user') {
      return getUser(req)
    }

    if ((req.method === 'PUT' || req.method === 'POST') && path === '/user') {
      return updateUser(req)
    }

    if (req.method === 'POST' && (path === '/logout' || path === '/signout')) {
      const token = bearer(req)
      if (token) {
        // best-effort; refresh token may be in body
        try {
          const body = await req.clone().json().catch(() => ({}))
          if (body?.refresh_token) await revokeRefreshToken(String(body.refresh_token))
        } catch { /* ignore */ }
      }
      return new Response(null, { status: 204, headers: corsHeaders() })
    }

    return err('not_found', 404)
  } catch (e) {
    console.error('gotrue error', e)
    return err(e instanceof Error ? e.message : 'server_error', 500, 'server_error')
  }
}

async function authorize(url: URL) {
  const provider = url.searchParams.get('provider')
  if (provider !== 'google') return err('Unsupported provider: provider is not enabled', 400, 'validation_failed')

  const redirectTo = url.searchParams.get('redirect_to') || `${siteUrl()}/auth/callback`
  const codeChallenge = url.searchParams.get('code_challenge') || ''
  const codeChallengeMethod = (url.searchParams.get('code_challenge_method') || 's256').toLowerCase()
  if (!codeChallenge) return err('code_challenge required', 400)

  const state = randomUUID()
  await saveFlowState({
    id: state,
    codeChallenge,
    codeChallengeMethod: codeChallengeMethod === 'plain' ? 'plain' : 's256',
    providerType: 'google',
    referrer: redirectTo,
  })

  const g = new URL('https://accounts.google.com/o/oauth2/v2/auth')
  g.searchParams.set('client_id', googleClientId())
  g.searchParams.set('redirect_uri', googleRedirectUri())
  g.searchParams.set('response_type', 'code')
  g.searchParams.set('scope', 'openid email profile')
  g.searchParams.set('state', state)
  g.searchParams.set('access_type', 'online')
  g.searchParams.set('prompt', url.searchParams.get('prompt') || 'select_account')

  return Response.redirect(g.toString(), 302)
}

async function oauthCallback(url: URL) {
  const code = url.searchParams.get('code')
  const state = url.searchParams.get('state')
  const oauthErr = url.searchParams.get('error')
  if (oauthErr || !code || !state) {
    return Response.redirect(`${siteUrl()}/login?error=google_cancelled`, 302)
  }

  const flow = await getFlowState(state)
  if (!flow) return Response.redirect(`${siteUrl()}/login?error=google_failed`, 302)

  const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code,
      client_id: googleClientId(),
      client_secret: googleClientSecret(),
      redirect_uri: googleRedirectUri(),
      grant_type: 'authorization_code',
    }),
  })
  if (!tokenRes.ok) {
    console.error('google token', await tokenRes.text())
    return Response.redirect(`${siteUrl()}/login?error=google_failed`, 302)
  }
  const tokens = await tokenRes.json() as { access_token: string }
  const profileRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
    headers: { Authorization: `Bearer ${tokens.access_token}` },
  })
  if (!profileRes.ok) return Response.redirect(`${siteUrl()}/login?error=google_failed`, 302)
  const profile = await profileRes.json() as {
    sub: string; email?: string; name?: string; picture?: string; email_verified?: boolean
  }
  if (!profile.email) return Response.redirect(`${siteUrl()}/login?error=google_failed`, 302)

  const userId = await upsertGoogleUser({
    id: randomUUID(),
    email: profile.email,
    name: profile.name,
    avatar: profile.picture,
    providerId: profile.sub,
  })

  const authCode = randomUUID()
  await issueAuthCode(state, userId, authCode)

  const redirect = new URL(flow.referrer || `${siteUrl()}/auth/callback`)
  redirect.searchParams.set('code', authCode)
  return Response.redirect(redirect.toString(), 302)
}

async function token(req: Request, url: URL) {
  const ctype = req.headers.get('content-type') || ''
  let body: Record<string, string> = {}
  if (ctype.includes('application/json')) {
    body = await req.json()
  } else {
    const text = await req.text()
    body = Object.fromEntries(new URLSearchParams(text))
  }

  const grant = body.grant_type || url.searchParams.get('grant_type') || ''
  if (grant === 'password') {
    const email = body.email || (body.username ? `${body.username}@maal.com` : '')
    // App uses personal_id@maal.com
    const password = body.password || ''
    if (!email || !password) return err('email and password required', 400)

    // Accept personal id without domain
    const lookup = email.includes('@') ? email : `${email}@maal.com`
    const user = await findUserByEmail(lookup)
    if (!user?.encrypted_password) return err('Invalid login credentials', 400, 'invalid_grant')
    if (user.banned_until && new Date(user.banned_until) > new Date()) {
      return err('User is banned', 400, 'user_banned')
    }
    const ok = await bcrypt.compare(password, user.encrypted_password)
    if (!ok) return err('Invalid login credentials', 400, 'invalid_grant')
    await touchLastSignIn(user.id)
    return json(await createSession(user))
  }

  if (grant === 'refresh_token') {
    const rt = body.refresh_token
    if (!rt) return err('refresh_token required', 400)
    // Lookup user via rotate
    const { sql } = await import('./gotrueDb')
    const q = sql()
    const res = await q`
      select user_id from auth.refresh_tokens
       where token = ${rt} and coalesce(revoked,false) = false
       limit 1`
    const row = (res.rows as { user_id: string }[])[0]
    if (!row) return err('Invalid Refresh Token', 400, 'invalid_grant')
    const user = await findUserById(row.user_id)
    if (!user) return err('Invalid Refresh Token', 400, 'invalid_grant')
    const session = await refreshSession(rt, user)
    if (!session) return err('Invalid Refresh Token', 400, 'invalid_grant')
    return json(session)
  }

  if (grant === 'pkce') {
    const authCode = body.auth_code || body.code
    const verifier = body.code_verifier
    if (!authCode || !verifier) return err('auth_code and code_verifier required', 400)
    const flow = await findFlowByAuthCode(authCode)
    if (!flow?.user_id) return err('invalid auth code', 400, 'invalid_grant')

    const method = (flow.code_challenge_method || 's256').toLowerCase()
    let challenge = ''
    if (method === 's256') {
      challenge = createHash('sha256').update(verifier).digest('base64url')
    } else {
      challenge = verifier
    }
    if (challenge !== flow.code_challenge) return err('code verifier mismatch', 400, 'invalid_grant')

    const user = await findUserById(flow.user_id)
    if (!user) return err('user not found', 400, 'invalid_grant')
    await touchLastSignIn(user.id)
    return json(await createSession(user))
  }

  return err(`unsupported grant_type: ${grant}`, 400)
}

async function getUser(req: Request) {
  const token = bearer(req)
  if (!token) return err('No authorization header', 401, 'no_authorization')
  try {
    const payload = await verifyAccessToken(token)
    const user = await findUserById(String(payload.sub))
    if (!user) return err('User not found', 403, 'user_not_found')
    return json(publicUser(user))
  } catch {
    return err('Invalid JWT', 401, 'invalid_token')
  }
}

async function updateUser(req: Request) {
  const token = bearer(req)
  if (!token) return err('No authorization header', 401, 'no_authorization')
  let payload
  try {
    payload = await verifyAccessToken(token)
  } catch {
    return err('Invalid JWT', 401, 'invalid_token')
  }
  const body = await req.json() as { password?: string; data?: Record<string, unknown> }
  const user = await findUserById(String(payload.sub))
  if (!user) return err('User not found', 403, 'user_not_found')
  if (body.password) {
    if (body.password.length < 8) return err('Password too short', 422)
    const hash = await bcrypt.hash(body.password, 10)
    await updatePassword(user.id, hash)
  }
  const fresh = await findUserById(user.id)
  return json({ user: publicUser(fresh!) })
}

// silence unused import warning for apiExternalUrl in some builds
void apiExternalUrl
