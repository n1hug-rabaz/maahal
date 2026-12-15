/**
 * Minimal PostgREST-compatible gateway over Neon for supabase-js.
 */
import { Pool, neonConfig } from '@neondatabase/serverless'
import { jwtVerify } from 'jose'
import { authDbUrl, jwtSecret, JWT_AUD } from '@/lib/auth/gotrueConfig'

neonConfig.poolQueryViaFetch = true

function cors() {
  return {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers':
      'authorization, apikey, content-type, prefer, range, x-client-info, accept-profile, content-profile',
    'Access-Control-Allow-Methods': 'GET,POST,PATCH,PUT,DELETE,OPTIONS',
    'Access-Control-Expose-Headers': 'content-range, prefer',
  }
}

function json(data: unknown, status = 200, extra: Record<string, string> = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', ...cors(), ...extra },
  })
}

function quoteIdent(id: string) {
  if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(id)) throw new Error(`invalid identifier: ${id}`)
  return `"${id}"`
}

async function authContext(req: Request) {
  const h = req.headers.get('authorization') || ''
  const m = h.match(/^Bearer\s+(.+)$/i)
  const apikey = req.headers.get('apikey') || ''
  let role = 'anon'
  let claims: Record<string, unknown> = { role: 'anon' }

  const tryJwt = async (token: string) => {
    const { payload } = await jwtVerify(token, new TextEncoder().encode(jwtSecret()), {
      audience: JWT_AUD,
    })
    return payload
  }

  if (m?.[1]) {
    try {
      const payload = await tryJwt(m[1])
      role = String(payload.role || 'authenticated')
      claims = { ...payload, role, sub: payload.sub }
    } catch { /* anon */ }
  } else if (apikey) {
    try {
      const payload = await tryJwt(apikey)
      if (payload.role === 'service_role') {
        role = 'service_role'
        claims = { ...payload, role }
      }
    } catch { /* anon */ }
  }
  return { role, claims }
}

type Clause = { sql: string; params: unknown[] }

function parseQuery(sp: URLSearchParams) {
  const clauses: Clause[] = []
  let order = ''
  let limit: number | null = null
  let offset = 0
  let p = 1

  if (sp.get('order')) {
    order = sp.get('order')!
      .split(',')
      .map((part) => {
        const [col, dir] = part.split('.')
        return `${quoteIdent(col)} ${dir === 'desc' ? 'DESC' : 'ASC'}`
      })
      .join(', ')
  }
  if (sp.get('limit')) limit = Number(sp.get('limit'))
  if (sp.get('offset')) offset = Number(sp.get('offset'))

  for (const [key, raw] of sp.entries()) {
    if (['select', 'order', 'limit', 'offset'].includes(key)) continue
    const m = raw.match(/^([a-z]+)\.(.*)$/)
    if (!m) continue
    const [, op, value] = m
    const col = quoteIdent(key)
    if (op === 'eq') clauses.push({ sql: `${col} = $${p++}`, params: [value] })
    else if (op === 'neq') clauses.push({ sql: `${col} <> $${p++}`, params: [value] })
    else if (op === 'gt') clauses.push({ sql: `${col} > $${p++}`, params: [value] })
    else if (op === 'gte') clauses.push({ sql: `${col} >= $${p++}`, params: [value] })
    else if (op === 'lt') clauses.push({ sql: `${col} < $${p++}`, params: [value] })
    else if (op === 'lte') clauses.push({ sql: `${col} <= $${p++}`, params: [value] })
    else if (op === 'like') clauses.push({ sql: `${col} LIKE $${p++}`, params: [value] })
    else if (op === 'ilike') clauses.push({ sql: `${col} ILIKE $${p++}`, params: [value] })
    else if (op === 'is' && value === 'null') clauses.push({ sql: `${col} IS NULL`, params: [] })
    else if (op === 'in') {
      const inner = value.replace(/^\((.*)\)$/, '$1')
      const vals = inner.split(',').map((v) => v.replace(/^"(.*)"$/, '$1'))
      const ph = vals.map(() => `$${p++}`)
      clauses.push({ sql: `${col} IN (${ph.join(',')})`, params: vals })
    }
  }
  return { clauses, order, limit, offset }
}

function parseSelect(select: string | null) {
  if (!select || select === '*' || select.includes('(')) return '*'
  return select
    .split(',')
    .map((c) => c.trim())
    .filter(Boolean)
    .map((c) => {
      const [col, alias] = c.split(':')
      return alias ? `${quoteIdent(col)} as ${quoteIdent(alias)}` : quoteIdent(col)
    })
    .join(', ')
}

async function withRls<T>(
  role: string,
  claims: Record<string, unknown>,
  run: (q: (text: string, params?: unknown[]) => Promise<T[]>) => Promise<T[]>,
) {
  const pool = new Pool({ connectionString: authDbUrl() })
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    await client.query(`SELECT set_config('request.jwt.claims', $1, true)`, [JSON.stringify(claims)])
    await client.query(`SELECT set_config('request.jwt.claim.role', $1, true)`, [role])
    if (claims.sub) {
      await client.query(`SELECT set_config('request.jwt.claim.sub', $1, true)`, [String(claims.sub)])
    }
    const dbRole = role === 'service_role' ? 'service_role' : role === 'authenticated' ? 'authenticated' : 'anon'
    await client.query(`SET LOCAL ROLE ${dbRole}`)
    const rows = await run(async (text, params = []) => {
      const r = await client.query(text, params)
      return r.rows as T[]
    })
    await client.query('COMMIT')
    return rows
  } catch (e) {
    try { await client.query('ROLLBACK') } catch { /* ignore */ }
    throw e
  } finally {
    client.release()
    await pool.end()
  }
}

