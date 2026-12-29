'use client'

import { type KeyboardEvent, useEffect, useId, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { t } from '@/copy/t'
import useAnchoredMenu from '@/hooks/useAnchoredMenu'
import { minutesOf, parseTime } from '@/lib/clock'
import type { Dayjs } from '@/lib/dayjs'
import { classNames } from '@/lib/ui'

export type TimeOption = { at: Dayjs; note?: string }

const QUARTER_HOURS = Array.from({ length: 24 * 4 }, (_, i) => i * 15)

type Props = {
    label: string
    value: Dayjs | null
    // the day a time lands on and where the list opens, when none is chosen
    initial: Dayjs
    options?: readonly TimeOption[]
    // on the same day, settles whether a typed 3 means morning or afternoon
    after?: Dayjs | null
    onChange: (at: Dayjs) => void
    isInvalid?: boolean
    disabled?: boolean
}

export default function TimeField(props: Props) {
    const { label, value, initial, after, onChange, isInvalid, disabled } = props
    const current = value ?? initial
    const day = current.startOf('day')
    const options =
        props.options ?? QUARTER_HOURS.map((m): TimeOption => ({ at: day.add(m, 'minute') }))
    const id = useId()
    const { anchor, menu, open, setOpen } = useAnchoredMenu<HTMLInputElement>()
    const [draft, setDraft] = useState<string | null>(null)
    const [active, setActive] = useState(0)
    // a finger gets the list first, and the keyboard only on a second tap
    const [keyboard, setKeyboard] = useState(true)
    const switching = useRef(false)

    const isChosen = (at: Dayjs) => !!value?.isSame(at, 'minute')
    const typed = (text: string) => {
        const minutes = parseTime(text, after?.isSame(day, 'day') ? minutesOf(after) : undefined)
        return minutes == null ? null : day.add(minutes, 'minute')
    }
    const nearest = (at: Dayjs) => {
        const exact = options.findIndex((o) => o.at.isSame(at, 'minute'))
        if (exact >= 0) return exact
        const gaps = options.map((o) => Math.abs(minutesOf(o.at) - minutesOf(at)))
        return gaps.indexOf(Math.min(...gaps))
    }
    const show = () => {
        setActive(nearest(current))
        setOpen(true)
    }
    const choose = (at: Dayjs | null | undefined) => {
        setDraft(null)
        setOpen(false)
        if (at && !isChosen(at)) onChange(at)
    }

    useEffect(() => {
        const el = menu.current
        const row = el?.children[active]
        if (!open || !el || !(row instanceof HTMLElement)) return
        el.scrollTop = row.offsetTop - (el.clientHeight - row.offsetHeight) / 2
    }, [open, active, menu])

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
            if (draft != null) choose(typed(draft))
            else if (open) choose(options[active]?.at)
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
                ref={anchor}
                type='text'
                role='combobox'
                className='date-control time'
                aria-label={label}
                aria-autocomplete='none'
                aria-haspopup='listbox'
                aria-expanded={open}
                aria-invalid={isInvalid}
                aria-controls={`${id}-menu`}
                aria-activedescendant={open ? `${id}-${active}` : undefined}
                autoComplete='off'
                placeholder={t('dateTime.time')}
                disabled={disabled}
                readOnly={!keyboard}
                value={draft ?? value?.format('h:mma') ?? ''}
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
                    const at = typed(e.target.value)
                    if (at) setActive(nearest(at))
                }}
                onKeyDown={onKeyDown}
                onBlur={(e) => {
                    if (switching.current) e.stopPropagation()
                    else choose(draft == null ? null : typed(draft))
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
                            key={option.at.valueOf()}
                            id={`${id}-${index}`}
                            type='button'
                            role='option'
                            tabIndex={-1}
                            aria-selected={isChosen(option.at)}
                            className={classNames(index === active && 'active')}
                            onClick={() => choose(option.at)}
                        >
                            <span className='title'>{option.at.format('h:mma')}</span>
                            {option.note && <span className='note'>{option.note}</span>}
                        </button>
                    ))}
                </div>
            )}
        </>
    )
}
