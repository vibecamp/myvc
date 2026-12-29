'use client'

import { type KeyboardEvent, useCallback, useEffect, useId, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import useAnchoredMenu from '@/hooks/useAnchoredMenu'
import { DAY, formatMinutes, parseTime } from '@/lib/clock'
import { classNames } from '@/lib/ui'

// minutes since midnight, running past 24 hours for times on the following day
export type TimeOption = { minutes: number; note?: string }

export const EVERY_QUARTER_HOUR: readonly TimeOption[] = Array.from(
    { length: DAY / 15 },
    (_, i) => ({ minutes: i * 15 }),
)

type Props = {
    label: string
    value: number | null
    // where the list opens when no time is chosen
    initial: number
    options?: readonly TimeOption[]
    // settles whether a typed 3 means morning or afternoon
    after?: number
    // a listed time says which day it's on, a typed one doesn't
    onChange: (minutes: number, listed: boolean) => void
    placeholder?: string
    disabled?: boolean
    className?: string
}

export default function TimeField(props: Props) {
    const { label, value, initial, options = EVERY_QUARTER_HOUR, after, onChange } = props
    const { placeholder, disabled, className } = props
    const id = useId()
    const field = useRef<HTMLInputElement>(null)
    const menu = useRef<HTMLDivElement>(null)
    const [open, setOpen] = useState(false)
    const [draft, setDraft] = useState<string | null>(null)
    const [active, setActive] = useState(0)
    // a finger gets the list first, and the keyboard only on a second tap
    const [keyboard, setKeyboard] = useState(true)
    const switching = useRef(false)
    const close = useCallback(() => setOpen(false), [])
    useAnchoredMenu({ open, anchor: field, menu, onClose: close })

    const nearest = (minutes: number) => {
        const gaps = options.map((o) => Math.abs((o.minutes % DAY) - minutes))
        return gaps.indexOf(Math.min(...gaps))
    }
    const show = () => {
        setActive(nearest(value ?? initial))
        setOpen(true)
    }
    const choose = (minutes: number | null | undefined, listed = false) => {
        setDraft(null)
        setOpen(false)
        if (minutes != null && (listed || minutes !== value)) onChange(minutes, listed)
    }

    useEffect(() => {
        const el = menu.current
        const row = el?.children[active]
        if (!open || !el || !(row instanceof HTMLElement)) return
        el.scrollTop = row.offsetTop - (el.clientHeight - row.offsetHeight) / 2
    }, [open, active])

    const onKeyDown = (e: KeyboardEvent) => {
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault()
            if (!open) return show()
            setDraft(null)
            const next = active + (e.key === 'ArrowDown' ? 1 : -1)
            setActive(Math.min(options.length - 1, Math.max(0, next)))
        } else if (e.key === 'Enter') {
            // otherwise it would submit the form around it
            e.preventDefault()
            if (draft != null) choose(parseTime(draft, after))
            else if (open) choose(options[active]?.minutes, true)
            else show()
        } else if (e.key === 'Escape' && (open || draft != null)) {
            e.preventDefault()
            e.stopPropagation()
            choose(null)
        }
    }

    return (
        <>
            <input
                ref={field}
                type='text'
                role='combobox'
                className={classNames('date-control time', className)}
                aria-label={label}
                aria-autocomplete='none'
                aria-haspopup='listbox'
                aria-expanded={open}
                aria-controls={`${id}-menu`}
                aria-activedescendant={open ? `${id}-${active}` : undefined}
                autoComplete='off'
                placeholder={placeholder}
                disabled={disabled}
                readOnly={!keyboard}
                value={draft ?? (value == null ? '' : formatMinutes(value))}
                onPointerDown={(e) => {
                    if (document.activeElement !== e.currentTarget)
                        flushSync(() => setKeyboard(e.pointerType === 'mouse'))
                }}
                onClick={(e) => {
                    const el = e.currentTarget
                    if (!open) show()
                    else if (!keyboard) {
                        switching.current = true
                        flushSync(() => setKeyboard(true))
                        el.blur()
                        el.focus()
                        switching.current = false
                    }
                    el.select()
                }}
                onChange={(e) => {
                    setDraft(e.target.value)
                    setOpen(true)
                    const typed = parseTime(e.target.value, after)
                    if (typed != null) setActive(nearest(typed))
                }}
                onKeyDown={onKeyDown}
                onBlur={(e) => {
                    if (switching.current) e.stopPropagation()
                    else choose(draft == null ? null : parseTime(draft, after))
                }}
            />
            {open && (
                <div
                    ref={menu}
                    id={`${id}-menu`}
                    popover='manual'
                    role='listbox'
                    aria-label={label}
                    className='select-menu time-menu'
                    // focus stays in the field, so a press here doesn't blur it and close the menu first
                    onMouseDown={(e) => e.preventDefault()}
                >
                    {options.map((option, index) => (
                        <button
                            key={option.minutes}
                            id={`${id}-${index}`}
                            type='button'
                            role='option'
                            tabIndex={-1}
                            aria-selected={option.minutes % DAY === value}
                            className={classNames(index === active && 'active')}
                            onClick={() => choose(option.minutes, true)}
                        >
                            <span className='title'>{formatMinutes(option.minutes)}</span>
                            {option.note && <span className='note'>{option.note}</span>}
                        </button>
                    ))}
                </div>
            )}
        </>
    )
}
