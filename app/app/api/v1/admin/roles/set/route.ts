import { defineRoute } from '@/lib/define-route'
import { setRoles } from '@/server/roles'

export const dynamic = 'force-dynamic'

export const { POST } = defineRoute({
    endpoint: '/admin/roles/set',
    method: 'post',
    requireAuth: true,
    handler: ({ jwt, body }) => setRoles(jwt.account_id, body),
})
