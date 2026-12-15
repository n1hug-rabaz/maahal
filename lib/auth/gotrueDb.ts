import { neon } from '@neondatabase/serverless'
import { authDbUrl } from './gotrueConfig'

export function sql() {
  const url = authDbUrl()
  if (!url) throw new Error('AUTH_DATABASE_URL / DATABASE_URL missing')
  return neon(url, { fullResults: true })
}

export type AuthUser = {
  id: string
  email: string
  encrypted_password: string | null
  email_confirmed_at: string | null
  raw_app_meta_data: Record<string, unknown> | null
  raw_user_meta_data: Record<string, unknown> | null
  role: string | null
  aud: string | null
  banned_until: string | null
  deleted_at: string | null
  is_anonymous: boolean
}

export async function findUserByEmail(email: string): Promise<AuthUser | null> {
  const q = sql()
  const res = await q`
    select id, email, encrypted_password, email_confirmed_at,
           raw_app_meta_data, raw_user_meta_data, role, aud,
           banned_until, deleted_at, is_anonymous
      from auth.users
     where lower(email) = lower(${email})
       and deleted_at is null
     limit 1`
  const row = (res.rows as AuthUser[])[0]
  return row ?? null
}

export async function findUserById(id: string): Promise<AuthUser | null> {
  const q = sql()
  const res = await q`
    select id, email, encrypted_password, email_confirmed_at,
           raw_app_meta_data, raw_user_meta_data, role, aud,
           banned_until, deleted_at, is_anonymous
      from auth.users
     where id = ${id}::uuid
       and deleted_at is null
     limit 1`
  return ((res.rows as AuthUser[])[0]) ?? null
}

export async function touchLastSignIn(id: string) {
  const q = sql()
  await q`update auth.users set last_sign_in_at = now(), updated_at = now() where id = ${id}::uuid`
}

export async function updatePassword(id: string, hash: string) {
  const q = sql()
  await q`
    update auth.users
       set encrypted_password = ${hash},
           updated_at = now()
     where id = ${id}::uuid`
}

export async function upsertGoogleUser(params: {
  id: string
  email: string
  name?: string
  avatar?: string
  providerId: string
}) {
  const q = sql()
  const meta = JSON.stringify({
    name: params.name || null,
    full_name: params.name || null,
    avatar_url: params.avatar || null,
    picture: params.avatar || null,
    email: params.email,
    email_verified: true,
    provider_id: params.providerId,
  })
  const app = JSON.stringify({ provider: 'google', providers: ['google'] })

  // Existing identity?
  const existing = await q`
    select user_id from auth.identities
     where provider = 'google' and provider_id = ${params.providerId}
     limit 1`
  if ((existing.rows as { user_id: string }[])[0]) {
    const uid = (existing.rows as { user_id: string }[])[0].user_id
    await q`
      update auth.users
         set email = ${params.email},
             email_confirmed_at = coalesce(email_confirmed_at, now()),
             raw_user_meta_data = coalesce(raw_user_meta_data, '{}'::jsonb) || ${meta}::jsonb,
             raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || ${app}::jsonb,
             last_sign_in_at = now(),
             updated_at = now()
       where id = ${uid}::uuid`
    await q`
      update auth.identities
         set identity_data = ${meta}::jsonb,
             last_sign_in_at = now(),
             updated_at = now()
       where provider = 'google' and provider_id = ${params.providerId}`
    return uid
  }

  // Existing email (link)?
  const byEmail = await findUserByEmail(params.email)
  if (byEmail) {
    await q`
      insert into auth.identities
        (id, user_id, identity_data, provider, provider_id, last_sign_in_at, created_at, updated_at)
      values
        (${params.id}::uuid, ${byEmail.id}::uuid, ${meta}::jsonb, 'google', ${params.providerId}, now(), now(), now())
      on conflict do nothing`
    await q`
      update auth.users
         set email_confirmed_at = coalesce(email_confirmed_at, now()),
             raw_user_meta_data = coalesce(raw_user_meta_data, '{}'::jsonb) || ${meta}::jsonb,
             raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || ${app}::jsonb,
             last_sign_in_at = now(),
             updated_at = now()
       where id = ${byEmail.id}::uuid`
    return byEmail.id
  }

  await q`
    insert into auth.users
      (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at,
       raw_app_meta_data, raw_user_meta_data, created_at, updated_at, last_sign_in_at, is_sso_user, is_anonymous)
    values
      (${params.id}::uuid, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
       ${params.email}, null, now(), ${app}::jsonb, ${meta}::jsonb, now(), now(), now(), false, false)`
  await q`
    insert into auth.identities
      (id, user_id, identity_data, provider, provider_id, last_sign_in_at, created_at, updated_at)
    values
      (${params.id}::uuid, ${params.id}::uuid, ${meta}::jsonb, 'google', ${params.providerId}, now(), now(), now())`
  return params.id
}

