import { randomUUID } from 'node:crypto'
import { and, eq, exists, inArray, isNull, or, sql } from 'drizzle-orm'
import { z } from 'zod'
import type { OwnProfile, PersonJson, ProfileVisibility } from '@/contract/route-types'
import { db } from '@/db'
import * as s from '@/db/schema'
import { invariant } from '@/lib/cart'
import dayjs from '@/lib/dayjs'
import { animationImageId } from '@/lib/routes'
import { isValidTwitterHandle, normalizeTwitterHandle } from '@/lib/twitter'
import { type Crop, normalizePhoto, PHOTO_SIZE } from './photos'
import { deleteImage, storeImage } from './storage'

const VISIBILITIES = ['private', 'ticket_holders', 'public'] as const satisfies ProfileVisibility[]

const today = () => dayjs.utc().format('YYYY-MM-DD')

// "ticket holders" are attendees of the upcoming festival or the one just past, so the circle outlasts each festival
async function circleFestivalIds(): Promise<string[]> {
    const festivals = await db
        .select({
            id: s.festival.festival_id,
            start: s.festival.start_date,
            end: s.festival.end_date,
        })
        .from(s.festival)
    const now = today()
    const upcoming = festivals
        .filter((f) => f.end >= now)
        .sort((a, b) => a.start.localeCompare(b.start))[0]
    const last = festivals.filter((f) => f.end < now).sort((a, b) => b.end.localeCompare(a.end))[0]
    return [upcoming?.id, last?.id].filter((id): id is string => id != null)
}

// festivals each account holds an attendance ticket for
async function attendedFestivals(accountIds: readonly string[]): Promise<Map<string, string[]>> {
    const attended = new Map<string, string[]>()
    if (accountIds.length === 0) return attended
    const rows = await db
        .selectDistinct({
            account_id: s.purchase.owned_by_account_id,
            festival_id: s.purchase_type.festival_id,
        })
        .from(s.purchase)
        .innerJoin(
            s.purchase_type,
            eq(s.purchase.purchase_type_id, s.purchase_type.purchase_type_id),
        )
        .where(
            and(
                inArray(s.purchase.owned_by_account_id, [...accountIds]),
                eq(s.purchase_type.is_attendance_ticket, true),
                eq(s.purchase.is_test_purchase, false),
            ),
        )
    for (const row of rows) {
        if (row.account_id == null) continue
        attended.set(row.account_id, [...(attended.get(row.account_id) ?? []), row.festival_id])
    }
    return attended
}

// each account's achievements in their set display order: everyone's, festival tickets held, and manual grants
async function earnedAchievements(accountIds: readonly string[]): Promise<Map<string, string[]>> {
    const earned = new Map<string, string[]>()
    if (accountIds.length === 0) return earned
    const granted = db
        .select({ one: sql`1` })
        .from(s.account_achievement)
        .where(
            and(
                eq(s.account_achievement.account_id, s.account.account_id),
                eq(s.account_achievement.achievement_id, s.achievement.achievement_id),
            ),
        )
    const ticketed = db
        .select({ one: sql`1` })
        .from(s.purchase)
        .innerJoin(
            s.purchase_type,
            eq(s.purchase.purchase_type_id, s.purchase_type.purchase_type_id),
        )
        .where(
            and(
                eq(s.purchase.owned_by_account_id, s.account.account_id),
                eq(s.purchase_type.festival_id, s.achievement.festival_id),
                eq(s.purchase_type.is_attendance_ticket, true),
                eq(s.purchase.is_test_purchase, false),
            ),
        )
    const rows = await db
        .select({ account_id: s.account.account_id, achievement_id: s.achievement.achievement_id })
        .from(s.account)
        .innerJoin(
            s.achievement,
            or(eq(s.achievement.everyone, true), exists(granted), exists(ticketed)),
        )
        .where(inArray(s.account.account_id, [...accountIds]))
        .orderBy(s.achievement.sort_order)
    for (const row of rows) {
        earned.set(row.account_id, [...(earned.get(row.account_id) ?? []), row.achievement_id])
    }
    return earned
}

async function isInCircle(accountId: string | undefined): Promise<boolean> {
    if (accountId == null) return false
    const [circle, attended] = await Promise.all([
        circleFestivalIds(),
        attendedFestivals([accountId]),
    ])
    return (attended.get(accountId) ?? []).some((id) => circle.includes(id))
}

// an account without a profile row is newer than profiles, so it gets the new default
const visibilityOf = sql<ProfileVisibility>`coalesce(${s.profile.visibility}, 'public')`

const canSee = (visibility: string, viewerInCircle: boolean) =>
    visibility === 'public' || (visibility === 'ticket_holders' && viewerInCircle)

