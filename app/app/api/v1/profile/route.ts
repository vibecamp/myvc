import { defineRoute } from '@/lib/define-route'
import { saveProfile } from '@/server/profiles'

export const dynamic = 'force-dynamic'

export const { PUT } = defineRoute({
    endpoint: '/profile',
    method: 'put',
    requireAuth: true,
    handler: async ({ jwt, body }) => [await saveProfile(jwt.account_id, body), 200],
})