export async function saveFlowState(row: {
  id: string
  codeChallenge: string
  codeChallengeMethod: string
  providerType: string
  referrer: string
}) {
  const q = sql()
  await q`
    insert into auth.flow_state
      (id, user_id, auth_code, code_challenge_method, code_challenge, provider_type,
       authentication_method, created_at, updated_at, referrer, email_optional)
    values
      (${row.id}::uuid, null, null, ${row.codeChallengeMethod}::auth.code_challenge_method, ${row.codeChallenge},
       ${row.providerType}, 'oauth', now(), now(), ${row.referrer}, false)`
}

export async function getFlowState(id: string) {
  const q = sql()
  const res = await q`
    select id, code_challenge, code_challenge_method, provider_type, referrer, auth_code, user_id
      from auth.flow_state where id = ${id}::uuid limit 1`
  return ((res.rows as Record<string, string>[])[0]) ?? null
}

export async function issueAuthCode(flowId: string, userId: string, authCode: string) {
  const q = sql()
  await q`
    update auth.flow_state
       set user_id = ${userId}::uuid,
           auth_code = ${authCode},
           auth_code_issued_at = now(),
           updated_at = now()
     where id = ${flowId}::uuid`
}

export async function findFlowByAuthCode(code: string) {
  const q = sql()
  const res = await q`
    select id, user_id, code_challenge, code_challenge_method, provider_type, referrer, auth_code
      from auth.flow_state
     where auth_code = ${code}
     limit 1`
  const row = (res.rows as Record<string, string>[])[0]
  if (!row) return null
  await q`delete from auth.flow_state where id = ${row.id}::uuid`
  return row
}

export async function storeRefreshToken(params: {
  id: number | string
  token: string
  userId: string
  sessionId: string
}) {
  const q = sql()
  await q`
    insert into auth.sessions (id, user_id, created_at, updated_at, aal)
    values (${params.sessionId}::uuid, ${params.userId}::uuid, now(), now(), 'aal1')
    on conflict (id) do nothing`
  await q`
    insert into auth.refresh_tokens
      (instance_id, token, user_id, revoked, created_at, updated_at, session_id)
    values
      ('00000000-0000-0000-0000-000000000000',
       ${params.token}, ${params.userId}, false, now(), now(), ${params.sessionId}::uuid)`
}

export async function rotateRefreshToken(oldToken: string, newToken: string) {
  const q = sql()
  const res = await q`
    select id, user_id, session_id, revoked
      from auth.refresh_tokens where token = ${oldToken} limit 1`
  const row = (res.rows as { id: number; user_id: string; session_id: string; revoked: boolean }[])[0]
  if (!row || row.revoked) return null
  await q`update auth.refresh_tokens set revoked = true, updated_at = now() where id = ${row.id}`
  await q`
    insert into auth.refresh_tokens
      (instance_id, token, user_id, revoked, created_at, updated_at, session_id, parent)
    values
      ('00000000-0000-0000-0000-000000000000',
       ${newToken}, ${row.user_id}, false, now(), now(), ${row.session_id}::uuid, ${String(row.id)})`
  return row
}

export async function revokeRefreshToken(token: string) {
  const q = sql()
  await q`update auth.refresh_tokens set revoked = true, updated_at = now() where token = ${token}`
}
