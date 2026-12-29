import { t } from '@/copy/t'
import type { DayjsEvent } from '@/hooks/useStore'
import dayjs, { type Dayjs } from '@/lib/dayjs'
import { isDeviceTime, toWallClock, zoneAbbreviation } from '@/lib/timeZones'

export const formatEventTime = ({
    start_datetime,
    end_datetime,
    time_zone,
}: Pick<DayjsEvent, 'start_datetime' | 'end_datetime' | 'time_zone'>) => {
    const now = toWallClock(dayjs(), time_zone)
    const start = toWallClock(start_datetime, time_zone)
    const end = end_datetime && toWallClock(end_datetime, time_zone)
    const dateAndTime = (d: Dayjs) =>
        d.format(
            now.isSame(d, 'year')
                ? t('events.dateTimeFormatThisYear')
                : t('events.dateTimeFormatOtherYear'),
        )
    const from = dateAndTime(start)
    const to =
        end && (end.isSame(start, 'day') ? end.format(t('events.timeFormat')) : dateAndTime(end))
    const separator = t('events.timeRangeSeparator')

    const zone = zoneAbbreviation(start_datetime, time_zone)
    const endZone = end_datetime && zoneAbbreviation(end_datetime, time_zone)
    // the clocks change during the event
    if (to && endZone !== zone) return `${from} ${zone}${separator}${to} ${endZone}`
    const range = to ? from + separator + to : from
    return [start_datetime, end_datetime].every((d) => !d || isDeviceTime(d, time_zone))
        ? range
        : `${range} ${zone}`
}

export const formatStart = ({
    start_datetime,
    time_zone,
}: Pick<DayjsEvent, 'start_datetime' | 'time_zone'>) => {
    const time = toWallClock(start_datetime, time_zone).format(t('events.compactTimeFormat'))
    return isDeviceTime(start_datetime, time_zone)
        ? time
        : `${time} ${zoneAbbreviation(start_datetime, time_zone)}`
}
