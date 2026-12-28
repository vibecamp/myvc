import type { Role } from '@/contract/route-types'

// mirrors the server: administrators pass every check
export const hasRole = (roles: readonly Role[] | undefined, role: Role) =>
    !!roles && (roles.includes('admin') || roles.includes(role))
