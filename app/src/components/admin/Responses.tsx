'use client'

import Link from 'next/link'
import type { ApplicationStatus } from '@/contract/route-types'
import { t } from '@/copy/t'
import { useResponses } from '@/hooks/useAdminData'
import { isFirstLoad } from '@/hooks/usePromise'
import { adminResponsePath } from '@/lib/routes'
import Icon from '../core/Icon'

const GROUPS: readonly ApplicationStatus[] = ['pending', 'approved', 'declined']

// names only: each response opens on its own page, however long its answers are
export default function Responses({ applicationId }: { applicationId: string }) {
    const { state } = useResponses(applicationId)
    const responses = state.result?.responses

    if (isFirstLoad(state)) return null
    if (!responses) return <p className='empty-state'>{t('common.failedToLoad')}</p>
    if (responses.length === 0) return <p className='empty-state'>{t('admin.noResponses')}</p>

    const groups = GROUPS.map((status) => ({
        status,
        members: responses.filter((r) => r.status === status),
    })).filter((group) => group.members.length > 0)

    return (
        <div className='status-groups'>
            {groups.map(({ status, members }) => (
                <section key={status}>
                    <h2>{t(`admin.${status}`)}</h2>
                    <div className='list'>
                        {members.map((r) => (
                            <Link
                                key={r.account_id}
                                className='list-row'
                                href={adminResponsePath(applicationId, r.account_id)}
                            >
                                <span className='row-text'>
                                    <span className='title'>{r.name || '—'}</span>
                                </span>
                                {r.twitter_handle && (
                                    <span className='row-note'>@{r.twitter_handle}</span>
                                )}
                                <Icon name='chevron_right' />
                            </Link>
                        ))}
                    </div>
                </section>
            ))}
        </div>
    )
}
