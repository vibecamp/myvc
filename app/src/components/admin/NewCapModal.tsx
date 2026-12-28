'use client'

import { useState } from 'react'
import type { AdminTicketType } from '@/contract/route-types'
import { t } from '@/copy/t'
import { useStore } from '@/hooks/useStore'
import { vibefetch } from '@/lib/fetch'
import { MAX_CAP_NAME } from '@/lib/limits'
import Input from '../core/Input'
import Select from '../core/Select'
import CreateModal from './CreateModal'
import { MAX_SUPPLY, useValidation, wholeNumber } from './form'

export default function NewCapModal(props: {
    isOpen: boolean
    festivalId: string
    tickets: readonly AdminTicketType[]
    onClose: () => void
    onCreated: (name: string) => Promise<void>
}) {
    const { isOpen, festivalId, tickets, onClose, onCreated } = props
    const { jwt } = useStore()
    const v = useValidation()
    const [name, setName] = useState('')
    const [max, setMax] = useState('')
    const [ticketIds, setTicketIds] = useState<string[]>([])
    const size = wholeNumber(max, 0, MAX_SUPPLY)

    return (
        <CreateModal
            isOpen={isOpen}
            title={t('admin.newCap')}
            valid={!!name.trim() && size != null && ticketIds.length > 0}
            v={v}
            reset={() => {
                setName('')
                setMax('')
                setTicketIds([])
            }}
            create={async () => {
                const { status } = await vibefetch(jwt, '/admin/tickets/supply', 'post', {
                    festival_id: festivalId,
                    old_name: null,
                    name: name.trim(),
                    max: size ?? 0,
                    ticket_ids: ticketIds,
                })
                if (status !== 200) return false
                await onCreated(name.trim())
                return true
            }}
            onClose={onClose}
        >
            {() => (
                <>
                    <Input
                        label={t('profile.nameLabel')}
                        value={name}
                        onChange={setName}
                        onBlur={v.blur('name')}
                        maxLength={MAX_CAP_NAME}
                        error={v.error('name', !name.trim())}
                    />
                    <Input
                        label={t('admin.maximum')}
                        value={max}
                        onChange={setMax}
                        onBlur={v.blur('max')}
                        inputMode='numeric'
                        placeholder={t('admin.typeNumber')}
                        error={v.error('max', size == null)}
                    />
                    <Select
                        multiple
                        label={t('admin.tickets')}
                        placeholder={t('admin.selectTickets')}
                        value={ticketIds}
                        // a ticket already under another cap moves to this one, so its current cap shows
                        options={tickets.map((x) => ({
                            id: x.purchase_type_id,
                            title: x.description,
                            note: x.cap_group ?? undefined,
                        }))}
                        onChange={setTicketIds}
                        error={v.error('tickets', ticketIds.length === 0)}
                    />
                </>
            )}
        </CreateModal>
    )
}
