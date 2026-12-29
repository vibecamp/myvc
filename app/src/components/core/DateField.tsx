'use client'

import { useCallback, useRef, useState } from 'react'
import useAnchoredMenu from '@/hooks/useAnchoredMenu'
import type { Dayjs } from '@/lib/dayjs'
import { classNames } from '@/lib/ui'
import Calendar from './Calendar'

type Props = {
    label: string
    value: Dayjs | null
    initial: Dayjs
    min?: Dayjs | null
    onChange: (day: Dayjs) => void
    onClear?: () => void
    placeholder?: string
    disabled?: boolean
    className?: string
}

export default function DateField(props: Props) {
    const { label, value, initial, min, onChange, onClear, placeholder, disabled, className } =
        props
    const trigger = useRef<HTMLButtonElement>(null)
    const menu = useRef<HTMLDivElement>(null)
    const [open, setOpen] = useState(false)
    const close = useCallback(() => setOpen(false), [])
    useAnchoredMenu({ open, anchor: trigger, menu, onClose: close })

    const finish = () => {
        setOpen(false)
        trigger.current?.focus()
    }

    return (
        <>
            <button
                ref={trigger}
                type='button'
                className={classNames('date-control', !value && 'empty', className)}
                aria-label={classNames(label, value?.format('MMMM D, YYYY'))}
                aria-haspopup='dialog'
                aria-expanded={open}
                disabled={disabled}
                onClick={() => setOpen(!open)}
            >
                {value ? value.format('MMM D, YYYY') : placeholder}
            </button>
            {open && (
                <div
                    ref={menu}
                    popover='manual'
                    role='dialog'
                    aria-label={label}
                    className='calendar-menu'
                    onKeyDown={(e) => {
                        if (e.key !== 'Escape') return
                        // keeps the same press from also closing a modal behind the calendar
                        e.preventDefault()
                        e.stopPropagation()
                        finish()
                    }}
                    onBlur={(e) => {
                        const to = e.relatedTarget
                        if (to && !e.currentTarget.contains(to) && to !== trigger.current) close()
                    }}
                >
                    <Calendar
                        value={value}
                        initial={initial}
                        min={min}
                        onChange={(day) => {
                            finish()
                            onChange(day)
                        }}
                        onClear={
                            onClear &&
                            (() => {
                                finish()
                                onClear()
                            })
                        }
                    />
                </div>
            )}
        </>
    )
}
