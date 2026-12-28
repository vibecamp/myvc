'use client'

import Link from 'next/link'
import { ROLES } from '@/contract/route-types'
import { t } from '@/copy/t'
import { isFirstLoad, usePromise } from '@/hooks/usePromise'
import { useStore } from '@/hooks/useStore'
import { vibefetch } from '@/lib/fetch'
import { ADMIN_ROLES_ADD_PATH, adminRolesPath } from '@/lib/routes'
import ButtonLink from '../core/ButtonLink'
import Icon from '../core/Icon'
import PageLoading from '../PageLoading'

export default function RolesPage() {
    const store = useStore()
    const admins = usePromise(
        async () => (await vibefetch(store.jwt, '/admin/roles', 'get', undefined)).body,
        [store.jwt],
    )

    const data = admins.state.result
    if (isFirstLoad(admins.state)) return <PageLoading />
    if (!data) return <PageLoading error />

    return (
        <div className='page admin-page'>
            <div className='roles-toolbar'>
                <ButtonLink href={ADMIN_ROLES_ADD_PATH} isPrimary isCompact isInline>
                    <Icon name='add' />
                    {t('admin.newTeamMember')}
                </ButtonLink>
            </div>
            <table className='roles-table'>
                <thead>
                    <tr>
                        <th scope='col' className='name-column'>
                            {t('profile.nameLabel')}
                        </th>
                        <th scope='col' className='email-column'>
                            {t('admin.email')}
                        </th>
                        <th scope='col' className='roles-column'>
                            {t('admin.roles')}
                        </th>
                    </tr>
                </thead>
                <tbody>
                    {data.admins.map((a) => (
                        <tr key={a.account_id}>
                            <td>
                                <Link
                                    className='row-link'
                                    href={adminRolesPath(a.account_id)}
                                    aria-label={a.name || a.email_address}
                                    title={a.name || undefined}
                                >
                                    {a.name}
                                </Link>
                                <span className='email-inline' title={a.email_address}>
                                    {a.email_address}
                                </span>
                            </td>
                            <td className='email-column' title={a.email_address}>
                                {a.email_address}
                            </td>
                            <td>
                                {ROLES.filter((r) => a.roles.includes(r)).map((r) => (
                                    <span key={r} className='role-line'>
                                        {t(`role.${r}`)}
                                    </span>
                                ))}
                            </td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    )
}
