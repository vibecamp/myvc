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
    '/account/update-address': {
        method: 'put'
        body: Pick<Tables['account'], 'address'>
        response: null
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
    '/admin/roles': {
        method: 'get'
        body: undefined
        response: { admins: AdminAccount[] }
    }
    '/admin/roles/accounts': {
        method: 'get'
        body: undefined
        response: { accounts: AdminAccount[] }
    }
    '/admin/roles/account': {
        method: 'post'
        body: { account_id: string }
        response: { account: AdminAccount; last_admin: boolean }
    }
    '/admin/tickets': { method: 'get'; body: undefined; response: TicketAdminData }
    '/admin/tickets/create': {
        method: 'post'
        body: {
            festival_id: string
            is_attendance_ticket: boolean
            description: string
            price_in_cents: number
        }
        response: { purchase_type_id: string }
    }
    '/admin/tickets/ticket': { method: 'post'; body: TicketChanges; response: null }
    '/admin/tickets/addon': {
        method: 'post'
        body: AddonChanges
        response: { purchase_type_ids: string[] }
    }
    '/admin/tickets/supply': {
        method: 'post'
        // a new cap starts with some tickets; others join or leave from their own pages, and a null max removes it
        body:
            | {
                  festival_id: string
                  old_name: null
                  name: string
                  max: number
                  ticket_ids: string[]
              }
            | { festival_id: string; old_name: string; name: string; max: number | null }
        response: null
    }
    '/admin/tickets/published': {
        method: 'post'
        body: { purchase_type_id: string; published: boolean }
        response: null
    }
    '/admin/tickets/duplicate': {
        method: 'post'
        body: { purchase_type_id: string; suffix: string }
        response: { purchase_type_id: string }
    }
    '/admin/tickets/reorder': { method: 'post'; body: { ids: string[] }; response: null }
    '/admin/tickets/remove': {
        method: 'post'
        body: { purchase_type_ids: string[] }
        response: null
    }
    '/admin/roles/set': {
        method: 'post'
        body: { account_id: string; roles: Role[] }
        response: null
    }
    '/applications/form': {
        method: 'post'
        body: { application_id: string }
        response: ApplicationFormView
    }
    '/applications/submit': {
        method: 'post'
        body: { application_id: string; answers: { question: string; answer: string }[] }
        response: null
    }
    '/admin/applications': {
        method: 'get'
        body: undefined
        response: { festivals: AdminFestival[]; applications: AdminApplication[] }
    }
    '/admin/applications/create': {
        method: 'post'
        body: { festival_id: string; title: string }
        response: { application_id: string }
    }
    '/admin/applications/save': {
        method: 'post'
        body: {
            application_id: string
            title: string
            description: string | null
            opens_at: string | null
            closes_at: string | null
            questions: string[]
        }
        response: null
    }
    '/admin/applications/published': {
        method: 'post'
        body: { application_id: string; published: boolean }
        response: null
    }
    '/admin/applications/remove': {
        method: 'post'
        body: { application_id: string }
        response: null
    }
    '/admin/applications/responses': {
        method: 'post'
        body: { application_id: string }
        response: { questions: string[]; responses: ApplicationResponse[] }
    }
    '/admin/applications/decide': {
        method: 'post'
        body: { application_id: string; account_id: string; status: 'approved' | 'declined' }
        response: null
    }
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
            festivals: FestivalJson[]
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

export type FestivalJson = Tables['festival'] & Pick<Tables['festival_site'], 'time_zone'>

export type LocationJson = Tables['location'] & { images: ImageRef[] }

export type EventJson = Omit<Tables['event'], 'start_datetime' | 'end_datetime'> & {
    start_datetime: string
    end_datetime: string | null
}

export type Purchases = Partial<Record<Tables['purchase_type']['purchase_type_id'], number>>

// checked in code rather than the database, so a new role needs no migration
export const ROLES = ['admin', 'application_editor', 'ticket_editor'] as const
export type Role = (typeof ROLES)[number]

export type AdminAccount = {
    account_id: string
    email_address: string
    name: string
    twitter_handle: string | null
    photo_image_id: string | null
    photo_animated: boolean
    bio: string | null
    highlighted_achievement_id: string | null
    roles: Role[]
}

export type ApplicationStatus = 'pending' | 'approved' | 'declined'

// an application the account can apply to now, or has already applied to
export type MyApplication = {
    application_id: string
    title: string
    festival_id: string
    open: boolean
    status: ApplicationStatus | null
}

export type ApplicationFormView = {
    application_id: string
    title: string
    description: string | null
    questions: string[]
    open: boolean
    response: { status: ApplicationStatus; answers: string[] } | null
}

export type AdminApplication = {
    application_id: string
    festival_id: string
    title: string
    description: string | null
    questions: string[]
    opens_at: string | null
    closes_at: string | null
    published: boolean
    pending: number
    answered: boolean
    // only applications nobody has answered and no ticket requires can be deleted
    removable: boolean
}

export type ApplicationResponse = {
    account_id: string
    name: string
    twitter_handle: string | null
    answers: string[]
    status: ApplicationStatus
    reviewer_name: string | null
}

export type AdminFestival = {
    festival_id: string
    festival_name: string
    start_date: string
    end_date: string
}

export type AdminTicketType = {
    purchase_type_id: string
    festival_id: string
    is_attendance_ticket: boolean
    description: string
    price_in_cents: number
    max_available: number | null
    cap_group: string | null
    available_from: string | null
    available_to: string | null
    published: boolean
    sort_order: number
    details: string | null
    additional_info: string | null
    max_per_ticket: number | null
    max_per_account: number | null
    required_application_form_id: string | null
    sold: number
    // only types nothing refers to yet can be deleted outright
    removable: boolean
}

// each one present must be met before the type can be bought; null means that kind isn't in use
export type Restrictions = {
    window: { from: string | null; to: string | null } | null
    approval: { application_id: string } | null
    // for an add-on this caps each ticket, since every ticket is one person
    per_account: { max: number } | null
    // a ticket's own limit, or the named supply it counts against with others
    capped: { kind: 'own'; max: number } | { kind: 'shared'; supply: string } | null
}

export type TicketChanges = {
    purchase_type_id: string
    description: string
    price_in_cents: number
    details: string | null
    additional_info: string | null
    restrictions: Restrictions
    // this ticket's price for each add-on whose price changed; null stops offering it
    addon_prices: { addon_id: string; price_in_cents: number | null }[]
}

export type AddonChanges = {
    // every row of the add-on, as last loaded, so a concurrent change is noticed rather than undone
    purchase_type_ids: string[]
    description: string
    details: string | null
    additional_info: string | null
    restrictions: Restrictions
    // tickets left out don't offer the add-on
    prices: { ticket_type_id: string; price_in_cents: number }[]
    excludes: string[]
}

export type TicketAdminData = {
    festivals: AdminFestival[]
    types: AdminTicketType[]
    applications: { application_id: string; festival_id: string; title: string }[]
    links: { ticket_type_id: string; addon_type_id: string }[]
    exclusions: { addon_a: string; addon_b: string }[]
}
