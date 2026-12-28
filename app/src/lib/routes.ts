import { t } from '@/copy/t'

export const DEFAULT_PATH = '/tickets'

export const LOGIN_PATH = '/login'
export const SIGNUP_PATH = '/signup'
export const FORGOT_PASSWORD_PATH = '/forgot-password'
export const RESET_PASSWORD_PATH = '/reset-password'

export const TICKETS_PATH = '/tickets'
export const SCHEDULE_PATH = '/schedule'
const EVENTS_PATH = '/events'
export const SETTINGS_PATH = '/settings'
export const MAP_PATH = '/map'
export const PEOPLE_PATH = '/people'
export const ADMIN_PATH = '/admin'
export const ADMIN_ROLES_PATH = `${ADMIN_PATH}/roles`
export const ADMIN_APPLICATIONS_PATH = `${ADMIN_PATH}/applications`
export const adminApplicationPath = (applicationId: string) =>
    `${ADMIN_APPLICATIONS_PATH}/${encodeURIComponent(applicationId)}`
export const adminResponsePath = (applicationId: string, accountId: string) =>
    `${adminApplicationPath(applicationId)}/responses/${encodeURIComponent(accountId)}`
export const ADMIN_ROLES_ADD_PATH = `${ADMIN_ROLES_PATH}/add`
export const ADMIN_TICKETS_PATH = `${ADMIN_PATH}/tickets`
export const adminTicketPath = (purchaseTypeId: string) =>
    `${ADMIN_TICKETS_PATH}/${encodeURIComponent(purchaseTypeId)}`
export const adminSupplyPath = (festivalId: string, name: string) =>
    `${ADMIN_TICKETS_PATH}/supply/${encodeURIComponent(festivalId)}/${encodeURIComponent(name)}`
export const adminRolesPath = (accountId: string) =>
    `${ADMIN_ROLES_PATH}/${encodeURIComponent(accountId)}`
export const APPLICATIONS_PATH = '/applications'
export const applicationPath = (applicationId: string) =>
    `${APPLICATIONS_PATH}/${encodeURIComponent(applicationId)}`
export const NEW_EVENT_PATH = `${EVENTS_PATH}/new`
export const CHECKOUT_RETURN_PATH = `${TICKETS_PATH}/checkout/return`

export const buyTicketsPath = (festivalId: string) =>
    `${TICKETS_PATH}/${encodeURIComponent(festivalId)}/buy`
export const eventPath = (eventId: string) => `${EVENTS_PATH}/${encodeURIComponent(eventId)}`
export const personPath = (accountId: string) => `${PEOPLE_PATH}/${encodeURIComponent(accountId)}`
export const FLASH_VISIBILITY_PATH = `${SETTINGS_PATH}?flash=visibility`
export const editEventPath = (eventId: string) => `${eventPath(eventId)}/edit`
export const locationPath = (locationId: string) => `/locations/${encodeURIComponent(locationId)}`
const IMAGE_BASE_URL =
    process.env.NEXT_PUBLIC_IMAGE_BASE_URL ||
    'https://vibecamp-prod-myvc.nyc3.cdn.digitaloceanspaces.com'
export const imagePath = (imageId: string) =>
    `${IMAGE_BASE_URL}/images/${encodeURIComponent(imageId)}`

// a photo's animated version sits beside its still in the bucket, under this name
export const animationImageId = (photoImageId: string) => `${photoImageId}-animated`

export const SUPPORT_EMAIL_HREF = `mailto:${t('login.supportEmailLinkText')}`
export const TERMS_URL = 'https://vibe.camp/terms'
export const DISCORD_URL = 'https://discord.gg/FnDCq3kXn4'
export const TWITTER_URL = 'https://x.com/vibecamp_'

export function safeNextPath(raw: string | null | undefined): string {
    return raw?.startsWith('/') && !raw.startsWith('//') ? raw : DEFAULT_PATH
}

export function withNext(path: string, next: string): string {
    const safe = safeNextPath(next)
    return safe === DEFAULT_PATH
        ? path
        : `${path}?${new URLSearchParams({ next: safe }).toString()}`
}

export const loginPath = (next: string = DEFAULT_PATH) => withNext(LOGIN_PATH, next)
export const landingPath = (next: string) => withNext('/', next)

export function isGuestPath(path: string): boolean {
    const pathname = path.split('?')[0] ?? ''
    return (
        pathname === SCHEDULE_PATH ||
        (/^\/events\/[^/]+$/.test(pathname) && pathname !== NEW_EVENT_PATH) ||
        pathname === TICKETS_PATH ||
        /^\/tickets\/[^/]+\/buy$/.test(pathname) ||
        pathname === MAP_PATH ||
        pathname === PEOPLE_PATH ||
        /^\/people\/[^/]+$/.test(pathname) ||
        /^\/locations\/[^/]+$/.test(pathname)
    )
}
