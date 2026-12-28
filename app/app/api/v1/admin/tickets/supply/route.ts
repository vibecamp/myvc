import { defineRoute } from '@/lib/define-route'
import { saveSupply } from '@/server/ticketTypes'

export const dynamic = 'force-dynamic'

export const { POST } = defineRoute({
    endpoint: '/admin/tickets/supply',
    method: 'post',
    requireAuth: true,
    handler: ({ jwt, body }) => saveSupply(jwt.account_id, body),
})
