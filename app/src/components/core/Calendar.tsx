'use client'

import { type KeyboardEvent, useEffect, useRef, useState } from 'react'
import { t } from '@/copy/t'
import dayjs, { type Dayjs } from '@/lib/dayjs'
import { classNames } from '@/lib/ui'
import Button from './Button'
import Icon from './Icon'

type Props = {
    value: Dayjs | null
    // the day to open on when none is chosen
    initial: Dayjs
    min?: Dayjs | null
    onChange: (day: Dayjs) => void
    onClear?: () => void
}

const MOVES: Record<string, [number, 'day' | 'month']> = {
    ArrowLeft: [-1, 'day'],
    ArrowRight: [1, 'day'],
    ArrowUp: [-7, 'day'],
    ArrowDown: [7, 'day'],
    PageUp: [-1, 'month'],
    PageDown: [1, 'month'],
}

export default function Calendar({ value, initial, min, onChange, onClear }: Props) {
    // the keys can't focus a day that's switched off
    const allowed = (day: Dayjs) => (min && day.isBefore(min, 'day') ? min : day).startOf('day')
    const [current, setCurrent] = useState(allowed(value ?? initial))
    const grid = useRef<HTMLDivElement>(null)
    const followFocus = useRef(true)
    // biome-ignore lint/correctness/useExhaustiveDependencies: focus follows the day the keys move to
    useEffect(() => {
        if (!followFocus.current) return
        grid.current?.querySelector<HTMLElement>('[tabindex="0"]')?.focus({ preventScroll: true })
    }, [current])

    const today = dayjs().format('YYYY-MM-DD')
    const first = current.startOf('month')
    const days = Array.from({ length: 42 }, (_, i) =>
        first.subtract(first.day(), 'day').add(i, 'day'),
    )
    const go = (months: number) => {
        followFocus.current = false
        setCurrent(allowed(current.add(months, 'month')))
    }
    const onKeyDown = (e: KeyboardEvent) => {
        const move = MOVES[e.key]
        if (!move) return
        e.preventDefault()
        followFocus.current = true
        setCurrent(allowed(current.add(...move)))
    }

    return (
        <div className='calendar'>
            <div className='calendar-header'>
                <button
                    type='button'
                    className='icon-button previous'
                    aria-label={t('calendar.previous')}
                    onClick={() => go(-1)}
                >
                    <Icon name='chevron_right' />
                </button>
                <span aria-live='polite'>{current.format('MMMM YYYY')}</span>
                <button
                    type='button'
                    className='icon-button'
                    aria-label={t('calendar.next')}
                    onClick={() => go(1)}
                >
                    <Icon name='chevron_right' />
                </button>
            </div>
            {/* biome-ignore lint/a11y/noStaticElementInteractions: the keys move between the day buttons inside */}
            <div ref={grid} className='calendar-days' onKeyDown={onKeyDown}>
                {days.slice(0, 7).map((d) => (
                    <span key={d.day()} className='weekday' aria-hidden>
                        {d.format('dd')}
                    </span>
                ))}
                {days.map((d) => (
                    <button
                        type='button'
                        key={d.valueOf()}
                        tabIndex={d.isSame(current, 'day') ? 0 : -1}
                        aria-label={d.format('dddd, MMMM D, YYYY')}
                        aria-pressed={!!value?.isSame(d, 'day')}
                        aria-current={d.format('YYYY-MM-DD') === today ? 'date' : undefined}
                        disabled={!!min && d.isBefore(min, 'day')}
                        className={classNames(!d.isSame(current, 'month') && 'outside')}
                        onClick={() => onChange(d)}
                    >
                        {d.date()}
                    </button>
                ))}
            </div>
            {onClear && value && (
                <Button isBorderless isCompact onClick={onClear}>
                    {t('calendar.clear')}
                </Button>
            )}
        </div>
    )
}
