import { defineRoute } from '@/lib/define-route'
import { decideApplication } from '@/server/applications'

export const dynamic = 'force-dynamic'

export const { POST } = defineRoute({
    endpoint: '/admin/applications/decide',
    method: 'post',
    requireAuth: true,
    handler: ({ jwt, body }) => decideApplication(jwt.account_id, body),
})
