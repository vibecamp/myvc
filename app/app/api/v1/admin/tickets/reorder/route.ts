import { defineRoute } from '@/lib/define-route'
import { reorderTypes } from '@/server/ticketTypes'

export const dynamic = 'force-dynamic'

export const { POST } = defineRoute({
    endpoint: '/admin/tickets/reorder',
    method: 'post',
    requireAuth: true,
    handler: ({ jwt, body }) => reorderTypes(jwt.account_id, body),
})
