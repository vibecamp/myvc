'use client'

import { useId } from 'react'
import { t } from '@/copy/t'
import { minutesOf } from '@/lib/clock'
import dayjs, { type Dayjs } from '@/lib/dayjs'
import type { CommonFieldProps } from './_common'
import DateField from './DateField'
import ErrorMessage from './ErrorMessage'
import TimeField from './TimeField'

// the fields show the device's own local time, held in a UTC Dayjs
const toLocal = (iso: string | null | undefined) =>
    iso ? dayjs.utc(dayjs(iso).format('YYYY-MM-DDTHH:mm')) : null
const toIso = (local: Dayjs) => dayjs(local.format('YYYY-MM-DDTHH:mm')).toISOString()

type Props = CommonFieldProps<string | null> & {
    label: string
    min?: string | null
    placeholder?: string
}

export default function DateTimeField(props: Props) {
    const { label, onChange, onBlur, placeholder, error, disabled } = props
    const value = toLocal(props.value)
    const min = toLocal(props.min)
    const id = useId()
    const today = dayjs.utc(dayjs().format('YYYY-MM-DD'))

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
            <div className='date-time-row'>
                <DateField
                    label={t('dateTime.date')}
                    value={value}
                    initial={min ?? today}
                    min={min}
                    placeholder={placeholder ?? t('dateTime.date')}
                    disabled={disabled}
                    onChange={(day) =>
                        onChange(toIso(day.add(value ? minutesOf(value) : 0, 'minute')))
                    }
                    onClear={() => onChange(null)}
                />
                {value && (
                    <TimeField
                        label={t('dateTime.time')}
                        value={minutesOf(value)}
                        initial={0}
                        disabled={disabled}
                        onChange={(m) => onChange(toIso(value.startOf('day').add(m, 'minute')))}
                    />
                )}
            </div>
            <ErrorMessage error={error} />
        </div>
    )
}
