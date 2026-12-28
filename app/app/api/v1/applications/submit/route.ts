import { defineRoute } from '@/lib/define-route'
import { submitApplication } from '@/server/applications'

export const dynamic = 'force-dynamic'

export const { POST } = defineRoute({
    endpoint: '/applications/submit',
    method: 'post',
    requireAuth: true,
    handler: ({ jwt, body }) => submitApplication(jwt.account_id, body),
})
