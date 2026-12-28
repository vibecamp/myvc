import { defineRoute } from '@/lib/define-route'
import { listAdmins } from '@/server/roles'

export const dynamic = 'force-dynamic'

export const { GET } = defineRoute({
    endpoint: '/admin/roles',
    method: 'get',
    requireAuth: true,
    handler: ({ jwt }) => listAdmins(jwt.account_id),
})
