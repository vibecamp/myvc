'use client'

import Link from 'next/link'
import { useState } from 'react'
import type { AdminApplication } from '@/contract/route-types'
import { fill } from '@/copy/fill'
import { t } from '@/copy/t'
import { useApplicationAdmin } from '@/hooks/useAdminData'
import { useStore } from '@/hooks/useStore'
import dayjs from '@/lib/dayjs'
import { vibefetch } from '@/lib/fetch'
import { MAX_NAME } from '@/lib/limits'
import { adminApplicationPath } from '@/lib/routes'
import Button from '../core/Button'
import Icon from '../core/Icon'
import Input from '../core/Input'
import { useNav } from '../NavStack'
import PageLoading from '../PageLoading'
import CreateModal from './CreateModal'
import FestivalPicker from './FestivalPicker'
import { useValidation } from './form'
import NoteChip from './NoteChip'
import { useFestival } from './useFestival'

export function applicationNote(a: AdminApplication) {
    if (!a.published) return null
    if (a.closes_at && !dayjs(a.closes_at).isAfter(dayjs())) return 'closed'
    return a.opens_at && dayjs(a.opens_at).isAfter(dayjs()) ? 'scheduled' : null
}

export default function ApplicationsAdminPage() {
    const nav = useNav()
    const loaded = useApplicationAdmin()
    const [festival, pickFestival] = useFestival(loaded.state.result?.festivals)
    const [creating, setCreating] = useState(false)

    const data = loaded.state.result
    if (!data) return <PageLoading error={loaded.state.kind !== 'loading'} />
    if (!festival) return <PageLoading error />
    const applications = data.applications.filter((a) => a.festival_id === festival.festival_id)
    const groups = [
        { label: t('admin.published'), members: applications.filter((a) => a.published) },
        { label: t('admin.draft'), members: applications.filter((a) => !a.published) },
    ].filter((group) => group.members.length > 0)

    return (
        <div className='page narrow admin-page'>
            <div className='admin-header'>
                <FestivalPicker
                    festivals={data.festivals}
                    current={festival}
                    onPick={pickFestival}
                />
                <Button isPrimary isCompact isInline onClick={() => setCreating(true)}>
                    <Icon name='add' />
                    {t('admin.newApplication')}
                </Button>
            </div>
            {groups.length === 0 && <p className='empty-state'>{t('admin.noApplications')}</p>}
            <div className='status-groups'>
                {groups.map(({ label, members }) => (
                    <section key={label}>
                        <h2>{label}</h2>
                        <div className='list'>
                            {members.map((a) => {
                                const note = applicationNote(a)
                                return (
                                    <Link
                                        key={a.application_id}
                                        className='list-row'
                                        href={adminApplicationPath(a.application_id)}
                                    >
                                        <span className='row-text'>
                                            <span className='title'>{a.title}</span>
                                        </span>
                                        {a.pending > 0 && (
                                            <span className='row-note'>
                                                {fill(t('admin.pendingCount'), {
                                                    count: a.pending,
                                                })}
                                            </span>
                                        )}
                                        {note && <NoteChip note={note} />}
                                        <Icon name='chevron_right' />
                                    </Link>
                                )
                            })}
                        </div>
                    </section>
                ))}
            </div>
            <NewApplicationModal
                isOpen={creating}
                festivalId={festival.festival_id}
                onClose={() => setCreating(false)}
                onCreated={async (id) => {
                    await loaded.preload()
                    setCreating(false)
                    nav.push(adminApplicationPath(id))
                }}
            />
        </div>
    )
}

function NewApplicationModal(props: {
    isOpen: boolean
    festivalId: string
    onClose: () => void
    onCreated: (applicationId: string) => Promise<void>
}) {
    const { isOpen, festivalId, onClose, onCreated } = props
    const { jwt } = useStore()
    const v = useValidation()
    const [title, setTitle] = useState('')

    return (
        <CreateModal
            isOpen={isOpen}
            title={t('admin.newApplication')}
            valid={!!title.trim()}
            v={v}
            reset={() => setTitle('')}
            create={async () => {
                const { body } = await vibefetch(jwt, '/admin/applications/create', 'post', {
                    festival_id: festivalId,
                    title: title.trim(),
                })
                if (!body) return false
                await onCreated(body.application_id)
                return true
            }}
            onClose={onClose}
        >
            {() => (
                <Input
                    label={t('admin.title')}
                    value={title}
                    onChange={setTitle}
                    onBlur={v.blur('title')}
                    maxLength={MAX_NAME}
                    error={v.error('title', !title.trim())}
                />
            )}
        </CreateModal>
    )
}
