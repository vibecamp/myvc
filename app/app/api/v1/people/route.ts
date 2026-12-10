import { defineRoute } from '@/lib/define-route'
import { getJwtPayload } from '@/server/auth'
import { getPeople } from '@/server/profiles'

export const dynamic = 'force-dynamic'

export const { GET } = defineRoute({
    endpoint: '/people',
    method: 'get',
    requireAuth: false,
    handler: async ({ req }) => [
        { people: await getPeople((await getJwtPayload(req))?.account_id) },
        200,
    ],
})