const primaryAttendee = and(
    eq(s.attendee.associated_account_id, s.account.account_id),
    eq(s.attendee.is_primary_for_account, true),
)

export async function getPeople(viewerAccountId?: string): Promise<PersonJson[]> {
    const viewerInCircle = await isInCircle(viewerAccountId)
    const rows = await db
        .select({
            account_id: s.account.account_id,
            name: s.attendee.name,
            twitter_handle: s.attendee.twitter_handle,
            visibility: visibilityOf,
            bio: s.profile.bio,
            highlighted_achievement_id: s.profile.highlighted_achievement_id,
            photo_image_id: s.profile.photo_image_id,
            photo_animated: s.profile.photo_animated,
        })
        .from(s.account)
        .leftJoin(s.profile, eq(s.profile.account_id, s.account.account_id))
        .leftJoin(s.attendee, primaryAttendee)
        .where(
            or(
                eq(visibilityOf, 'public'),
                viewerInCircle ? eq(visibilityOf, 'ticket_holders') : sql`false`,
                viewerAccountId == null ? sql`false` : eq(s.account.account_id, viewerAccountId),
            ),
        )
    const achievements = await earnedAchievements(rows.map((r) => r.account_id))
    return rows
        .filter((r) => r.account_id === viewerAccountId || (r.name ?? '').trim() !== '')
        .map((r) => {
            const own = achievements.get(r.account_id) ?? []
            const isSelf = r.account_id === viewerAccountId
            const highlighted = own.includes(r.highlighted_achievement_id ?? '')
                ? r.highlighted_achievement_id
                : null
            return {
                account_id: r.account_id,
                name: r.name ?? '',
                twitter_handle: r.twitter_handle,
                bio: r.bio,
                achievements: own,
                highlighted_achievement_id: highlighted,
                photo_image_id: r.photo_image_id,
                photo_animated: r.photo_animated ?? false,
                visibility: isSelf ? r.visibility : null,
                is_self: isSelf,
            }
        })
}

export async function getOwnProfile(accountId: string): Promise<OwnProfile> {
    const row = (
        await db
            .select({
                visibility: visibilityOf,
                bio: s.profile.bio,
                highlighted_achievement_id: s.profile.highlighted_achievement_id,
            })
            .from(s.account)
            .leftJoin(s.profile, eq(s.profile.account_id, s.account.account_id))
            .where(eq(s.account.account_id, accountId))
    )[0]
    return {
        visibility: row?.visibility ?? 'public',
        bio: row?.bio ?? null,
        highlighted_achievement_id: row?.highlighted_achievement_id ?? null,
    }
}

const optionalText = (max: number) =>
    z
        .string()
        .trim()
        .max(max)
        .nullable()
        .transform((v) => (v ? v : null))

// only the fields sent are changed, so saves of different fields can't undo each other
export async function saveProfile(accountId: string, input: unknown) {
    const body = z
        .object({
            name: z.string().trim().max(100),
            twitter_handle: z.string().nullable().transform(normalizeTwitterHandle),
            bio: optionalText(1000),
            visibility: z.enum(VISIBILITIES),
            highlighted_achievement_id: z.string().nullable(),
        })
        .partial()
        .safeParse(input)
    invariant(body.success)
    const { name, twitter_handle, ...profile } = body.data
    invariant(twitter_handle === undefined || isValidTwitterHandle(twitter_handle))
    if (profile.highlighted_achievement_id != null) {
        const earned = (await earnedAchievements([accountId])).get(accountId) ?? []
        invariant(earned.includes(profile.highlighted_achievement_id))
    }
    const attendee: { name?: string; twitter_handle?: string | null } = {}
    if (name !== undefined) attendee.name = name
    if (twitter_handle !== undefined) attendee.twitter_handle = twitter_handle
    await db.transaction(async (tx) => {
        await tx.select().from(s.account).where(eq(s.account.account_id, accountId)).for('update')
        if (Object.keys(attendee).length > 0) {
            const existing = (
                await tx
                    .select({ attendee_id: s.attendee.attendee_id })
                    .from(s.attendee)
                    .where(
                        and(
                            eq(s.attendee.associated_account_id, accountId),
                            eq(s.attendee.is_primary_for_account, true),
                        ),
                    )
            )[0]
            if (existing) {
                await tx
                    .update(s.attendee)
                    .set(attendee)
                    .where(eq(s.attendee.attendee_id, existing.attendee_id))
            } else {
                await tx.insert(s.attendee).values({
                    name: '',
                    ...attendee,
                    associated_account_id: accountId,
                    is_primary_for_account: true,
                })
            }
        }
        if (Object.keys(profile).length > 0) {
            const values = { ...profile, updated_at: sql`now()` }
            await tx
                .insert(s.profile)
                .values({ account_id: accountId, ...values })
                .onConflictDoUpdate({ target: s.profile.account_id, set: values })
        }
    })
    return null
}

