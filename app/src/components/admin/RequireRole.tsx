'use client'

import type { ReactNode } from 'react'
import type { Role } from '@/contract/route-types'
import { t } from '@/copy/t'
import { isFirstLoad } from '@/hooks/usePromise'
import { useStore } from '@/hooks/useStore'
import { hasRole } from '@/lib/roles'
import PageLoading from '../PageLoading'

export function NoPermission() {
    return (
        <div className='page centered'>
            <p className='muted'>{t('admin.noPermission')}</p>
        </div>
    )
}

export default function RequireRole({ needs, children }: { needs: Role; children: ReactNode }) {
    const { state } = useStore().accountInfo
    if (isFirstLoad(state)) return <PageLoading />
    if (!state.result) return <PageLoading error />
    return hasRole(state.result.roles, needs) ? children : <NoPermission />
}
