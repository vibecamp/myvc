import { defineRoute } from '@/lib/define-route'
import { giftTicket } from '@/server/profiles'

export const dynamic = 'force-dynamic'

export const { POST } = defineRoute({
    endpoint: '/ticket/gift',
    method: 'post',
    requireAuth: true,
    handler: async ({ jwt, body }) => [await giftTicket(jwt.account_id, body), 200],
})
