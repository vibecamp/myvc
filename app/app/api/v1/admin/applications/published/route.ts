import { defineRoute } from '@/lib/define-route'
import { setApplicationPublished } from '@/server/applications'

export const dynamic = 'force-dynamic'

export const { POST } = defineRoute({
    endpoint: '/admin/applications/published',
    method: 'post',
    requireAuth: true,
    handler: ({ jwt, body }) => setApplicationPublished(jwt.account_id, body),
})
