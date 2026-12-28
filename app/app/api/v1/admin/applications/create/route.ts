import { defineRoute } from '@/lib/define-route'
import { createApplication } from '@/server/applications'

export const dynamic = 'force-dynamic'

export const { POST } = defineRoute({
    endpoint: '/admin/applications/create',
    method: 'post',
    requireAuth: true,
    handler: ({ jwt, body }) => createApplication(jwt.account_id, body),
})
