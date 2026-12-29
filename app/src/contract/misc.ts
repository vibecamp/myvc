import type { Tables } from '@/db/types'

export type VibeJWTPayload = {
    iss?: string
    sub?: string
    aud?: string[] | string
    exp?: number
    nbf?: number
    iat?: number
    jti?: string
    [key: string]: unknown
    account_id: Tables['account']['account_id']
}

export type AttendeeInfo = Pick<Tables['attendee'], 'name' | 'twitter_handle'>

export type FullAccountInfo = Pick<
    Tables['account'],
    'account_id' | 'email_address' | 'address'
> & {
    owned_tickets: import('@/server/tickets').OwnedTicket[]
    primary_attendee: AttendeeInfo | null
    profile: import('./route-types').OwnProfile
    roles: import('./route-types').Role[]
    applications: import('./route-types').MyApplication[]
}

export type Maybe<T> = T | null | undefined
