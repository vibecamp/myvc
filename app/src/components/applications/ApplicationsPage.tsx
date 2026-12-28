'use client'

import Link from 'next/link'
import { t } from '@/copy/t'
import { useStore } from '@/hooks/useStore'
import { applicationPath } from '@/lib/routes'
import Icon from '../core/Icon'

export default function ApplicationsPage() {
    const store = useStore()
    // the ones still waiting to be filled out come first
    const applications = (store.accountInfo.state.result?.applications ?? []).toSorted(
        (a, b) => Number(a.status != null) - Number(b.status != null),
    )

    return (
        <div className='page narrow'>
            {applications.length === 0 ? (
                <p className='empty-state'>{t('applications.none')}</p>
            ) : (
                <div className='list'>
                    {applications.map((a) => (
                        <Link
                            key={a.application_id}
                            className='list-row'
                            href={applicationPath(a.application_id)}
                        >
                            <span className='row-text'>
                                <span className='title'>{a.title}</span>
                            </span>
                            <span className='row-note'>
                                {t(`applications.status.${a.status ?? 'open'}`)}
                            </span>
                            <Icon name='chevron_right' />
                        </Link>
                    ))}
                </div>
            )}
        </div>
    )
}
