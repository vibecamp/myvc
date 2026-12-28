'use client'

import Link from 'next/link'
import { useEffect } from 'react'
import type { Role } from '@/contract/route-types'
import { t } from '@/copy/t'
import { isFirstLoad } from '@/hooks/usePromise'
import { useStore } from '@/hooks/useStore'
import { hasRole } from '@/lib/roles'
import { ADMIN_APPLICATIONS_PATH, ADMIN_ROLES_PATH, ADMIN_TICKETS_PATH } from '@/lib/routes'
import Icon, { type IconName } from '../core/Icon'
import { useNav } from '../NavStack'
import PageLoading from '../PageLoading'
import { NoPermission } from './RequireRole'

type Area = { role: Role; href: string; icon: IconName; label: string }

export default function AdminPage() {
    const store = useStore()
    const nav = useNav()
    const roles = store.accountInfo.state.result?.roles
    const candidates: Area[] = [
        { role: 'admin', href: ADMIN_ROLES_PATH, icon: 'shield', label: t('admin.roles') },
        {
            role: 'application_editor',
            href: ADMIN_APPLICATIONS_PATH,
            icon: 'document',
            label: t('admin.applications'),
        },
        {
            role: 'ticket_editor',
            href: ADMIN_TICKETS_PATH,
            icon: 'confirmation_number',
            label: t('admin.tickets'),
        },
    ]
    const areas = candidates.filter((a) => hasRole(roles, a.role))

    const only = areas.length === 1 ? areas[0]?.href : undefined
    useEffect(() => {
        if (only) nav.replace(only)
    }, [nav, only])

    if (isFirstLoad(store.accountInfo.state)) return <PageLoading />
    if (!roles) return <PageLoading error />
    if (areas.length === 0) return <NoPermission />
    if (only) return <PageLoading />

    return (
        <div className='page narrow'>
            <nav className='list' aria-label={t('nav.admin')}>
                {areas.map((area) => (
                    <Link key={area.href} className='list-row' href={area.href}>
                        <Icon name={area.icon} />
                        <span className='row-text'>
                            <span className='title'>{area.label}</span>
                        </span>
                        <Icon name='chevron_right' />
                    </Link>
                ))}
            </nav>
        </div>
    )
}
