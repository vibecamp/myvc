import { defineRoute } from '@/lib/define-route'
import { removeTypes } from '@/server/ticketTypes'

export const dynamic = 'force-dynamic'

export const { POST } = defineRoute({
    endpoint: '/admin/tickets/remove',
    method: 'post',
    requireAuth: true,
    handler: ({ jwt, body }) => removeTypes(jwt.account_id, body),
})
