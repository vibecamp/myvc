'use client'

import { type ReactNode, useId } from 'react'
import { t } from '@/copy/t'
import { DAY, minutesOf } from '@/lib/clock'
import type { Dayjs } from '@/lib/dayjs'
import { fromWallClock, toWallClock } from '@/lib/timeZones'
import DateField from './DateField'
import ErrorMessage from './ErrorMessage'
import TimeField, { EVERY_QUARTER_HOUR, type TimeOption } from './TimeField'

type Range = { start: Dayjs | null; end: Dayjs | null }

type Props = {
    label: string
    // exact moments, while everything chosen here is a wall clock in the time zone
    value: Range
    timeZone: string
    // the day and time suggested before anything is chosen
    initial: Dayjs
    onChange: (range: Range) => void
    onBlur?: () => void
    error?: string | false
    disabled?: boolean
    children?: ReactNode
}

const DURATIONS = [15, 30, 45, ...Array.from({ length: 46 }, (_, i) => 60 + i * 30)]

const durationLabel = (minutes: number) =>
    minutes < 60
        ? `${minutes} ${t('dateTime.minutes')}`
        : `${minutes / 60} ${t(minutes === 60 ? 'dateTime.hour' : 'dateTime.hours')}`

export default function DateTimeRange(props: Props) {
    const { label, value, timeZone, initial, onChange, onBlur, error, disabled, children } = props
    const start = value.start && toWallClock(value.start, timeZone)
    const end = value.end && toWallClock(value.end, timeZone)
    const id = useId()

    const moveStart = (next: Dayjs) => {
        const length = value.start && value.end ? value.end.diff(value.start, 'minute') : 60
        const nextEnd = fromWallClock(next, timeZone).add(length, 'minute')
        onChange({ start: next, end: start && !end ? null : toWallClock(nextEnd, timeZone) })
    }
    const startMinutes = start ? minutesOf(start) : 0
    const sameDay = !!start && (!end || end.isSame(start, 'day'))
    const length = value.end?.diff(value.start, 'minute') ?? 0

    // within a day of the start, end times count up from it and can run past midnight
    const listed = new Map<number, TimeOption>()
    if (value.start && start && length >= 0 && length < DAY) {
        for (const duration of DURATIONS) {
            const at = toWallClock(value.start.add(duration, 'minute'), timeZone)
            const minutes = at.diff(start.startOf('day'), 'minute')
            // an hour the clocks repeat would list the same time twice
            if (!listed.has(minutes))
                listed.set(minutes, { minutes, note: durationLabel(duration) })
        }
    }

    const moveEnd = (minutes: number, isListed: boolean) => {
        if (!start || !value.start) return
        const day = (isListed && listed.size > 0) || !end ? start : end
        const next = day.startOf('day').add(minutes, 'minute')
        const isLater = fromWallClock(next, timeZone, value.start).isAfter(value.start)
        onChange({ start, end: isLater ? next : next.add(1, 'day') })
    }

    return (
        // biome-ignore lint/a11y/useSemanticElements: a fieldset can't be laid out like the fields beside it
        <div
            role='group'
            aria-labelledby={id}
            className='date-time-field'
            onBlur={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget)) onBlur?.()
            }}
        >
            <div id={id} className='label'>
                {label}
            </div>
            <div className='date-time-range'>
                <DateField
                    label={t('dateTime.startDate')}
                    className='start-date'
                    value={start}
                    initial={initial}
                    placeholder={t('dateTime.startDate')}
                    disabled={disabled}
                    onChange={(day) => moveStart(day.add(minutesOf(start ?? initial), 'minute'))}
                />
                <TimeField
                    label={t('dateTime.startTime')}
                    className='start-time'
                    value={start && startMinutes}
                    initial={minutesOf(initial)}
                    placeholder={t('dateTime.time')}
                    disabled={disabled}
                    onChange={(m) => moveStart((start ?? initial).startOf('day').add(m, 'minute'))}
                />
                <span className='to'>{t('dateTime.to')}</span>
                <TimeField
                    label={t('dateTime.endTime')}
                    className='end-time'
                    value={end && minutesOf(end)}
                    initial={startMinutes + 60}
                    options={listed.size > 0 ? [...listed.values()] : EVERY_QUARTER_HOUR}
                    after={sameDay ? startMinutes : undefined}
                    placeholder={t('dateTime.time')}
                    disabled={disabled || !start}
                    onChange={moveEnd}
                />
                <DateField
                    label={t('dateTime.endDate')}
                    className='end-date'
                    value={end}
                    initial={start ?? initial}
                    min={start}
                    placeholder={t('dateTime.endDate')}
                    disabled={disabled || !start}
                    onChange={(day) =>
                        onChange({
                            start,
                            end: day.add(end ? minutesOf(end) : startMinutes + 60, 'minute'),
                        })
                    }
                    onClear={() => onChange({ start, end: null })}
                />
                {children}
            </div>
            <ErrorMessage error={error} />
        </div>
    )
}
