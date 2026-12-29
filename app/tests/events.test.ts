import { randomUUID } from 'node:crypto'
import { eq } from 'drizzle-orm'
import { afterAll, expect, it } from 'vitest'
import { db } from '@/db'
import * as s from '@/db/schema'
import dayjs from '@/lib/dayjs'
import { fromWallClock } from '@/lib/timeZones'
import { getAllEvents, saveEvent } from '@/server/events'

const tag = `events-test-${Date.now()}`
const zone = 'America/Los_Angeles'
const [siteId, festivalId, accountId, locationId] = [
    randomUUID(),
    randomUUID(),
    randomUUID(),
    randomUUID(),
]

afterAll(async () => {
    await db.delete(s.event).where(eq(s.event.created_by_account_id, accountId))
    await db.delete(s.location).where(eq(s.location.location_id, locationId))
    await db.delete(s.purchase).where(eq(s.purchase.owned_by_account_id, accountId))
    await db.delete(s.purchase_type).where(eq(s.purchase_type.purchase_type_id, tag))
    await db.delete(s.account).where(eq(s.account.account_id, accountId))
    await db.delete(s.festival).where(eq(s.festival.festival_id, festivalId))
    await db.delete(s.festival_site).where(eq(s.festival_site.festival_site_id, siteId))
})

it("keeps an event's exact time and judges festival dates in the festival's time zone", async () => {
    await db.insert(s.festival_site).values({
        festival_site_id: siteId,
        festival_site_name: tag,
        location: [0, 0],
        time_zone: zone,
    })
    await db.insert(s.festival).values({
        festival_id: festivalId,
        festival_name: tag,
        start_date: '2090-11-02',
        end_date: '2090-11-04',
        festival_site_id: siteId,
    })
    await db
        .insert(s.account)
        .values({ account_id: accountId, email_address: `${tag}@example.invalid` })
    await db.insert(s.purchase_type).values({
        purchase_type_id: tag,
        price_in_cents: 1,
        description: tag,
        festival_id: festivalId,
        is_attendance_ticket: true,
    })
    await db.insert(s.purchase).values({ purchase_type_id: tag, owned_by_account_id: accountId })
    await db.insert(s.event_type).values({ event_type_id: 'UNOFFICIAL' }).onConflictDoNothing()
    await db
        .insert(s.location)
        .values({ location_id: locationId, name: tag, can_host_multiple_events: true })

    const instant = (wallClock: string) => fromWallClock(dayjs.utc(wallClock), zone).toISOString()
    const save = (wallClock: string, time_zone = zone, end: string | null = null) =>
        saveEvent(accountId, {
            event_id: undefined,
            name: wallClock,
            description: '',
            start_datetime: instant(wallClock),
            end_datetime: end && instant(end),
            time_zone,
            location_id: locationId,
            tags: [],
            av_needs: null,
            public: false,
        })

    // the last hour that counts, in UTC already the next day, and after the clocks went back
    expect(await save('2090-11-05T23:30')).toBe(200)
    expect(await save('2090-11-06T00:30')).toBe(400)
    expect(await save('2090-11-03T12:00', 'Nowhere')).toBe(400)
    expect(await save('2090-11-03T12:00', zone, '2090-11-03T11:00')).toBe(400)

    const mine = (await getAllEvents(accountId)).filter(
        (e) => e.created_by_account_id === accountId,
    )
    expect(mine.map((e) => [e.start_datetime, e.time_zone])).toEqual([
        ['2090-11-06T07:30:00.000Z', zone],
    ])
})
