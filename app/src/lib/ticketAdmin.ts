import type { AdminTicketType } from '@/contract/route-types'
import dayjs from './dayjs'

type Grouped = {
    purchase_type_id: string
    festival_id: string
    is_attendance_ticket: boolean
    cap_group: string | null
}

const sameGroup = <T extends Grouped>(type: T, all: readonly T[]): T[] =>
    type.cap_group
        ? all.filter(
              (x) =>
                  x.is_attendance_ticket === type.is_attendance_ticket &&
                  x.festival_id === type.festival_id &&
                  x.cap_group === type.cap_group,
          )
        : [type]

// an add-on sold at different prices per ticket is stored as one row per price, tied by a shared cap group
export const productOf = <T extends Grouped>(type: T, all: readonly T[]): T[] =>
    type.is_attendance_ticket ? [type] : sameGroup(type, all)

export function addonProducts<T extends Grouped>(festivalTypes: readonly T[]): T[][] {
    const seen = new Set<string>()
    const products: T[][] = []
    for (const type of festivalTypes) {
        if (type.is_attendance_ticket || seen.has(type.purchase_type_id)) continue
        const product = productOf(type, festivalTypes)
        for (const x of product) seen.add(x.purchase_type_id)
        products.push(product)
    }
    return products
}

const soldAcross = (types: readonly AdminTicketType[]) => types.reduce((sum, x) => sum + x.sold, 0)

export type SaleNote = 'scheduled' | 'salesClosed' | 'soldOut'

// why something published can't be bought right now, if it can't
export function saleNoteOf(type: AdminTicketType, all: readonly AdminTicketType[]) {
    if (!type.published) return null
    const now = dayjs()
    if (type.available_to && !dayjs(type.available_to).isAfter(now)) return 'salesClosed'
    if (type.available_from && dayjs(type.available_from).isAfter(now)) return 'scheduled'
    if (type.max_available == null) return null
    return soldAcross(sameGroup(type, all)) >= type.max_available ? 'soldOut' : null
}

export type SupplyCap = {
    name: string
    members: AdminTicketType[]
    max: number | null
    sold: number
}

// tickets counted together under one name, like a pretix quota or an Eventbrite ticket section
export function supplyCaps(festivalTypes: readonly AdminTicketType[]): SupplyCap[] {
    const names = new Set(
        festivalTypes.flatMap((x) => (x.is_attendance_ticket && x.cap_group ? [x.cap_group] : [])),
    )
    return [...names].map((name) => {
        const members = festivalTypes.filter((x) => x.is_attendance_ticket && x.cap_group === name)
        return {
            name,
            members,
            max: members[0]?.max_available ?? null,
            sold: soldAcross(members),
        }
    })
}
