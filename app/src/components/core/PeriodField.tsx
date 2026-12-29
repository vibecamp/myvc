'use client'

import { useId } from 'react'
import { t } from '@/copy/t'
import { minutesOf } from '@/lib/clock'
import dayjs, { type Dayjs } from '@/lib/dayjs'
import { inZone, type Period } from '@/lib/period'
import { fromWallClock, toWallClock } from '@/lib/timeZones'
import type { CommonFieldProps } from './_common'
import DateField from './DateField'
import ErrorMessage from './ErrorMessage'
import TimeField, { type TimeOption } from './TimeField'
import TimeZoneButton from './TimeZoneButton'

type Props = Omit<CommonFieldProps<Period>, 'onChange'> & {
    label: string
    onChange: (period: Period, zoneChosen: boolean) => void
    // the local day and time offered before anything is chosen
    suggested?: Dayjs
    suggestedZone?: string
    // either side can stand alone, so choosing one doesn't fill in or move the other
    openEnded?: boolean
}

const HOUR = 60
const DAY = 24 * HOUR
const DURATIONS = [15, 30, 45, ...Array.from({ length: 46 }, (_, i) => HOUR + i * 30)]

const durationLabel = (minutes: number) =>
    minutes < HOUR
        ? `${minutes} ${t('dateTime.minutes')}`
        : `${minutes / HOUR} ${t(minutes === HOUR ? 'dateTime.hour' : 'dateTime.hours')}`

const withTime = (day: Dayjs, time: Dayjs) => day.startOf('day').add(minutesOf(time), 'minute')

export default function PeriodField(props: Props) {
    const { label, value, onChange, onBlur, suggestedZone, openEnded, error, disabled } = props
    const { time_zone } = value
    const id = useId()

    // the fields read and write wall clocks, while the period itself stays exact
    const wallClock = (moment: Dayjs) => toWallClock(moment, time_zone)
    const startsAt = value.start ? dayjs(value.start) : null
    const endsAt = value.end ? dayjs(value.end) : null
    const start = startsAt && wallClock(startsAt)
    const end = endsAt && wallClock(endsAt)
    const suggested = props.suggested ?? wallClock(dayjs()).startOf('day')
    const startOffered = start ?? suggested
    const endOffered =
        end ??
        (openEnded
            ? startOffered.startOf('day')
            : withTime(startOffered, startOffered.add(HOUR, 'minute')))
    const length = startsAt && endsAt ? endsAt.diff(startsAt, 'minute') : 0

    const set = (nextStart: Dayjs | null, nextEnd: Dayjs | null) =>
        onChange(
            {
                start: nextStart?.toISOString() ?? null,
                end: nextEnd?.toISOString() ?? null,
                time_zone,
            },
            false,
        )
    const setStart = (at: Dayjs) => {
        const moment = fromWallClock(at, time_zone)
        if (openEnded || (startsAt && !endsAt)) return set(moment, endsAt)
        set(moment, moment.add(startsAt ? length : HOUR, 'minute'))
    }
    const setEnd = (at: Dayjs) => {
        const onDay = fromWallClock(at, time_zone, startsAt)
        if (!startsAt) return set(openEnded ? null : onDay.subtract(HOUR, 'minute'), onDay)
        const isLater = onDay.isAfter(startsAt)
        set(startsAt, isLater ? onDay : fromWallClock(at.add(1, 'day'), time_zone, startsAt))
    }

    // within a day of the start, end times count up from it and can run past midnight
    const durations = new Map<number, TimeOption>()
    if (startsAt && length >= 0 && length < DAY) {
        for (const duration of DURATIONS) {
            const at = wallClock(startsAt.add(duration, 'minute'))
            // an hour the clocks repeat would list the same time twice
            if (!durations.has(at.valueOf()))
                durations.set(at.valueOf(), { at, note: durationLabel(duration) })
        }
    }

    return (
        // biome-ignore lint/a11y/useSemanticElements: a fieldset can't be laid out like the fields beside it
        <div
            role='group'
            aria-labelledby={id}
            className='period-field'
            onBlur={(e) => {
                const to = e.relatedTarget
                // the time zone picker is a modal, so it sits outside this field on the page
                if (!e.currentTarget.contains(to) && !to?.closest('dialog.sheet')) onBlur?.()
            }}
        >
            <div id={id} className='label'>
                {label}
            </div>
            <div className='period'>
                <div className='date-time'>
                    <DateField
                        label={t('dateTime.startDate')}
                        value={start}
                        initial={suggested}
                        disabled={disabled}
                        onChange={(day) => setStart(withTime(day, startOffered))}
                        onClear={openEnded ? () => set(null, endsAt) : undefined}
                    />
                    <TimeField
                        label={t('dateTime.startTime')}
                        value={start}
                        initial={startOffered}
                        isInvalid={!!error}
                        disabled={disabled}
                        onChange={setStart}
                    />
                </div>
                <span className='to'>{t('dateTime.to')}</span>
                <div className='date-time'>
                    <DateField
                        label={t('dateTime.endDate')}
                        value={end}
                        initial={startOffered}
                        min={start}
                        disabled={disabled}
                        onChange={(day) => setEnd(withTime(day, endOffered))}
                        onClear={() => set(startsAt, null)}
                    />
                    <TimeField
                        label={t('dateTime.endTime')}
                        value={end}
                        initial={endOffered}
                        options={durations.size > 0 ? [...durations.values()] : undefined}
                        after={start}
                        disabled={disabled}
                        onChange={setEnd}
                    />
                </div>
                <TimeZoneButton
                    value={time_zone}
                    at={start ?? end ?? suggested}
                    suggestedZone={suggestedZone}
                    onChange={(zone) => onChange(inZone(value, zone), true)}
                    disabled={disabled}
                />
            </div>
            <ErrorMessage error={error} />
        </div>
    )
}
