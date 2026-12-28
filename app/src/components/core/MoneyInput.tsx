'use client'

import { type ComponentProps, useState } from 'react'
import { parseDollars } from '@/lib/cart'
import Input from './Input'

// anything that could still become an amount, so a half-typed "12." isn't refused
const TYPEABLE = /^\d*(\.\d{0,2})?$/

const grouped = (value: string) => value.replace(/\B(?=(\d{3})+(?!\d))(?<!\.\d*)/g, ',')

type Props = Omit<
    ComponentProps<typeof Input>,
    'type' | 'multiline' | 'inputMode' | 'autoComplete' | 'prefix' | 'placeholder' | 'value'
> & {
    value: string
    // words to show in place of an amount while there isn't one
    emptyText?: string
}

// the value stays plain, like "1250.00"; commas only appear while it isn't being edited
export default function MoneyInput({ value, onChange, onBlur, emptyText, ...rest }: Props) {
    const [editing, setEditing] = useState(false)
    const wordy = !!emptyText && !value && !editing
    return (
        <Input
            {...rest}
            prefix={wordy ? undefined : '$'}
            placeholder={emptyText ?? '0.00'}
            value={editing ? value : grouped(value)}
            inputMode='decimal'
            autoComplete='off'
            onChange={(text) => {
                const plain = text.replace(/[$,\s]/g, '')
                if (TYPEABLE.test(plain)) onChange(plain)
            }}
            onFocus={() => setEditing(true)}
            onBlur={() => {
                setEditing(false)
                const cents = parseDollars(value)
                const tidy = cents == null ? value : (cents / 100).toFixed(2)
                if (tidy !== value) onChange(tidy)
                onBlur?.()
            }}
        />
    )
}
