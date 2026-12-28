import { desc, eq, inArray, like, or, sql, TransactionRollbackError } from 'drizzle-orm'
import { z } from 'zod'
import type { AdminTicketType, TicketAdminData } from '@/contract/route-types'
import { db } from '@/db'
import * as s from '@/db/schema'
import type { RouteResult } from '@/lib/define-route'
import { MAX_CAP_NAME, MAX_NAME } from '@/lib/limits'
import { productOf } from '@/lib/ticketAdmin'
import { hasRole } from './roles'

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0]
type Row = typeof s.purchase_type.$inferSelect

// two older columns that nothing in the shop tells apart, so they're always read and written together
const isPublished = (type: Pick<Row, 'sale_enabled' | 'hidden_from_ui'>) =>
    type.sale_enabled && !type.hidden_from_ui
const publishedColumns = (published: boolean) => ({
    sale_enabled: published,
    hidden_from_ui: !published,
})

const iso = (value: string | null) => (value == null ? null : new Date(value).toISOString())

// a type a discount points at can't be deleted without silently changing what that discount covers
async function discountedIds(q: Tx | typeof db): Promise<Set<string>> {
    const [discounts, ticketCodes, addonCodes] = await Promise.all([
        q.select({ id: s.discount.purchase_type_id }).from(s.discount),
        q
            .select({ id: s.discount_code_ticket_type.purchase_type_id })
            .from(s.discount_code_ticket_type),
        q
            .select({ id: s.discount_code_addon_type.purchase_type_id })
            .from(s.discount_code_addon_type),
    ])
    return new Set([...discounts, ...ticketCodes, ...addonCodes].map((r) => r.id))
}

async function removableIds(tx: Tx, ids: string[]): Promise<Set<string>> {
    if (ids.length === 0) return new Set()
    const [sold, discounted] = await Promise.all([
        tx
            .selectDistinct({ id: s.purchase.purchase_type_id })
            .from(s.purchase)
            .where(inArray(s.purchase.purchase_type_id, ids)),
        discountedIds(tx),
    ])
    const used = new Set(sold.map((r) => r.id))
    return new Set(ids.filter((id) => !used.has(id) && !discounted.has(id)))
}

export async function ticketAdminData(accountId: string): Promise<RouteResult<TicketAdminData>> {
    if (!(await hasRole(accountId, 'ticket_editor'))) return [null, 403]
    const [festivals, types, sold, links, exclusions, discounted, applications] = await Promise.all(
        [
            db
                .select({
                    festival_id: s.festival.festival_id,
                    festival_name: s.festival.festival_name,
                    start_date: s.festival.start_date,
                    end_date: s.festival.end_date,
                })
                .from(s.festival)
                .orderBy(desc(s.festival.start_date)),
            db
                .select()
                .from(s.purchase_type)
                .orderBy(s.purchase_type.sort_order, s.purchase_type.description),
            db
                .select({ id: s.purchase.purchase_type_id, total: sql<number>`count(*)::int` })
                .from(s.purchase)
                .groupBy(s.purchase.purchase_type_id),
            db.select().from(s.purchase_type_addon),
            db.select().from(s.purchase_type_addon_exclusion),
            discountedIds(db),
            db
                .select({
                    application_id: s.application_form.application_form_id,
                    festival_id: s.application_form.festival_id,
                    title: s.application_form.title,
                })
                .from(s.application_form)
                .orderBy(s.application_form.created_at),
        ],
    )
    const soldOf = (id: string) => sold.find((r) => r.id === id)?.total ?? 0
    return [
        {
            festivals,
            types: types.map(
                ({ low_income_only: _, sale_enabled, hidden_from_ui, ...t }): AdminTicketType => ({
                    ...t,
                    published: isPublished({ sale_enabled, hidden_from_ui }),
                    available_from: iso(t.available_from),
                    available_to: iso(t.available_to),
                    sold: soldOf(t.purchase_type_id),
                    removable:
                        soldOf(t.purchase_type_id) === 0 && !discounted.has(t.purchase_type_id),
                }),
            ),
            links,
            exclusions,
            applications,
        },
        200,
    ]
}

