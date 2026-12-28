import { vibefetch } from '@/lib/fetch'
import { usePromise } from './usePromise'
import { useStore } from './useStore'

export function useTicketAdmin() {
    const { jwt } = useStore()
    return usePromise(
        async () => (await vibefetch(jwt, '/admin/tickets', 'get', undefined)).body,
        [jwt],
        { cacheKey: `tickets:${jwt}` },
    )
}

export function useApplicationAdmin() {
    const { jwt } = useStore()
    return usePromise(
        async () => (await vibefetch(jwt, '/admin/applications', 'get', undefined)).body,
        [jwt],
        { cacheKey: `applications:${jwt}` },
    )
}

export function useResponses(applicationId: string) {
    const { jwt } = useStore()
    return usePromise(
        async () =>
            (
                await vibefetch(jwt, '/admin/applications/responses', 'post', {
                    application_id: applicationId,
                })
            ).body,
        [jwt, applicationId],
        { cacheKey: `responses:${applicationId}:${jwt}` },
    )
}
