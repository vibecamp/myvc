import dayjs, { type Dayjs } from './dayjs'
import { fromWallClock } from './timeZones'

type FestivalDates = { start_date: string; end_date: string; time_zone: string }

const dates = new Map<string, Dayjs>()

function startOfDate(date: string, timeZone: string, plusDays: number) {
    const key = `${date} ${plusDays} ${timeZone}`
    const start = dates.get(key) ?? fromWallClock(dayjs.utc(date).add(plusDays, 'day'), timeZone)
    dates.set(key, start)
    return start
}

export function isDuring(festival: FestivalDates, moment: string | Dayjs) {
    const at = dayjs.utc(moment)
    return (
        !at.isBefore(startOfDate(festival.start_date, festival.time_zone, -1)) &&
        at.isBefore(startOfDate(festival.end_date, festival.time_zone, 2))
    )
}

export const festivalOf = <F extends FestivalDates>(
    eventStart: string | Dayjs,
    festivals: readonly F[] | undefined,
) => festivals?.find((f) => isDuring(f, eventStart))

export const upcomingFestival = <F extends FestivalDates>(festivals: readonly F[] | undefined) =>
    festivals?.find((f) => startOfDate(f.end_date, f.time_zone, 1).isAfter(dayjs()))

export const currentFestival = <F extends FestivalDates>(festivals: readonly F[] | undefined) =>
    upcomingFestival(festivals) ?? festivals?.at(-1)

type EventTimes = {
    start_datetime: Dayjs | null
    end_datetime: Dayjs | null
    location_id: string | null
    event_id: string | undefined
}

export function checkInProgressEventOverlap(
    newEvent: EventTimes,
    existingEvent: EventTimes & { start_datetime: Dayjs; event_id: string },
): boolean {
    if (
        !newEvent.start_datetime ||
        !newEvent.location_id ||
        newEvent.location_id !== existingEvent.location_id ||
        (newEvent.event_id && newEvent.event_id === existingEvent.event_id)
    ) {
        return false
    }

    const start1 = newEvent.start_datetime
    const start2 = existingEvent.start_datetime
    const end1 = newEvent.end_datetime ?? start1
    const end2 = existingEvent.end_datetime ?? start2

    // an event without an end is a moment, which can only meet another by sharing its start
    return (start1.isBefore(end2) && start2.isBefore(end1)) || start1.isSame(start2)
}
