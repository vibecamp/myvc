import { defineRoute } from '@/lib/define-route'
import { applicationResponses } from '@/server/applications'

export const dynamic = 'force-dynamic'

export const { POST } = defineRoute({
    endpoint: '/admin/applications/responses',
    method: 'post',
    requireAuth: true,
    handler: ({ jwt, body }) => applicationResponses(jwt.account_id, body),
})
