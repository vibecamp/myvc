'use client'

import Link from 'next/link'
import { t } from '@/copy/t'
import { useTicketAdmin } from '@/hooks/useAdminData'
import { useStore } from '@/hooks/useStore'
import { vibefetch } from '@/lib/fetch'
import { MAX_CAP_NAME } from '@/lib/limits'
import { adminSupplyPath, adminTicketPath } from '@/lib/routes'
import { type SupplyCap, supplyCaps } from '@/lib/ticketAdmin'
import Icon from '../core/Icon'
import Input from '../core/Input'
import { usePageHeader } from '../PageHeader'
import PageLoading from '../PageLoading'
import EditorPage from './EditorPage'
import { AdminCard, MAX_SUPPLY, Section, soldText, wholeNumber } from './form'
import { useEditor } from './useEditor'

type Props = { festivalId: string; name: string }

export default function SupplyPage({ festivalId, name }: Props) {
    const source = useTicketAdmin()
    const types = source.state.result?.types.filter((x) => x.festival_id === festivalId)
    const cap = types && supplyCaps(types).find((x) => x.name === name)
    usePageHeader({ title: cap?.name ?? '' })

    if (!cap) return <PageLoading error={source.state.kind !== 'loading'} />
    return <Editor festivalId={festivalId} cap={cap} source={source} />
}

function Editor(props: {
    festivalId: string
    cap: SupplyCap
    source: ReturnType<typeof useTicketAdmin>
}) {
    const { festivalId, cap, source } = props
    const { jwt } = useStore()
    const editor = useEditor(`cap:${festivalId}:${cap.name}`, {
        name: cap.name,
        max: cap.max?.toString() ?? '',
    })
    const { draft, set, v } = editor
    const name = draft.name.trim()
    const size = wholeNumber(draft.max, 0, MAX_SUPPLY)

    const store = async (changes: { name: string; max: number | null }) =>
        (
            await vibefetch(jwt, '/admin/tickets/supply', 'post', {
                festival_id: festivalId,
                old_name: cap.name,
                ...changes,
            })
        ).status === 200

    return (
        <EditorPage
            editor={editor}
            name={cap.name}
            id={cap.name}
            pathOf={(next) => adminSupplyPath(festivalId, next)}
            source={source}
            send={
                name && size != null
                    ? async () => ((await store({ name, max: size })) ? name : null)
                    : null
            }
            remove={() => store({ name: cap.name, max: null })}
            removeConfirm={t('admin.removeCapConfirm')}
        >
            <AdminCard>
                <Input
                    label={t('profile.nameLabel')}
                    value={draft.name}
                    onChange={(value) => set({ name: value })}
                    onBlur={v.blur('name')}
                    maxLength={MAX_CAP_NAME}
                    error={v.error('name', !name)}
                />
                <Input
                    label={t('admin.maximum')}
                    value={draft.max}
                    onChange={(max) => set({ max })}
                    onBlur={v.blur('max')}
                    inputMode='numeric'
                    placeholder={t('admin.typeNumber')}
                    error={v.error('max', size == null)}
                />
                <p className='muted'>{soldText(cap.sold, size)}</p>
            </AdminCard>

            <Section title={t('admin.tickets')}>
                <div className='list'>
                    {cap.members.map((ticket) => (
                        <Link
                            key={ticket.purchase_type_id}
                            className='list-row'
                            href={adminTicketPath(ticket.purchase_type_id)}
                        >
                            <span className='row-text'>
                                <span className='title'>{ticket.description}</span>
                            </span>
                            <Icon name='chevron_right' />
                        </Link>
                    ))}
                </div>
            </Section>
        </EditorPage>
    )
}
