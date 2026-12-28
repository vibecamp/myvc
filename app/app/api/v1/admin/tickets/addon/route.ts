import { defineRoute } from '@/lib/define-route'
import { updateAddon } from '@/server/ticketTypes'

export const dynamic = 'force-dynamic'

export const { POST } = defineRoute({
    endpoint: '/admin/tickets/addon',
    method: 'post',
    requireAuth: true,
    handler: ({ jwt, body }) => updateAddon(jwt.account_id, body),
})
