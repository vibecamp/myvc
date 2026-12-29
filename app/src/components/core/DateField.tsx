'use client'

import { t } from '@/copy/t'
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
    disabled?: boolean
}

export default function DateField(props: Props) {
    const { label, value, initial, min, onChange, onClear, disabled } = props
    const { anchor, menu, open, setOpen } = useAnchoredMenu<HTMLButtonElement>()

    const finish = () => {
        setOpen(false)
        anchor.current?.focus()
    }

    return (
        <>
            <button
                ref={anchor}
                type='button'
                className={classNames('date-control', !value && 'empty')}
                aria-label={classNames(label, value?.format('MMMM D, YYYY'))}
                aria-haspopup='dialog'
                aria-expanded={open}
                disabled={disabled}
                onClick={() => setOpen(!open)}
            >
                {value ? value.format('MMM D, YYYY') : t('dateTime.date')}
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
                        if (to && !e.currentTarget.contains(to) && to !== anchor.current)
                            setOpen(false)
                    }}
                >
                    <Calendar
                        value={value}
                        initial={initial}
                        min={min}
                        onChange={(day) => {
                            finish()
                            if (!value?.isSame(day, 'day')) onChange(day)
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
