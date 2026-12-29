import dayjs, { type Dayjs } from './dayjs'

const formats = new Map<string, Intl.DateTimeFormat>()

function zoneName(
    instant: Dayjs,
    timeZone: string,
    timeZoneName: 'longOffset' | 'longGeneric' | 'short',
) {
    const key = `${timeZoneName} ${timeZone}`
    let format = formats.get(key)
    if (!format) {
        // an event in a zone this browser is too old to know still has to show
        const known = isTimeZone(timeZone) ? timeZone : 'UTC'
        format = new Intl.DateTimeFormat('en-US', { timeZone: known, timeZoneName })
        formats.set(key, format)
    }
    return (
        format.formatToParts(instant.valueOf()).find((p) => p.type === 'timeZoneName')?.value ?? ''
    )
}

function offsetMinutes(instant: Dayjs, timeZone: string) {
    const [, sign, hours, minutes] =
        zoneName(instant, timeZone, 'longOffset').match(/([+-])(\d+):(\d+)/) ?? []
    return (sign === '-' ? -1 : 1) * (Number(hours ?? 0) * 60 + Number(minutes ?? 0))
}

// a wall clock is the local date and time, held in a UTC Dayjs so the device's own time zone never shifts it
export const toWallClock = (instant: Dayjs, timeZone: string) =>
    instant.utc().add(offsetMinutes(instant, timeZone), 'minute')

// a repeated time means its first pass, or its second when only that one comes after `after`
export function fromWallClock(wallClock: Dayjs, timeZone: string, after?: Dayjs | null) {
    const [before, later] = [-1, 1].map((days) =>
        wallClock.subtract(offsetMinutes(wallClock.add(days, 'day'), timeZone), 'minute'),
    ) as [Dayjs, Dayjs]
    const [first, second] = [before, later].filter((instant) =>
        toWallClock(instant, timeZone).isSame(wallClock),
    )
    // a time the clocks skip moves forward by as much as they did
    if (!first) return before
    return second && after && !first.isAfter(after) ? second : first
}

export const isDeviceTime = (instant: Dayjs, timeZone: string) =>
    offsetMinutes(instant, timeZone) === -instant.toDate().getTimezoneOffset()

export const zoneAbbreviation = (instant: Dayjs, timeZone: string) =>
    zoneName(instant, timeZone, 'short')

export const deviceTimeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone

export function isTimeZone(value: unknown): value is string {
    // bare offsets like +05:00 are valid to newer browsers only, and never change with the seasons
    if (typeof value !== 'string' || !/^[a-z]/i.test(value)) return false
    try {
        Intl.DateTimeFormat('en-US', { timeZone: value })
        return true
    } catch {
        return false
    }
}

const cityOf = (timeZone: string) => (timeZone.split('/').at(-1) ?? timeZone).replaceAll('_', ' ')

// some zones have no name of their own, just an offset
export const zoneTitle = (instant: Dayjs, timeZone: string) =>
    zoneName(instant, timeZone, 'longGeneric')

export function timeZoneOptions(wallClock: Dayjs, first: readonly string[]) {
    const rest = [...Intl.supportedValuesOf('timeZone'), 'UTC'].sort((a, b) =>
        cityOf(a).localeCompare(cityOf(b)),
    )
    return [...new Set([...first.filter(isTimeZone), ...rest])].map((id) => {
        const instant = fromWallClock(wallClock, id)
        const names = [zoneTitle(instant, id), zoneAbbreviation(instant, id)]
        return { id, title: cityOf(id), subtitle: [...new Set(names)].join(', ') }
    })
}

const dates = new Map<string, Dayjs>()

export function startOfDate(date: string, timeZone: string, plusDays = 0) {
    const key = `${date} ${plusDays} ${timeZone}`
    const start = dates.get(key) ?? fromWallClock(dayjs.utc(date).add(plusDays, 'day'), timeZone)
    dates.set(key, start)
    return start
}
