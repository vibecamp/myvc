import dayjs, { type Dayjs } from './dayjs'

export const DAY = 24 * 60

export const minutesOf = (d: Dayjs) => d.hour() * 60 + d.minute()

export const formatMinutes = (minutes: number) =>
    dayjs.utc(0).add(minutes, 'minute').format('h:mma')

// accepts what people type, like 3, 3p, 330pm, 3:30 pm and 15:30
export function parseTime(text: string, after?: number): number | null {
    const [, h, m = '00', half] =
        text
            .trim()
            .toLowerCase()
            .match(/^(\d{1,2}?)(?::?([0-5]\d))?\s*(?:([ap])\.?(?:m\.?)?)?$/) ?? []
    if (h == null) return null
    const hour = Number(h)
    if (hour > 23 || (half && (hour === 0 || hour > 12))) return null
    const minutes = hour * 60 + Number(m)
    if (h.startsWith('0') || hour > 12) return half === 'p' ? minutes + DAY / 2 : minutes
    const morning = (hour % 12) * 60 + Number(m)
    const evening = morning + DAY / 2
    if (half) return half === 'a' ? morning : evening
    if (after != null) return [morning, evening].find((time) => time > after) ?? morning
    return hour >= 7 && hour < 12 ? morning : evening
}
