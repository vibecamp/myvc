import { defineRoute } from '@/lib/define-route'
import { getAdminAccount } from '@/server/roles'

export const dynamic = 'force-dynamic'

export const { POST } = defineRoute({
    endpoint: '/admin/roles/account',
    method: 'post',
    requireAuth: true,
    handler: ({ jwt, body }) => getAdminAccount(jwt.account_id, body),
})
