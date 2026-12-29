import { eq } from 'drizzle-orm'
import { afterAll, expect, it } from 'vitest'
import { db } from '@/db'
import * as s from '@/db/schema'
import { login, updateEmail, updatePassword } from '@/server/account'
import { hashAndSaltPassword } from '@/server/auth'

const email_address = `credentials-test-${Date.now()}@example.invalid`
const newEmail = `new-${email_address}`
let id = ''

afterAll(async () => {
    await db.delete(s.account).where(eq(s.account.account_id, id))
})

it('changes a password or email only for someone who knows the current password', async () => {
    const [account] = await db
        .insert(s.account)
        .values({ email_address, ...(await hashAndSaltPassword('campfire1')) })
        .returning()
    id = account?.account_id ?? ''
    const signIn = async (email: string, password: string) =>
        (await login({ email_address: email, password }))[1]
    const changePassword = (current_password: string) =>
        updatePassword(id, { current_password, password: 'marshmallow7' })
    const changeEmail = (current_password: string) =>
        updateEmail(id, { current_password, email_address: newEmail })

    expect(await changePassword('wrong-one1')).toBe(403)
    expect(await changeEmail('wrong-one1')).toBe(403)
    expect(await signIn(email_address, 'campfire1')).toBe(200)

    expect(await changePassword('campfire1')).toBe(200)
    expect(await changeEmail('marshmallow7')).toBe(200)
    expect(await signIn(email_address, 'marshmallow7')).toBe(401)
    expect(await signIn(newEmail, 'campfire1')).toBe(401)
    expect(await signIn(newEmail, 'marshmallow7')).toBe(200)
})
