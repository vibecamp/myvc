import { defineRoute } from '@/lib/define-route'
import { setPublished } from '@/server/ticketTypes'

export const dynamic = 'force-dynamic'

export const { POST } = defineRoute({
    endpoint: '/admin/tickets/published',
    method: 'post',
    requireAuth: true,
    handler: ({ jwt, body }) => setPublished(jwt.account_id, body),
})
