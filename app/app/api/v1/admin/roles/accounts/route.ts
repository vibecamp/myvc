import { defineRoute } from '@/lib/define-route'
import { listAccounts } from '@/server/roles'

export const dynamic = 'force-dynamic'

export const { GET } = defineRoute({
    endpoint: '/admin/roles/accounts',
    method: 'get',
    requireAuth: true,
    handler: ({ jwt }) => listAccounts(jwt.account_id),
})
