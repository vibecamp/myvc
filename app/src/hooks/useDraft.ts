import { useCallback, useState } from 'react'

// unsent typing, kept in memory so leaving a page and coming back doesn't lose it
const drafts = new Map<string, unknown>()

type Update<T> = T | null | ((prev: T | null) => T | null)

export function useDraft<T extends object>(key: string) {
    const [draft, setDraft] = useState(() => (drafts.get(key) as T | undefined) ?? null)
    const update = useCallback(
        (next: Update<T>) =>
            setDraft((prev) => {
                const value =
                    typeof next === 'function' ? (next as (p: T | null) => T | null)(prev) : next
                if (value == null) drafts.delete(key)
                else drafts.set(key, value)
                return value
            }),
        [key],
    )
    // drops what's kept while leaving it on screen until the next page takes over
    const forget = useCallback(() => void drafts.delete(key), [key])
    return [draft, update, forget] as const
}
