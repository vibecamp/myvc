'use client'

import { useState } from 'react'
import { t } from '@/copy/t'
import type { Dayjs } from '@/lib/dayjs'
import { deviceTimeZone, timeZoneOptions, zoneTitle } from '@/lib/timeZones'
import { classNames } from '@/lib/ui'
import Icon from './Icon'
import PickerModal from './PickerModal'

export default function TimeZoneButton(props: {
    value: string
    // the local time, since a zone's name and offset change through the year
    at: Dayjs
    suggestedZone?: string
    onChange: (timeZone: string) => void
    disabled?: boolean
}) {
    const { value, at, suggestedZone, onChange, disabled } = props
    const [open, setOpen] = useState(false)

    return (
        <>
            <button
                type='button'
                className='select-trigger time-zone'
                aria-label={classNames(t('dateTime.timeZone'), value && zoneTitle(at, value))}
                aria-haspopup='dialog'
                disabled={disabled}
                onClick={() => setOpen(true)}
            >
                <span className='value'>
                    {value ? (
                        <span>{zoneTitle(at, value)}</span>
                    ) : (
                        <span className='placeholder'>{t('dateTime.timeZone')}</span>
                    )}
                </span>
                <Icon name='chevron_right' />
            </button>
            <PickerModal
                isOpen={open}
                title={t('dateTime.timeZone')}
                items={open ? timeZoneOptions(at, [value, suggestedZone, deviceTimeZone()]) : []}
                onClose={() => setOpen(false)}
                onChoose={(id) => {
                    setOpen(false)
                    onChange(id)
                }}
            />
        </>
    )
}
