import { eq, inArray } from 'drizzle-orm'
import { afterAll, beforeAll, expect, it } from 'vitest'
import { db } from '@/db'
import * as s from '@/db/schema'
import dayjs from '@/lib/dayjs'
import { getPeople, giftTicket } from '@/server/profiles'

const tag = `profiles-test-${Date.now()}`
const day = (offset: number) => dayjs.utc().add(offset, 'day').format('YYYY-MM-DD')
const accounts: string[] = []
let festivalId = ''
let siteId = ''
let imageId = ''
const achievementId = `test_${Date.now()}`
const ticketType = `${tag}-ticket`
const addonType = `${tag}-addon`

async function person(name: string, visibility?: 'private' | 'ticket_holders' | 'public') {
    const account = (
        await db
            .insert(s.account)
            .values({ email_address: `${name}-${tag}@example.invalid` })
            .returning({ id: s.account.account_id })
    )[0]
    if (!account) throw new Error('account insert returned nothing')
    accounts.push(account.id)
    await db
        .insert(s.attendee)
        .values({ name, associated_account_id: account.id, is_primary_for_account: true })
    if (visibility) await db.insert(s.profile).values({ account_id: account.id, visibility })
    return account.id
}

async function ticket(accountId: string, parent?: string) {
    const row = (
        await db
            .insert(s.purchase)
            .values({
                purchase_type_id: parent ? addonType : ticketType,
                owned_by_account_id: accountId,
                parent_purchase_id: parent,
            })
            .returning({ id: s.purchase.purchase_id })
    )[0]
    if (!row) throw new Error('purchase insert returned nothing')
    return row.id
}

beforeAll(async () => {
    const site = (
        await db
            .insert(s.festival_site)
            .values({ festival_site_name: tag, location: [0, 0], time_zone: 'UTC' })
            .returning({ id: s.festival_site.festival_site_id })
    )[0]
    const festival = (
        await db
            .insert(s.festival)
            .values({
                festival_name: tag,
                start_date: day(30),
                end_date: day(33),
                festival_site_id: site?.id ?? '',
            })
            .returning({ id: s.festival.festival_id })
    )[0]
    siteId = site?.id ?? ''
    festivalId = festival?.id ?? ''
    const image = (
        await db.insert(s.image).values({ width: 1, height: 1 }).returning({ id: s.image.image_id })
    )[0]
    imageId = image?.id ?? ''
    await db.insert(s.achievement).values({
        achievement_id: achievementId,
        description: tag,
        image_id: imageId,
        cutout_image_id: imageId,
        sort_order: -Date.now() % 1_000_000_000,
        festival_id: festivalId,
    })
    await db.insert(s.purchase_type).values([
        {
            purchase_type_id: ticketType,
            price_in_cents: 1,
            description: tag,
            festival_id: festivalId,
            is_attendance_ticket: true,
        },
        {
            purchase_type_id: addonType,
            price_in_cents: 1,
            description: tag,
            festival_id: festivalId,
        },
    ])
})

afterAll(async () => {
    await db.delete(s.purchase).where(inArray(s.purchase.purchase_type_id, [ticketType, addonType]))
    await db
        .delete(s.purchase_type)
        .where(inArray(s.purchase_type.purchase_type_id, [ticketType, addonType]))
    await db.delete(s.attendee).where(inArray(s.attendee.associated_account_id, accounts))
    await db.delete(s.account).where(inArray(s.account.account_id, accounts))
    await db.delete(s.achievement).where(eq(s.achievement.achievement_id, achievementId))
    await db.delete(s.festival).where(eq(s.festival.festival_id, festivalId))
    await db.delete(s.festival_site).where(eq(s.festival_site.festival_site_id, siteId))
    await db.delete(s.image).where(eq(s.image.image_id, imageId))
})

it('shows each profile only to the people its visibility allows', async () => {
    const insider = await person('Insider')
    const outsider = await person('Outsider')
    await ticket(insider)
    const open = await person('Open', 'public')
    const circle = await person('Circle', 'ticket_holders')
    const hidden = await person('Hidden', 'private')
    const fresh = await person('Fresh')

    const visibleTo = async (viewer?: string) =>
        new Set(
            (await getPeople(viewer))
                .map((p) => p.account_id)
                .filter((id) => [open, circle, hidden, fresh].includes(id)),
        )

    expect(await visibleTo(insider)).toEqual(new Set([open, circle, fresh]))
    expect(await visibleTo(outsider)).toEqual(new Set([open, fresh]))
    expect(await visibleTo(undefined)).toEqual(new Set([open, fresh]))
    const self = (await getPeople(insider)).find((p) => p.is_self)
    expect(self?.achievements).toContain(achievementId)
})

it('gifts a ticket with its add-ons, only to someone the giver can see', async () => {
    const giver = await person('Giver')
    const recipient = await person('Recipient', 'public')
    const stranger = await person('Stranger', 'private')
    const main = await ticket(giver)
    const addon = await ticket(giver, main)

    await expect(
        giftTicket(giver, { purchase_id: main, recipient_account_id: stranger }),
    ).rejects.toThrow()
    await giftTicket(giver, { purchase_id: main, recipient_account_id: recipient })

    const owners = await db
        .select({ owner: s.purchase.owned_by_account_id })
        .from(s.purchase)
        .where(inArray(s.purchase.purchase_id, [main, addon]))
    expect(owners.map((o) => o.owner)).toEqual([recipient, recipient])
})
