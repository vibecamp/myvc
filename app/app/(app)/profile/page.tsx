'use client'

import { useEffect } from 'react'
import { useNav } from '@/components/NavStack'
import PageLoading from '@/components/PageLoading'
import { useStore } from '@/hooks/useStore'
import { personPath } from '@/lib/routes'

export default function OwnProfilePage() {
    const accountId = useStore().jwtPayload?.account_id
    const { replace } = useNav()

    useEffect(() => {
        if (accountId) replace(personPath(accountId))
    }, [accountId, replace])

    return <PageLoading />
}
