import { defineRoute } from '@/lib/define-route'
import { applicationsOverview } from '@/server/applications'

export const dynamic = 'force-dynamic'

export const { GET } = defineRoute({
    endpoint: '/admin/applications',
    method: 'get',
    requireAuth: true,
    handler: ({ jwt }) => applicationsOverview(jwt.account_id),
})
