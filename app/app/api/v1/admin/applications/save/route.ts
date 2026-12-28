import { defineRoute } from '@/lib/define-route'
import { saveApplication } from '@/server/applications'

export const dynamic = 'force-dynamic'

export const { POST } = defineRoute({
    endpoint: '/admin/applications/save',
    method: 'post',
    requireAuth: true,
    handler: ({ jwt, body }) => saveApplication(jwt.account_id, body),
})
