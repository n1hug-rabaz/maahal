import { handleGoTrue } from '@/lib/auth/gotrueHandler'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

async function handle(req: Request) {
  return handleGoTrue(req)
}

export const GET = handle
export const POST = handle
export const OPTIONS = handle
