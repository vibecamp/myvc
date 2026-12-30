import { randomUUID } from 'node:crypto'
import { eq, inArray } from 'drizzle-orm'
import { afterAll, expect, it } from 'vitest'
import { db } from '@/db'
import * as s from '@/db/schema'
import { CartError } from '@/lib/cart'
import dayjs from '@/lib/dayjs'
import { decideApplication, submitApplication } from '@/server/applications'
import { createCheckoutSession } from '@/server/purchase'

const tag = `applications-test-${Date.now()}`
const siteId = randomUUID()
const festivalId = randomUUID()
const formId = randomUUID()
const buyer = randomUUID()
const editor = randomUUID()

afterAll(async () => {
    await db.delete(s.purchase).where(eq(s.purchase.purchase_type_id, tag))
    await db.delete(s.purchase_type).where(eq(s.purchase_type.purchase_type_id, tag))
    await db
        .delete(s.application_response)
        .where(eq(s.application_response.application_form_id, formId))
    await db.delete(s.application_form).where(eq(s.application_form.application_form_id, formId))
    await db.delete(s.attendee).where(eq(s.attendee.associated_account_id, buyer))
    await db.delete(s.account).where(inArray(s.account.account_id, [buyer, editor]))
    await db.delete(s.festival).where(eq(s.festival.festival_id, festivalId))
    await db.delete(s.festival_site).where(eq(s.festival_site.festival_site_id, siteId))
})

// a wrong quote hash is only noticed once every rule has passed, so nothing reaches Stripe
const checkout = (tickets = 1) =>
    createCheckoutSession(buyer, {
        cart: {
            kind: 'tickets',
            festival_id: festivalId,
            contribution_cents: 0,
            discount_code: null,
            tickets: Array.from({ length: tickets }, () => ({
                key: randomUUID(),
                purchase_type_id: tag,
                addons: [],
            })),
        },
        quote_hash: '',
        request_id: randomUUID(),
        accepted_terms: true,
    }).catch((error: unknown) => (error instanceof CartError ? error.code : error))

it('sells a restricted ticket only to approved applicants, up to its limit per account', async () => {
    await db.insert(s.festival_site).values({
        festival_site_id: siteId,
        festival_site_name: tag,
        location: [0, 0],
        time_zone: 'UTC',
    })
    await db.insert(s.festival).values({
        festival_id: festivalId,
        festival_name: tag,
        start_date: dayjs.utc().add(30, 'day').format('YYYY-MM-DD'),
        end_date: dayjs.utc().add(33, 'day').format('YYYY-MM-DD'),
        festival_site_id: siteId,
    })
    await db.insert(s.account).values([
        { account_id: buyer, email_address: `buyer-${tag}@example.invalid` },
        { account_id: editor, email_address: `editor-${tag}@example.invalid` },
    ])
    await db
        .insert(s.attendee)
        .values({ name: 'Buyer', associated_account_id: buyer, is_primary_for_account: true })
    await db.insert(s.account_role).values({ account_id: editor, role: 'application_editor' })
    await db.insert(s.application_form).values({
        application_form_id: formId,
        festival_id: festivalId,
        title: tag,
        questions: ['Why?'],
        published: true,
    })
    await db.insert(s.purchase_type).values({
        purchase_type_id: tag,
        price_in_cents: 1000,
        description: tag,
        festival_id: festivalId,
        is_attendance_ticket: true,
        sale_enabled: true,
        required_application_form_id: formId,
        max_per_account: 1,
    })
    const approval = { application_id: formId, account_id: buyer, status: 'approved' }

    expect(await checkout()).toBe('invalid_request')
    const answers = [{ question: 'Why?', answer: 'Because' }]
    expect(
        await submitApplication(buyer, { application_id: formId, answers, email_decision: false }),
    ).toEqual([null, 200])
    expect(await checkout()).toBe('invalid_request')

    expect(await decideApplication(buyer, approval)).toEqual([null, 403])
    expect(await decideApplication(editor, approval)).toEqual([null, 200])
    expect(await checkout()).toBe('quote_changed')
    expect(await checkout(2)).toBe('invalid_request')

    await db.insert(s.purchase).values({ purchase_type_id: tag, owned_by_account_id: buyer })
    expect(await checkout()).toBe('invalid_request')
})
