'use client'

import { useState } from 'react'
import { t } from '@/copy/t'
import { useStore } from '@/hooks/useStore'
import { parseDollars } from '@/lib/cart'
import { vibefetch } from '@/lib/fetch'
import { MAX_NAME } from '@/lib/limits'
import Input from '../core/Input'
import MoneyInput from '../core/MoneyInput'
import CreateModal from './CreateModal'
import { useValidation } from './form'

export default function CreateTypeModal(props: {
    kind: 'ticket' | 'addon' | null
    festivalId: string
    onClose: () => void
    onCreated: (purchaseTypeId: string) => Promise<void>
}) {
    const { kind, festivalId, onClose, onCreated } = props
    const { jwt } = useStore()
    const v = useValidation()
    const [name, setName] = useState('')
    const [price, setPrice] = useState('')
    const cents = parseDollars(price)

    return (
        <CreateModal
            isOpen={kind != null}
            title={kind === 'addon' ? t('admin.newAddon') : t('admin.newTicket')}
            valid={!!name.trim() && cents != null}
            v={v}
            reset={() => {
                setName('')
                setPrice('')
            }}
            create={async () => {
                const { body } = await vibefetch(jwt, '/admin/tickets/create', 'post', {
                    festival_id: festivalId,
                    is_attendance_ticket: kind === 'ticket',
                    description: name.trim(),
                    price_in_cents: cents ?? 0,
                })
                if (!body) return false
                await onCreated(body.purchase_type_id)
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
                        maxLength={MAX_NAME}
                        error={v.error('name', !name.trim())}
                    />
                    <MoneyInput
                        label={t('admin.price')}
                        value={price}
                        onChange={setPrice}
                        onBlur={v.blur('price')}
                        error={v.error('price', cents == null)}
                    />
                </>
            )}
        </CreateModal>
    )
}
