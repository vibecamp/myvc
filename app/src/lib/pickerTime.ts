import dayjs, { type Dayjs } from './dayjs'

// the date picker works in UTC wall-clock time, so the admin's local time is carried through it as such
export const toPicker = (iso: string | null) =>
    iso ? dayjs.utc(dayjs(iso).format('YYYY-MM-DDTHH:mm')) : null

export const fromPicker = (d: Dayjs | null) =>
    d ? dayjs(d.format('YYYY-MM-DDTHH:mm')).toISOString() : null
