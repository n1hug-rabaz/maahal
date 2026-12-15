import { handlePostgrest } from '@/lib/rest/postgrestHandler'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

async function handle(req: Request) {
  return handlePostgrest(req)
}

export const GET = handle
export const POST = handle
export const OPTIONS = handle