const idPart = (text: string) =>
    text
        .toUpperCase()
        .replace(/[^A-Z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '')

// ids read like the existing ones, e.g. VIBECAMP_6_CABIN_TICKET
async function freshId(tx: Tx, festivalId: string, name: string): Promise<string> {
    const [festival] = await tx
        .select({ name: s.festival.festival_name })
        .from(s.festival)
        .where(eq(s.festival.festival_id, festivalId))
    const base = `${idPart(festival?.name ?? 'FESTIVAL')}_${idPart(name) || 'TYPE'}`
    const taken = new Set(
        (
            await tx
                .select({ id: s.purchase_type.purchase_type_id })
                .from(s.purchase_type)
                .where(like(s.purchase_type.purchase_type_id, `${base}%`))
        ).map((r) => r.id),
    )
    let id = base
    for (let n = 2; taken.has(id); n++) id = `${base}_${n}`
    return id
}

async function festivalRows(tx: Tx, festivalId: string): Promise<Row[]> {
    return tx.select().from(s.purchase_type).where(eq(s.purchase_type.festival_id, festivalId))
}

async function rowById(tx: Tx, id: string): Promise<Row | undefined> {
    const [row] = await tx
        .select()
        .from(s.purchase_type)
        .where(eq(s.purchase_type.purchase_type_id, id))
    return row
}

async function deleteRows(tx: Tx, ids: string[]) {
    if (ids.length === 0) return
    await tx
        .delete(s.purchase_type_addon)
        .where(
            or(
                inArray(s.purchase_type_addon.ticket_type_id, ids),
                inArray(s.purchase_type_addon.addon_type_id, ids),
            ),
        )
    await tx
        .delete(s.purchase_type_addon_exclusion)
        .where(
            or(
                inArray(s.purchase_type_addon_exclusion.addon_a, ids),
                inArray(s.purchase_type_addon_exclusion.addon_b, ids),
            ),
        )
    await tx.delete(s.purchase_type).where(inArray(s.purchase_type.purchase_type_id, ids))
}

// each pair is stored once, smaller id first
const pair = (a: string, b: string) =>
    a < b ? { addon_a: a, addon_b: b } : { addon_a: b, addon_b: a }

const name = z.string().trim().min(1).max(MAX_NAME)
const cents = z.number().int().min(0).max(10_000_000)
const optionalText = z
    .string()
    .max(10_000)
    .nullable()
    .transform((v) => v?.trim() || null)
const when = z.iso.datetime({ offset: true }).nullable()
const restrictionsInput = z.strictObject({
    window: z
        .strictObject({ from: when, to: when })
        .refine((w) => w.from != null || w.to != null)
        .refine((w) => w.from == null || w.to == null || Date.parse(w.from) < Date.parse(w.to))
        .nullable(),
    approval: z.strictObject({ application_id: z.uuid() }).nullable(),
    per_account: z.strictObject({ max: z.number().int().min(1).max(1000) }).nullable(),
    capped: z
        .discriminatedUnion('kind', [
            z.strictObject({ kind: z.literal('own'), max: z.number().int().min(0).max(1_000_000) }),
            z.strictObject({ kind: z.literal('shared'), supply: z.string().min(1) }),
        ])
        .nullable(),
})
type RestrictionsInput = z.infer<typeof restrictionsInput>

// the columns every type shares; null when the chosen application isn't this festival's
async function restrictionColumns(tx: Tx, festivalId: string, r: RestrictionsInput) {
    if (r.approval) {
        const [form] = await tx
            .select({ festival_id: s.application_form.festival_id })
            .from(s.application_form)
            .where(eq(s.application_form.application_form_id, r.approval.application_id))
        if (form?.festival_id !== festivalId) return null
    }
    return {
        available_from: r.window?.from ?? null,
        available_to: r.window?.to ?? null,
        required_application_form_id: r.approval?.application_id ?? null,
    }
}

const createInput = z.strictObject({
    festival_id: z.uuid(),
    is_attendance_ticket: z.boolean(),
    description: name,
    price_in_cents: cents,
})

export async function createTicketType(
    accountId: string,
    input: unknown,
): Promise<RouteResult<{ purchase_type_id: string }>> {
    if (!(await hasRole(accountId, 'ticket_editor'))) return [null, 403]
    const parsed = createInput.safeParse(input)
    if (!parsed.success) return [null, 400]
    const { festival_id, is_attendance_ticket, description, price_in_cents } = parsed.data
    return db.transaction(async (tx) => {
        const rows = await festivalRows(tx, festival_id)
        const [festival] = await tx
            .select({ id: s.festival.festival_id })
            .from(s.festival)
            .where(eq(s.festival.festival_id, festival_id))
        if (!festival) return [null, 404] as const
        const purchase_type_id = await freshId(tx, festival_id, description)
        const sameKind = rows.filter((r) => r.is_attendance_ticket === is_attendance_ticket)
        // starts as a draft, so nothing reaches the shop before it's set up
        await tx.insert(s.purchase_type).values({
            purchase_type_id,
            festival_id,
            is_attendance_ticket,
            description,
            price_in_cents,
            ...publishedColumns(false),
            max_per_ticket: 1,
            sort_order: Math.max(-1, ...sameKind.map((r) => r.sort_order)) + 1,
        })
        const tickets = rows.filter((r) => r.is_attendance_ticket)
        if (!is_attendance_ticket && tickets.length > 0) {
            // most add-ons go with every ticket, so start there and let the admin take some away
            await tx.insert(s.purchase_type_addon).values(
                tickets.map((t) => ({
                    ticket_type_id: t.purchase_type_id,
                    addon_type_id: purchase_type_id,
                })),
            )
        }
        return [{ purchase_type_id }, 200] as const
    })
}

const ticketInput = z.strictObject({
    purchase_type_id: z.string().min(1),
    description: name,
    price_in_cents: cents,
    details: optionalText,
    additional_info: optionalText,
    restrictions: restrictionsInput,
    addon_prices: z
        .array(z.strictObject({ addon_id: z.string().min(1), price_in_cents: cents.nullable() }))
        .max(200),
})

export async function updateTicket(accountId: string, input: unknown): Promise<RouteResult<null>> {
    if (!(await hasRole(accountId, 'ticket_editor'))) return [null, 403]
    const parsed = ticketInput.safeParse(input)
    if (!parsed.success) return [null, 400]
    const { purchase_type_id: id, restrictions, addon_prices, ...fields } = parsed.data
    try {
        return await db.transaction(async (tx) => {
            const ticket = await rowById(tx, id)
            if (!ticket?.is_attendance_ticket) return [null, 404] as const
            const shared = await restrictionColumns(tx, ticket.festival_id, restrictions)
            if (!shared) return [null, 400] as const
            const capped = restrictions.capped
            let cap_group: string | null = null
            let max_available: number | null = null
            if (capped?.kind === 'own') max_available = capped.max
            if (capped?.kind === 'shared') {
                const rows = await festivalRows(tx, ticket.festival_id)
                // a shared supply's size lives on its members; it's changed from the supply itself
                const member = rows.find(
                    (r) => r.is_attendance_ticket && r.cap_group === capped.supply,
                )
                if (!member) return [null, 400] as const
                cap_group = capped.supply
                max_available = member.max_available
            }
            await tx
                .update(s.purchase_type)
                .set({
                    ...fields,
                    ...shared,
                    cap_group,
                    max_available,
                    max_per_account: restrictions.per_account?.max ?? null,
                })
                .where(eq(s.purchase_type.purchase_type_id, id))
            for (const change of addon_prices) {
                // reread each time, since saving one add-on can add or retire rows another refers to
                const [rows, links, exclusions] = await Promise.all([
                    festivalRows(tx, ticket.festival_id),
                    tx.select().from(s.purchase_type_addon),
                    tx.select().from(s.purchase_type_addon_exclusion),
                ])
                const row = rows.find((r) => r.purchase_type_id === change.addon_id)
                if (!row || row.is_attendance_ticket) tx.rollback()
                const state = addonState(productOf(row as Row, rows), rows, links, exclusions)
                const prices = state.prices.filter((p) => p.ticket_type_id !== id)
                if (change.price_in_cents != null) {
                    prices.push({ ticket_type_id: id, price_in_cents: change.price_in_cents })
                }
                const [, status] = await writeAddon(tx, { ...state, prices })
                if (status !== 200) tx.rollback()
            }
            return [null, 200] as const
        })
    } catch (e) {
        if (e instanceof TransactionRollbackError) return [null, 400]
        throw e
    }
}

const addonInput = z.strictObject({
    purchase_type_ids: z.array(z.string().min(1)).min(1).max(100),
    description: name,
    details: optionalText,
    additional_info: optionalText,
    restrictions: restrictionsInput,
    prices: z
        .array(z.strictObject({ ticket_type_id: z.string().min(1), price_in_cents: cents }))
        .max(500),
    excludes: z.array(z.string().min(1)).max(500),
})

type AddonWrite = z.infer<typeof addonInput>
type Written = readonly [{ purchase_type_ids: string[] } | null, 200 | 400 | 404 | 409]

export async function updateAddon(
    accountId: string,
    input: unknown,
): Promise<RouteResult<{ purchase_type_ids: string[] }>> {
    if (!(await hasRole(accountId, 'ticket_editor'))) return [null, 403]
    const parsed = addonInput.safeParse(input)
    if (!parsed.success) return [null, 400]
    return db.transaction((tx) => writeAddon(tx, parsed.data))
}

// what an add-on looks like now, in the shape a save takes, so one ticket's price can change alone
function addonState(
    product: readonly Row[],
    rows: readonly Row[],
    links: readonly { ticket_type_id: string; addon_type_id: string }[],
    exclusions: readonly { addon_a: string; addon_b: string }[],
): AddonWrite {
    const first = product[0] as Row
    const ids = product.map((v) => v.purchase_type_id)
    const others = exclusions.flatMap((e) =>
        ids.includes(e.addon_a) ? [e.addon_b] : ids.includes(e.addon_b) ? [e.addon_a] : [],
    )
    return {
        purchase_type_ids: ids,
        description: first.description,
        details: first.details,
        additional_info: first.additional_info,
        restrictions: {
            window:
                first.available_from || first.available_to
                    ? { from: iso(first.available_from), to: iso(first.available_to) }
                    : null,
            approval: first.required_application_form_id
                ? { application_id: first.required_application_form_id }
                : null,
            capped: first.max_available != null ? { kind: 'own', max: first.max_available } : null,
            per_account: first.max_per_ticket != null ? { max: first.max_per_ticket } : null,
        },
        prices: links
            .filter((l) => ids.includes(l.addon_type_id))
            .map((l) => ({
                ticket_type_id: l.ticket_type_id,
                price_in_cents:
                    rows.find((r) => r.purchase_type_id === l.addon_type_id)?.price_in_cents ?? 0,
            })),
        excludes: [...new Set(others)],
    }
}

// every check runs before the first write, since returning early doesn't undo a transaction
async function writeAddon(tx: Tx, input: AddonWrite): Promise<Written> {
    const { purchase_type_ids, restrictions, prices, excludes, ...fields } = input
    const first = await rowById(tx, purchase_type_ids[0] ?? '')
    if (!first || first.is_attendance_ticket) return [null, 404]
    const shared = await restrictionColumns(tx, first.festival_id, restrictions)
    const capped = restrictions.capped
    // an add-on's price rows already share one supply, so it can't join another
    if (!shared || capped?.kind === 'shared') return [null, 400]
    const rows = await festivalRows(tx, first.festival_id)
    const variants = productOf(first, rows)
    // someone else changed this add-on's prices since it was opened
    if (
        variants.length !== purchase_type_ids.length ||
        !variants.every((v) => purchase_type_ids.includes(v.purchase_type_id))
    ) {
        return [null, 409]
    }
    const tickets = new Set(
        rows.filter((r) => r.is_attendance_ticket).map((r) => r.purchase_type_id),
    )
    const ticketIds = prices.map((p) => p.ticket_type_id)
    if (!ticketIds.every((t) => tickets.has(t)) || new Set(ticketIds).size !== ticketIds.length) {
        return [null, 400]
    }
    const oldIds = variants.map((v) => v.purchase_type_id)
    const others = new Set<string>()
    for (const ex of excludes) {
        const row = rows.find((r) => r.purchase_type_id === ex)
        if (!row || row.is_attendance_ticket || oldIds.includes(ex)) return [null, 400]
        for (const v of productOf(row, rows)) others.add(v.purchase_type_id)
    }
    // one row per distinct price, reusing rows already at that price so sales stay attached
    const wanted = [...new Set(prices.map((p) => p.price_in_cents))].sort((a, b) => a - b)
    const byPrice = new Map<number, string>()
    const spare = [...variants]
    for (const price of wanted) {
        const i = spare.findIndex((v) => v.price_in_cents === price)
        if (i >= 0) byPrice.set(price, spare.splice(i, 1)[0]?.purchase_type_id ?? '')
    }
    for (const price of wanted) {
        if (byPrice.has(price)) continue
        const reuse = spare.shift()
        byPrice.set(
            price,
            reuse?.purchase_type_id ?? (await freshId(tx, first.festival_id, fields.description)),
        )
        if (!reuse) {
            await tx.insert(s.purchase_type).values({
                purchase_type_id: byPrice.get(price) ?? '',
                festival_id: first.festival_id,
                is_attendance_ticket: false,
                description: fields.description,
                price_in_cents: price,
                sort_order: Math.min(...variants.map((v) => v.sort_order)),
            })
        }
    }
    // an add-on offered with no tickets still exists, so one row always stays
    const kept =
        byPrice.size > 0 ? [...byPrice.values()] : spare.splice(0, 1).map((v) => v.purchase_type_id)
    const removable = await removableIds(
        tx,
        spare.map((v) => v.purchase_type_id),
    )
    // leftover prices that were sold stay, unoffered, so their sales still count against capacity
    const leftover = spare.map((v) => v.purchase_type_id).filter((v) => !removable.has(v))
    const all = [...kept, ...leftover]
    const cap_group = first.cap_group ?? (all.length > 1 ? first.purchase_type_id : null)

    await tx
        .delete(s.purchase_type_addon)
        .where(inArray(s.purchase_type_addon.addon_type_id, [...oldIds, ...kept]))
    await tx
        .delete(s.purchase_type_addon_exclusion)
        .where(
            or(
                inArray(s.purchase_type_addon_exclusion.addon_a, [...oldIds, ...kept]),
                inArray(s.purchase_type_addon_exclusion.addon_b, [...oldIds, ...kept]),
            ),
        )
    await deleteRows(tx, [...removable])

    await tx
        .update(s.purchase_type)
        .set({
            ...fields,
            ...publishedColumns(isPublished(first)),
            ...shared,
            cap_group,
            // an add-on's limit covers all its prices together, and per person means per ticket
            max_available: capped?.kind === 'own' ? capped.max : null,
            max_per_ticket: restrictions.per_account?.max ?? null,
        })
        .where(inArray(s.purchase_type.purchase_type_id, all))
    for (const [price, id] of byPrice) {
        await tx
            .update(s.purchase_type)
            .set({ price_in_cents: price })
            .where(eq(s.purchase_type.purchase_type_id, id))
    }
    if (prices.length > 0) {
        await tx.insert(s.purchase_type_addon).values(
            prices.map((p) => ({
                ticket_type_id: p.ticket_type_id,
                addon_type_id: byPrice.get(p.price_in_cents) ?? '',
            })),
        )
    }

    const pairs = all.flatMap((a) => [...others].map((b) => pair(a, b)))
    if (pairs.length > 0) await tx.insert(s.purchase_type_addon_exclusion).values(pairs)
    return [{ purchase_type_ids: all }, 200]
}

export async function setPublished(accountId: string, input: unknown): Promise<RouteResult<null>> {
    if (!(await hasRole(accountId, 'ticket_editor'))) return [null, 403]
    const parsed = z
        .strictObject({ purchase_type_id: z.string().min(1), published: z.boolean() })
        .safeParse(input)
    if (!parsed.success) return [null, 400]
    const { purchase_type_id, published } = parsed.data
    return db.transaction(async (tx) => {
        const row = await rowById(tx, purchase_type_id)
        if (!row) return [null, 404] as const
        const product = productOf(row, await festivalRows(tx, row.festival_id))
        await tx
            .update(s.purchase_type)
            .set(publishedColumns(published))
            .where(
                inArray(
                    s.purchase_type.purchase_type_id,
                    product.map((v) => v.purchase_type_id),
                ),
            )
        return [null, 200] as const
    })
}

export async function duplicateType(
    accountId: string,
    input: unknown,
): Promise<RouteResult<{ purchase_type_id: string }>> {
    if (!(await hasRole(accountId, 'ticket_editor'))) return [null, 403]
    const parsed = z
        .strictObject({
            purchase_type_id: z.string().min(1),
            suffix: z.string().trim().min(1).max(40),
        })
        .safeParse(input)
    if (!parsed.success) return [null, 400]
    const { purchase_type_id, suffix } = parsed.data
    return db.transaction(async (tx) => {
        const source = await rowById(tx, purchase_type_id)
        if (!source) return [null, 404] as const
        const rows = await festivalRows(tx, source.festival_id)
        const variants = productOf(source, rows)
        const room = MAX_NAME - suffix.length - 1
        const description = `${source.description.slice(0, room).trimEnd()} ${suffix}`
        const [links, exclusions] = await Promise.all([
            tx.select().from(s.purchase_type_addon),
            tx.select().from(s.purchase_type_addon_exclusion),
        ])
        const copies = new Map<string, string>()
        for (const v of variants)
            copies.set(v.purchase_type_id, await freshId(tx, v.festival_id, description))
        const firstCopy = copies.get(variants[0]?.purchase_type_id ?? '') ?? ''
        // a copied ticket joins the same shared limit; a copied add-on gets spots of its own
        const cap_group = source.is_attendance_ticket
            ? source.cap_group
            : source.cap_group
              ? firstCopy
              : null
        await tx.insert(s.purchase_type).values(
            variants.map(({ purchase_type_id: id, ...v }) => ({
                ...v,
                purchase_type_id: copies.get(id) ?? '',
                description,
                cap_group,
                ...publishedColumns(false),
            })),
        )
        const copiedLinks = links.flatMap((l) =>
            source.is_attendance_ticket
                ? l.ticket_type_id === source.purchase_type_id
                    ? [{ ticket_type_id: firstCopy, addon_type_id: l.addon_type_id }]
                    : []
                : copies.has(l.addon_type_id)
                  ? [
                        {
                            ticket_type_id: l.ticket_type_id,
                            addon_type_id: copies.get(l.addon_type_id) ?? '',
                        },
                    ]
                  : [],
        )
        if (copiedLinks.length > 0) await tx.insert(s.purchase_type_addon).values(copiedLinks)
        const copiedExclusions = exclusions.flatMap((e) => {
            const a = copies.get(e.addon_a)
            const b = copies.get(e.addon_b)
            if (a && !b) return [pair(a, e.addon_b)]
            if (b && !a) return [pair(e.addon_a, b)]
            return []
        })
        if (copiedExclusions.length > 0) {
            await tx.insert(s.purchase_type_addon_exclusion).values(copiedExclusions)
        }
        return [{ purchase_type_id: firstCopy }, 200] as const
    })
}

export async function reorderTypes(accountId: string, input: unknown): Promise<RouteResult<null>> {
    if (!(await hasRole(accountId, 'ticket_editor'))) return [null, 403]
    const parsed = z
        .strictObject({ ids: z.array(z.string().min(1)).min(1).max(500) })
        .safeParse(input)
    if (!parsed.success) return [null, 400]
    return db.transaction(async (tx) => {
        const first = await rowById(tx, parsed.data.ids[0] ?? '')
        if (!first) return [null, 404] as const
        const rows = await festivalRows(tx, first.festival_id)
        for (const [index, id] of parsed.data.ids.entries()) {
            const row = rows.find((r) => r.purchase_type_id === id)
            if (!row) return [null, 400] as const
            await tx
                .update(s.purchase_type)
                .set({ sort_order: index })
                .where(
                    inArray(
                        s.purchase_type.purchase_type_id,
                        productOf(row, rows).map((v) => v.purchase_type_id),
                    ),
                )
        }
        return [null, 200] as const
    })
}

export async function removeTypes(accountId: string, input: unknown): Promise<RouteResult<null>> {
    if (!(await hasRole(accountId, 'ticket_editor'))) return [null, 403]
    const parsed = z
        .strictObject({ purchase_type_ids: z.array(z.string().min(1)).min(1).max(100) })
        .safeParse(input)
    if (!parsed.success) return [null, 400]
    const ids = parsed.data.purchase_type_ids
    return db.transaction(async (tx) => {
        await tx
            .select({ id: s.purchase_type.purchase_type_id })
            .from(s.purchase_type)
            .where(inArray(s.purchase_type.purchase_type_id, ids))
            .for('update')
        const removable = await removableIds(tx, ids)
        if (!ids.every((id) => removable.has(id))) return [null, 409] as const
        await deleteRows(tx, ids)
        return [null, 200] as const
    })
}

const supplySize = z.number().int().min(0).max(1_000_000)
const supplyName = z.string().trim().min(1).max(MAX_CAP_NAME)
const supplyInput = z.union([
    z.strictObject({
        festival_id: z.uuid(),
        old_name: z.null(),
        name: supplyName,
        max: supplySize,
        ticket_ids: z.array(z.string().min(1)).min(1).max(200),
    }),
    z.strictObject({
        festival_id: z.uuid(),
        old_name: z.string().min(1),
        name: supplyName,
        max: supplySize.nullable(),
    }),
])

// a shared supply is the name its tickets carry, so saving one renames and resizes them all together
export async function saveSupply(accountId: string, input: unknown): Promise<RouteResult<null>> {
    if (!(await hasRole(accountId, 'ticket_editor'))) return [null, 403]
    const parsed = supplyInput.safeParse(input)
    if (!parsed.success) return [null, 400]
    const supply = parsed.data
    return db.transaction(async (tx) => {
        const rows = await festivalRows(tx, supply.festival_id)
        // supplies are counted by name across the festival, so two can't share one
        const taken = rows.some(
            (r) => r.cap_group === supply.name && r.cap_group !== supply.old_name,
        )
        if (taken) return [null, 409] as const
        const ids = rows
            .filter(
                (r) =>
                    r.is_attendance_ticket &&
                    (supply.old_name == null
                        ? supply.ticket_ids.includes(r.purchase_type_id)
                        : r.cap_group === supply.old_name),
            )
            .map((r) => r.purchase_type_id)
        if (ids.length === 0) return [null, 404] as const
        await tx
            .update(s.purchase_type)
            .set({
                cap_group: supply.max == null ? null : supply.name,
                max_available: supply.max,
            })
            .where(inArray(s.purchase_type.purchase_type_id, ids))
        return [null, 200] as const
    })
}
