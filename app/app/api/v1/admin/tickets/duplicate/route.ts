import { defineRoute } from '@/lib/define-route'
import { duplicateType } from '@/server/ticketTypes'

export const dynamic = 'force-dynamic'

export const { POST } = defineRoute({
    endpoint: '/admin/tickets/duplicate',
    method: 'post',
    requireAuth: true,
    handler: ({ jwt, body }) => duplicateType(jwt.account_id, body),
})
