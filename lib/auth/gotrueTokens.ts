import { SignJWT, jwtVerify } from 'jose'
import { randomUUID, randomBytes } from 'crypto'
import {
  JWT_AUD,
  JWT_EXP_SEC,
  jwtSecret,
} from './gotrueConfig'
import type { AuthUser } from './gotrueDb'
import { storeRefreshToken, rotateRefreshToken } from './gotrueDb'

function secretKey() {
  return new TextEncoder().encode(jwtSecret())
}

export async function signAccessToken(user: AuthUser) {
  const now = Math.floor(Date.now() / 1000)
  const role = user.role || 'authenticated'
  return new SignJWT({
    email: user.email,
    phone: '',
    app_metadata: user.raw_app_meta_data || {},
    user_metadata: user.raw_user_meta_data || {},
    role,
    aal: 'aal1',
    amr: [{ method: 'password', timestamp: now }],
    session_id: randomUUID(),
    is_anonymous: !!user.is_anonymous,
  })
    .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
    .setSubject(user.id)
    .setAudience(JWT_AUD)
    .setIssuer('maal-auth')
    .setIssuedAt(now)
    .setExpirationTime(now + JWT_EXP_SEC)
    .setJti(randomUUID())
    .sign(secretKey())
}

export async function verifyAccessToken(token: string) {
  const { payload } = await jwtVerify(token, secretKey(), {
    audience: JWT_AUD,
  })
  return payload
}

export async function createSession(user: AuthUser, method: 'password' | 'oauth' | 'token' = 'password') {
  const refresh_token = randomBytes(32).toString('hex')
  const sessionId = randomUUID()
  const now = Math.floor(Date.now() / 1000)
  const role = user.role || 'authenticated'
  const access = await new SignJWT({
    email: user.email,
    phone: '',
    app_metadata: user.raw_app_meta_data || {},
    user_metadata: user.raw_user_meta_data || {},
    role,
    aal: 'aal1',
    amr: [{ method, timestamp: now }],
    session_id: sessionId,
    is_anonymous: !!user.is_anonymous,
  })
    .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
    .setSubject(user.id)
    .setAudience(JWT_AUD)
    .setIssuer('maal-auth')
    .setIssuedAt(now)
    .setExpirationTime(now + JWT_EXP_SEC)
    .setJti(randomUUID())
    .sign(secretKey())

  await storeRefreshToken({
    id: 0,
    token: refresh_token,
    userId: user.id,
    sessionId,
  })

  return {
    access_token: access,
    token_type: 'bearer',
    expires_in: JWT_EXP_SEC,
    expires_at: now + JWT_EXP_SEC,
    refresh_token,
    user: publicUser(user),
  }
}

export async function refreshSession(refreshToken: string, user: AuthUser) {
  const newRefresh = randomBytes(32).toString('hex')
  const rotated = await rotateRefreshToken(refreshToken, newRefresh)
  if (!rotated) return null
  const sessionId = rotated.session_id || randomUUID()
  const now = Math.floor(Date.now() / 1000)
  const role = user.role || 'authenticated'
  const access = await new SignJWT({
    email: user.email,
    phone: '',
    app_metadata: user.raw_app_meta_data || {},
    user_metadata: user.raw_user_meta_data || {},
    role,
    aal: 'aal1',
    amr: [{ method: 'token', timestamp: now }],
    session_id: sessionId,
    is_anonymous: !!user.is_anonymous,
  })
    .setProtectedHeader({ alg: 'HS256', typ: 'JWT' })
    .setSubject(user.id)
    .setAudience(JWT_AUD)
    .setIssuer('maal-auth')
    .setIssuedAt(now)
    .setExpirationTime(now + JWT_EXP_SEC)
    .setJti(randomUUID())
    .sign(secretKey())

  return {
    access_token: access,
    token_type: 'bearer',
    expires_in: JWT_EXP_SEC,
    expires_at: now + JWT_EXP_SEC,
    refresh_token: newRefresh,
    user: publicUser(user),
  }
}

export function publicUser(user: AuthUser) {
  return {
    id: user.id,
    aud: user.aud || JWT_AUD,
    role: user.role || 'authenticated',
    email: user.email,
    email_confirmed_at: user.email_confirmed_at,
    phone: '',
    confirmed_at: user.email_confirmed_at,
    last_sign_in_at: null,
    app_metadata: user.raw_app_meta_data || {},
    user_metadata: user.raw_user_meta_data || {},
    identities: [],
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    is_anonymous: !!user.is_anonymous,
  }
}
