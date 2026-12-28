import { defineRoute } from '@/lib/define-route'
import { updateTicket } from '@/server/ticketTypes'

export const dynamic = 'force-dynamic'

export const { POST } = defineRoute({
    endpoint: '/admin/tickets/ticket',
    method: 'post',
    requireAuth: true,
    handler: ({ jwt, body }) => updateTicket(jwt.account_id, body),
})