export async function giftTicket(giverAccountId: string, input: unknown) {
    const body = z
        .object({ purchase_id: z.string().uuid(), recipient_account_id: z.string().uuid() })
        .safeParse(input)
    invariant(body.success)
    const { purchase_id, recipient_account_id } = body.data
    invariant(recipient_account_id !== giverAccountId)

    const ticket = (
        await db
            .select({ end: s.festival.end_date })
            .from(s.purchase)
            .innerJoin(
                s.purchase_type,
                eq(s.purchase.purchase_type_id, s.purchase_type.purchase_type_id),
            )
            .innerJoin(s.festival, eq(s.purchase_type.festival_id, s.festival.festival_id))
            .where(
                and(
                    eq(s.purchase.purchase_id, purchase_id),
                    eq(s.purchase.owned_by_account_id, giverAccountId),
                    eq(s.purchase_type.is_attendance_ticket, true),
                    isNull(s.purchase.parent_purchase_id),
                ),
            )
    )[0]
    invariant(ticket && ticket.end >= today())

    const recipient = (
        await db
            .select({ visibility: visibilityOf })
            .from(s.account)
            .leftJoin(s.profile, eq(s.profile.account_id, s.account.account_id))
            .where(eq(s.account.account_id, recipient_account_id))
    )[0]
    invariant(recipient && canSee(recipient.visibility, await isInCircle(giverAccountId)))

    // add-ons belong to their ticket, so they travel with it
    const moved = await db
        .update(s.purchase)
        .set({ owned_by_account_id: recipient_account_id })
        .where(
            and(
                eq(s.purchase.owned_by_account_id, giverAccountId),
                or(
                    eq(s.purchase.purchase_id, purchase_id),
                    eq(s.purchase.parent_purchase_id, purchase_id),
                ),
            ),
        )
        .returning({ purchase_id: s.purchase.purchase_id })
    // a concurrent gift of the same ticket gets here after it already moved
    invariant(moved.some((p) => p.purchase_id === purchase_id))
    return null
}

export async function setProfilePhoto(
    accountId: string,
    upload: Uint8Array,
    crop?: Crop,
): Promise<string> {
    const { still, animation } = await normalizePhoto(upload, crop)
    const imageId = randomUUID()
    const discardNew = () =>
        Promise.all([deleteImage(imageId), deleteImage(animationImageId(imageId))]).catch(() => {})
    try {
        await storeImage(imageId, still, 'image/webp')
        if (animation) await storeImage(animationImageId(imageId), animation, 'image/webp')
    } catch (error) {
        await discardNew()
        throw error
    }
    let previous: string | null
    try {
        previous = await db.transaction(async (tx) => {
            const current = await lockPhoto(tx, accountId)
            await tx
                .insert(s.image)
                .values({ image_id: imageId, width: PHOTO_SIZE, height: PHOTO_SIZE })
            const values = {
                photo_image_id: imageId,
                photo_animated: animation != null,
                updated_at: sql`now()`,
            }
            await tx
                .insert(s.profile)
                .values({ account_id: accountId, ...values })
                .onConflictDoUpdate({ target: s.profile.account_id, set: values })
            return current
        })
    } catch (error) {
        await discardNew()
        throw error
    }
    if (previous) await discardPhoto(previous)
    return imageId
}

export async function removeProfilePhoto(accountId: string) {
    const previous = await db.transaction(async (tx) => {
        const current = await lockPhoto(tx, accountId)
        if (current) {
            await tx
                .update(s.profile)
                .set({ photo_image_id: null, photo_animated: false, updated_at: sql`now()` })
                .where(eq(s.profile.account_id, accountId))
        }
        return current
    })
    if (previous) await discardPhoto(previous)
    return null
}

async function lockPhoto(
    tx: Parameters<Parameters<typeof db.transaction>[0]>[0],
    accountId: string,
) {
    await tx.select().from(s.account).where(eq(s.account.account_id, accountId)).for('update')
    const row = (
        await tx
            .select({ photo: s.profile.photo_image_id })
            .from(s.profile)
            .where(eq(s.profile.account_id, accountId))
    )[0]
    return row?.photo ?? null
}

// a failure here only leaves an unreferenced file behind, so it's logged rather than surfaced
async function discardPhoto(imageId: string) {
    try {
        await db.delete(s.image).where(eq(s.image.image_id, imageId))
        await deleteImage(imageId)
        await deleteImage(animationImageId(imageId))
    } catch (error) {
        console.error('discarding replaced photo', imageId, error)
    }
}
