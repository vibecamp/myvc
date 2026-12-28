import { and, eq, inArray, ne, sql } from 'drizzle-orm'
import { z } from 'zod'
import { type AdminAccount, ROLES, type Role } from '@/contract/route-types'
import { db } from '@/db'
import * as s from '@/db/schema'
import type { RouteResult } from '@/lib/define-route'

const isRole = (value: string): value is Role => (ROLES as readonly string[]).includes(value)

export async function rolesOf(accountId: string): Promise<Role[]> {
    const rows = await db
        .select({ role: s.account_role.role })
        .from(s.account_role)
        .where(eq(s.account_role.account_id, accountId))
    return rows.map((r) => r.role).filter(isRole)
}

// administrators pass every check, so each new role covers them without a grant
export async function hasRole(accountId: string, role: Role): Promise<boolean> {
    const roles = await rolesOf(accountId)
    return roles.includes('admin') || roles.includes(role)
}

// with no ids, describes every account
async function describe(accountIds?: readonly string[]): Promise<AdminAccount[]> {
    if (accountIds?.length === 0) return []
    const [accounts, roles] = await Promise.all([
        db
            .select({
                account_id: s.account.account_id,
                email_address: s.account.email_address,
                name: s.attendee.name,
                twitter_handle: s.attendee.twitter_handle,
                photo_image_id: s.profile.photo_image_id,
                photo_animated: s.profile.photo_animated,
                bio: s.profile.bio,
                highlighted_achievement_id: s.profile.highlighted_achievement_id,
            })
            .from(s.account)
            .leftJoin(
                s.attendee,
                and(
                    eq(s.attendee.associated_account_id, s.account.account_id),
                    eq(s.attendee.is_primary_for_account, true),
                ),
            )
            .leftJoin(s.profile, eq(s.profile.account_id, s.account.account_id))
            .where(accountIds && inArray(s.account.account_id, [...accountIds])),
        db
            .select()
            .from(s.account_role)
            .where(accountIds && inArray(s.account_role.account_id, [...accountIds])),
    ])
    return accounts.map((a) => ({
        ...a,
        name: a.name ?? '',
        photo_animated: a.photo_animated ?? false,
        roles: roles
            .filter((r) => r.account_id === a.account_id)
            .map((r) => r.role)
            .filter(isRole),
    }))
}

export async function listAdmins(
    viewerId: string,
): Promise<RouteResult<{ admins: AdminAccount[] }>> {
    if (!(await hasRole(viewerId, 'admin'))) return [null, 403]
    const ids = await db.selectDistinct({ id: s.account_role.account_id }).from(s.account_role)
    const admins = await describe(ids.map((r) => r.id))
    admins.sort((a, b) => (a.name || a.email_address).localeCompare(b.name || b.email_address))
    return [{ admins }, 200]
}

export async function listAccounts(
    viewerId: string,
): Promise<RouteResult<{ accounts: AdminAccount[] }>> {
    if (!(await hasRole(viewerId, 'admin'))) return [null, 403]
    return [{ accounts: (await describe()).filter((a) => a.name.trim()) }, 200]
}

export async function getAdminAccount(
    viewerId: string,
    input: unknown,
): Promise<RouteResult<{ account: AdminAccount; last_admin: boolean }>> {
    if (!(await hasRole(viewerId, 'admin'))) return [null, 403]
    const parsed = z.strictObject({ account_id: z.uuid() }).safeParse(input)
    if (!parsed.success) return [null, 400]
    const [account] = await describe([parsed.data.account_id])
    if (!account) return [null, 404]
    const admins = await db
        .select({ id: s.account_role.account_id })
        .from(s.account_role)
        .where(eq(s.account_role.role, 'admin'))
    const last_admin = admins.length === 1 && admins[0]?.id === account.account_id
    return [{ account, last_admin }, 200]
}

const setInput = z.strictObject({
    account_id: z.uuid(),
    roles: z.array(z.enum(ROLES)).max(ROLES.length),
})

// applies a person's whole role list at once, so a save either fully lands or changes nothing
export async function setRoles(viewerId: string, input: unknown): Promise<RouteResult<null>> {
    const parsed = setInput.safeParse(input)
    if (!parsed.success) return [null, 400]
    const { account_id } = parsed.data
    const wanted = new Set(parsed.data.roles)
    return db.transaction(async (tx) => {
        // serialises role changes, so two administrators can't each remove the other at once
        await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext('account_role'))`)
        const rolesFor = async (id: string) =>
            (
                await tx
                    .select({ role: s.account_role.role })
                    .from(s.account_role)
                    .where(eq(s.account_role.account_id, id))
            )
                .map((r) => r.role)
                .filter(isRole)
        if (!(await rolesFor(viewerId)).includes('admin')) return [null, 403] as const
        const current = await rolesFor(account_id)
        const added = [...wanted].filter((r) => !current.includes(r))
        const removed = current.filter((r) => !wanted.has(r))
        if (removed.includes('admin')) {
            const others = await tx
                .select({ id: s.account_role.account_id })
                .from(s.account_role)
                .where(
                    and(
                        eq(s.account_role.role, 'admin'),
                        ne(s.account_role.account_id, account_id),
                    ),
                )
            if (others.length === 0) return [null, 409] as const
        }
        if (added.length > 0) {
            await tx
                .insert(s.account_role)
                .values(added.map((role) => ({ account_id, role, granted_by: viewerId })))
        }
        if (removed.length > 0) {
            await tx
                .delete(s.account_role)
                .where(
                    and(
                        eq(s.account_role.account_id, account_id),
                        inArray(s.account_role.role, removed),
                    ),
                )
        }
        return [null, 200] as const
    })
}