export async function handlePostgrest(req: Request): Promise<Response> {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors() })

  const url = new URL(req.url)
  const idx = url.pathname.indexOf('/rest/v1')
  const path = (idx >= 0 ? url.pathname.slice(idx + '/rest/v1'.length) : url.pathname)
    .replace(/^\/+|\/+$/g, '')
  const { role, claims } = await authContext(req)

  try {
    if (path.startsWith('rpc/')) {
      const fn = path.slice(4)
      if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(fn)) return json({ message: 'invalid rpc' }, 400)
      const body = (req.method === 'POST' ? await req.json().catch(() => ({})) : {}) as Record<string, unknown>
      const keys = Object.keys(body)
      const args = keys.map((k, i) => `${quoteIdent(k)} := $${i + 1}`).join(', ')
      const params = keys.map((k) => body[k])
      const text = `SELECT * FROM public.${quoteIdent(fn)}(${args})`
      const rows = await withRls(role, claims, (q) => q(text, params))
      if (rows.length === 1 && Object.keys(rows[0] as object).length === 1) {
        return json(Object.values(rows[0] as object)[0])
      }
      return json(rows)
    }

    if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(path)) return json({ message: 'not found' }, 404)
    const table = quoteIdent(path)
    const { clauses, order, limit, offset } = parseQuery(url.searchParams)
    const where = clauses.length ? `WHERE ${clauses.map((c) => c.sql).join(' AND ')}` : ''
    const params = clauses.flatMap((c) => c.params)

    if (req.method === 'GET') {
      let text = `SELECT ${parseSelect(url.searchParams.get('select'))} FROM public.${table} ${where}`
      if (order) text += ` ORDER BY ${order}`
      if (limit != null) text += ` LIMIT ${Number(limit)}`
      if (offset) text += ` OFFSET ${Number(offset)}`
      const rows = await withRls(role, claims, (q) => q(text, params))
      return json(rows, 200, {
        'Content-Range': `0-${Math.max(rows.length - 1, 0)}/${rows.length}`,
      })
    }

    if (req.method === 'POST') {
      const body = await req.json()
      const list = Array.isArray(body) ? body : [body]
      const cols = Object.keys(list[0] || {})
      if (!cols.length) return json({ message: 'empty' }, 400)
      const colSql = cols.map(quoteIdent).join(', ')
      const valuesSql = list
        .map((_, ri) => `(${cols.map((__, ci) => `$${ri * cols.length + ci + 1}`).join(', ')})`)
        .join(', ')
      const flat = list.flatMap((row) => cols.map((c) => (row as Record<string, unknown>)[c]))
      const text = `INSERT INTO public.${table} (${colSql}) VALUES ${valuesSql} RETURNING *`
      const rows = await withRls(role, claims, (q) => q(text, flat))
      if ((req.headers.get('prefer') || '').includes('return=minimal')) {
        return new Response(null, { status: 201, headers: cors() })
      }
      return json(Array.isArray(body) ? rows : rows[0], 201)
    }

    if (req.method === 'PATCH') {
      const body = (await req.json()) as Record<string, unknown>
      const cols = Object.keys(body)
      if (!cols.length) return json({ message: 'empty' }, 400)
      let p = 1
      const setSql = cols.map((c) => `${quoteIdent(c)} = $${p++}`).join(', ')
      const setParams = cols.map((c) => body[c])
      // rebuild filters with new param offsets
      const rebuilt: Clause[] = []
      for (const [key, raw] of url.searchParams.entries()) {
        if (['select', 'order', 'limit', 'offset'].includes(key)) continue
        const m = raw.match(/^([a-z]+)\.(.*)$/)
        if (!m) continue
        const [, op, value] = m
        const col = quoteIdent(key)
        if (op === 'eq') rebuilt.push({ sql: `${col} = $${p++}`, params: [value] })
        else if (op === 'is' && value === 'null') rebuilt.push({ sql: `${col} IS NULL`, params: [] })
      }
      const where2 = rebuilt.length ? `WHERE ${rebuilt.map((c) => c.sql).join(' AND ')}` : ''
      const text = `UPDATE public.${table} SET ${setSql} ${where2} RETURNING *`
      const rows = await withRls(role, claims, (q) => q(text, [...setParams, ...rebuilt.flatMap((c) => c.params)]))
      return json(rows)
    }

    if (req.method === 'DELETE') {
      const text = `DELETE FROM public.${table} ${where} RETURNING *`
      const rows = await withRls(role, claims, (q) => q(text, params))
      return json(rows)
    }

    return json({ message: 'method not allowed' }, 405)
  } catch (e) {
    console.error('rest error', e)
    return json({ message: e instanceof Error ? e.message : 'server_error', code: 'PGRST000' }, 400)
  }
}
