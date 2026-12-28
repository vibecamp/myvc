import { defineRoute } from '@/lib/define-route'
import { ticketAdminData } from '@/server/ticketTypes'

export const dynamic = 'force-dynamic'

export const { GET } = defineRoute({
    endpoint: '/admin/tickets',
    method: 'get',
    requireAuth: true,
    handler: ({ jwt }) => ticketAdminData(jwt.account_id),
})
