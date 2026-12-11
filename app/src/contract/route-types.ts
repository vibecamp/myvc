import type { Tables } from '@/db/types'
import type { Cart, Catalog, Quote } from '@/lib/cart'
import type { OrderStatus } from '@/server/purchase'
import type { AttendeeInfo, FullAccountInfo } from './misc'

export type Routes = {
    '/account': {
        method: 'get'
        body: undefined
        response: FullAccountInfo
    }
    '/account/update-email': {
        method: 'put'
        body: Pick<Tables['account'], 'email_address'>
        response: null
    }
    '/account/update-password': {
        method: 'put'
        body: {
            password: string
        }
        response: null
    }
    '/account/send-password-reset-email': {
        method: 'post'
        body: {
            email_address: string
        }
        response: null
    }
    '/account/reset-password': {
        method: 'put'
        body: {
            password: string
            secret: string
        }
        response: {
            jwt: string | null
        }
    }
    '/login': {
        method: 'post'
        body: {
            email_address: Tables['account']['email_address']
            password: string
        }
        response: {
            jwt: string | null
        }
    }
    '/signup': {
        method: 'post'
        body: {
            email_address: Tables['account']['email_address']
            password: string
        }
        response: {
            jwt: string | null
        }
    }
    '/events': {
        method: 'get'
        body: undefined
        response: {
            events: (EventJson & {
                creator_name: string | null
                bookmarks: number
                location_name: Tables['location']['name']
            })[]
        }
    }
    '/event/save': {
        method: 'post'
        body: {
            event: Omit<
                EventJson,
                | 'created_by_account_id'
                | 'event_id'
                | 'event_type'
                | 'will_be_filmed'
                | 'last_modified'
            > & {
                event_id: Tables['event']['event_id'] | undefined
            }
        }
        response: null
    }
    '/event/delete': {
        method: 'post'
        body: {
            event_id: Tables['event']['event_id']
        }
        response: null
    }
    '/event/bookmarks': {
        method: 'get'
        body: undefined
        response: {
            event_ids: Tables['event_bookmark']['event_id'][]
        }
    }
    '/event/bookmark': {
        method: 'post'
        body: {
            event_id: Tables['event']['event_id']
        }
        response: null
    }
    '/event/unbookmark': {
        method: 'post'
        body: {
            event_id: Tables['event']['event_id']
        }
        response: null
    }
    '/purchase/catalog': { method: 'get'; body: undefined; response: Catalog }
    '/purchase/quote': { method: 'post'; body: Cart; response: Quote }
    '/purchase/checkout-session': {
        method: 'post'
        body: { cart: Cart; quote_hash: string; request_id: string; accepted_terms: true }
        response: { order_id: string; url: string }
    }
    '/purchase/checkout-session/status': {
        method: 'post'
        body: { order_id: string; cancel?: true }
        response: OrderStatus
    }
    '/profile': { method: 'put'; body: Partial<ProfileInput>; response: null }
    '/people': { method: 'get'; body: undefined; response: { people: PersonJson[] } }
    '/ticket/gift': {
        method: 'post'
        body: { purchase_id: string; recipient_account_id: string }
        response: null
    }
    '/reference': {
        method: 'get'
        body: undefined
        response: {
            festivals: Tables['festival'][]
            locations: LocationJson[]
            location_categories: Tables['location_category'][]
            map: ImageRef | null
            // in display order
            achievements: AchievementJson[]
        }
    }
}

export type ImageRef = Pick<Tables['image'], 'image_id' | 'width' | 'height'>

export type AchievementJson = Pick<
    Tables['achievement'],
    'achievement_id' | 'description' | 'image_id' | 'cutout_image_id'
>

export type ProfileVisibility = 'private' | 'ticket_holders' | 'public'

export type OwnProfile = {
    visibility: ProfileVisibility
    bio: string | null
    highlighted_achievement_id: string | null
}

export type ProfileInput = OwnProfile & Pick<AttendeeInfo, 'name' | 'twitter_handle'>

export type PersonJson = {
    account_id: string
    name: string
    twitter_handle: string | null
    bio: string | null
    // achievement ids in display order
    achievements: string[]
    highlighted_achievement_id: string | null
    photo_image_id: string | null
    // profile pages play the photo's animated version when this is set
    photo_animated: boolean
    // only known for your own profile
    visibility: ProfileVisibility | null
    is_self: boolean
}

export type LocationJson = Tables['location'] & { images: ImageRef[] }

export type EventJson = Omit<Tables['event'], 'start_datetime' | 'end_datetime'> & {
    start_datetime: string
    end_datetime: string | null
}

export type Purchases = Partial<Record<Tables['purchase_type']['purchase_type_id'], number>>
