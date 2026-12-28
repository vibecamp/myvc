type Fields = Record<string, unknown>

const isFields = (value: unknown): value is Fields =>
    value != null && Object.getPrototypeOf(value) === Object.prototype

// the fields where next differs from base, however deep they sit
export function changed(base: object, next: object): Fields {
    return Object.fromEntries(
        Object.entries(next).flatMap(([key, value]) => {
            const before = (base as Fields)[key]
            if (value === before) return []
            if (!isFields(value) || !isFields(before)) return [[key, value]]
            const inner = changed(before, value)
            return Object.keys(inner).length ? [[key, inner]] : []
        }),
    )
}

export function applied<T extends object>(base: T, edits: Fields): T {
    const result = { ...base } as Fields
    for (const [key, value] of Object.entries(edits)) {
        const before = result[key]
        result[key] = isFields(value) && isFields(before) ? applied(before, value) : value
    }
    return result as T
}
