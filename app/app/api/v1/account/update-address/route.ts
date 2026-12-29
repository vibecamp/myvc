import { defineRoute } from '@/lib/define-route'
import { updateAddress } from '@/server/account'

export const dynamic = 'force-dynamic'

export const { PUT } = defineRoute({
    endpoint: '/account/update-address',
    method: 'put',
    requireAuth: true,
    handler: async ({ jwt, body }) => [null, await updateAddress(jwt.account_id, body.address)],
})
