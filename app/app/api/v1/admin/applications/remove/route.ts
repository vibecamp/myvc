import { defineRoute } from '@/lib/define-route'
import { removeApplication } from '@/server/applications'

export const dynamic = 'force-dynamic'

export const { POST } = defineRoute({
    endpoint: '/admin/applications/remove',
    method: 'post',
    requireAuth: true,
    handler: ({ jwt, body }) => removeApplication(jwt.account_id, body),
})
