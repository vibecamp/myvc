import { z } from 'zod'
import { inOrder, type Period } from '@/lib/period'
import { isTimeZone } from '@/lib/timeZones'

type WindowColumns = {
    opens_at: string | null
    closes_at: string | null
    time_zone: string | null
}

const iso = (moment: string | null) => (moment ? new Date(moment).toISOString() : null)

// tickets and applications share these columns, which are all empty when there's no window
export const windowOf = ({ opens_at, closes_at, time_zone }: WindowColumns): Period | null =>
    time_zone == null ? null : { start: iso(opens_at), end: iso(closes_at), time_zone }

export const windowColumns = (window: Period | null): WindowColumns => ({
    opens_at: window?.start ?? null,
    closes_at: window?.end ?? null,
    time_zone: window?.time_zone ?? null,
})

const moment = z.iso.datetime({ offset: true }).nullable()

export const windowInput = z
    .strictObject({ start: moment, end: moment, time_zone: z.string().refine(isTimeZone) })
    .refine((w) => w.start != null || w.end != null)
    .refine(inOrder)
    .nullable()
