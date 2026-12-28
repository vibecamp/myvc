'use client'

import { useId } from 'react'
import { t } from '@/copy/t'
import type { SupplyCap } from '@/lib/ticketAdmin'
import Input from '../core/Input'
import Select from '../core/Select'
import { MAX_SUPPLY, soldText, type Validation, wholeNumber } from './form'

// both amounts are kept while switching, and only the chosen one is saved
export type CapDraft = { shared: boolean; max: string; supply: string }

export default function CapChoice(props: {
    value: CapDraft
    onChange: (value: CapDraft) => void
    supplies: readonly SupplyCap[]
    typeId: string
    sold: number
    v: Validation
}) {
    const { value, onChange, supplies, typeId, sold, v } = props
    const id = useId()
    const supply = supplies.find((x) => x.name === value.supply)
    // a ticket's own sales count against a cap from the moment it joins
    const joining = supply && !supply.members.some((x) => x.purchase_type_id === typeId)

    const own = (label: { label: string } | { labelledBy: string }) => (
        <div>
            <Input
                {...label}
                value={value.max}
                onChange={(max) => onChange({ ...value, max, shared: false })}
                onBlur={value.shared ? undefined : v.blur('cap')}
                inputMode='numeric'
                placeholder={t('admin.typeNumber')}
                error={v.error(
                    'cap',
                    !value.shared && wholeNumber(value.max, 0, MAX_SUPPLY) == null,
                )}
            />
            {!value.shared && sold > 0 && <p className='muted'>{soldText(sold, null)}</p>}
        </div>
    )
    if (supplies.length === 0) return own({ label: t('admin.maximum') })

    const option = (shared: boolean, labelId: string, label: string) => (
        <label>
            <input
                type='radio'
                className='radio'
                name={id}
                checked={value.shared === shared}
                onChange={() => onChange({ ...value, shared })}
            />
            <span id={labelId}>{label}</span>
        </label>
    )
    return (
        <div className='cap-choice' role='radiogroup' aria-label={t('restriction.capped')}>
            {option(false, `${id}-own`, t('admin.individualCap'))}
            {own({ labelledBy: `${id}-own` })}
            {option(true, `${id}-shared`, t('admin.sharedCap'))}
            <div>
                <Select
                    labelledBy={`${id}-shared`}
                    value={value.supply}
                    placeholder={t('admin.selectCap')}
                    options={supplies.map((x) => ({ id: x.name, title: x.name }))}
                    onChange={(name) => onChange({ ...value, supply: name, shared: true })}
                    error={v.error('supply', value.shared && !supply)}
                />
                {value.shared && supply && (
                    <p className='muted'>
                        {soldText(supply.sold + (joining ? sold : 0), supply.max)}
                    </p>
                )}
            </div>
        </div>
    )
}
