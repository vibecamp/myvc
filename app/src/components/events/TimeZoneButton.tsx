'use client'

import { useMemo, useState } from 'react'
import { t } from '@/copy/t'
import type { Dayjs } from '@/lib/dayjs'
import { deviceTimeZone, timeZoneOptions, zoneTitle } from '@/lib/timeZones'
import { classNames } from '@/lib/ui'
import Icon from '../core/Icon'
import PickerModal from '../core/PickerModal'

export default function TimeZoneButton(props: {
    value: string | undefined
    // the event's local time, since a zone's name and offset change through the year
    at: Dayjs
    suggested: readonly string[]
    onChange: (timeZone: string) => void
    disabled?: boolean
}) {
    const { value, at, suggested, onChange, disabled } = props
    const [open, setOpen] = useState(false)
    const day = at.format('YYYY-MM-DD')
    const first = [...(value ? [value] : []), ...suggested, deviceTimeZone()].join()
    // biome-ignore lint/correctness/useExhaustiveDependencies: the day stands in for the exact time
    const items = useMemo(
        () => (open ? timeZoneOptions(at, first.split(',')) : []),
        [open, day, first],
    )

    return (
        <>
            <button
                type='button'
                className='select-trigger time-zone'
                aria-label={classNames(
                    t('eventEditor.timeZoneLabel'),
                    value && zoneTitle(at, value),
                )}
                aria-haspopup='dialog'
                disabled={disabled}
                onClick={() => setOpen(true)}
            >
                <span className='value'>
                    {value ? (
                        <span>{zoneTitle(at, value)}</span>
                    ) : (
                        <span className='placeholder'>{t('eventEditor.timeZoneLabel')}</span>
                    )}
                </span>
                <Icon name='chevron_right' />
            </button>
            <PickerModal
                isOpen={open}
                title={t('eventEditor.timeZoneLabel')}
                items={items}
                onClose={() => setOpen(false)}
                onChoose={(id) => {
                    setOpen(false)
                    onChange(id)
                }}
            />
        </>
    )
}
