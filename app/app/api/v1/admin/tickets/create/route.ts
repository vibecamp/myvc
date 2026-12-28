import { defineRoute } from '@/lib/define-route'
import { createTicketType } from '@/server/ticketTypes'

export const dynamic = 'force-dynamic'

export const { POST } = defineRoute({
    endpoint: '/admin/tickets/create',
    method: 'post',
    requireAuth: true,
    handler: ({ jwt, body }) => createTicketType(jwt.account_id, body),
})
