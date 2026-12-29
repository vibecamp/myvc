import dayjs from './dayjs'
import { fromWallClock, toWallClock } from './timeZones'

// two exact moments, and the zone their dates and times are written in; a missing side is open-ended
export type Period = { start: string | null; end: string | null; time_zone: string }

export const emptyPeriod = (time_zone: string): Period => ({ start: null, end: null, time_zone })

export const inOrder = ({ start, end }: Pick<Period, 'start' | 'end'>) =>
    !start || !end || Date.parse(start) < Date.parse(end)

export function phaseOf(period: Period | null) {
    const now = Date.now()
    if (period?.end && Date.parse(period.end) <= now) return 'over'
    return period?.start && Date.parse(period.start) > now ? 'upcoming' : 'open'
}

// the dates and times stay as written, so the moments they stand for move
export function inZone(period: Period, time_zone: string): Period {
    // a time the clocks repeat doesn't say which pass it was, so an unneeded trip through it could move it
    if (time_zone === period.time_zone) return period
    const move = (moment: string | null, after: string | null) =>
        moment &&
        fromWallClock(
            toWallClock(dayjs(moment), period.time_zone),
            time_zone,
            after ? dayjs(after) : null,
        ).toISOString()
    const start = move(period.start, null)
    return { start, end: move(period.end, start), time_zone }
}
