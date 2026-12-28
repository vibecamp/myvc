import { defineRoute } from '@/lib/define-route'
import { applicationForm } from '@/server/applications'

export const dynamic = 'force-dynamic'

export const { POST } = defineRoute({
    endpoint: '/applications/form',
    method: 'post',
    requireAuth: true,
    handler: ({ jwt, body }) => applicationForm(jwt.account_id, body),
})
