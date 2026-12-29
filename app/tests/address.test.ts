import { eq } from 'drizzle-orm'
import { afterAll, expect, it } from 'vitest'
import { db } from '@/db'
import * as s from '@/db/schema'
import { getFullAccountInfo, updateAddress } from '@/server/account'

const email_address = `address-test-${Date.now()}@example.invalid`

afterAll(async () => {
    await db.delete(s.account).where(eq(s.account.email_address, email_address))
})

it('saves an address and removes it again', async () => {
    const [account] = await db.insert(s.account).values({ email_address }).returning()
    const id = account?.account_id ?? ''
    const saved = async () => (await getFullAccountInfo(id))[0]?.address

    expect(await saved()).toBeNull()
    expect(await updateAddress(id, ' 1 Main St\nTown ')).toBe(200)
    expect(await saved()).toBe('1 Main St\nTown')
    expect(await updateAddress(id, null)).toBe(200)
    expect(await saved()).toBeNull()
})
