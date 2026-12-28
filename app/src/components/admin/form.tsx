'use client'

import { type ReactNode, useCallback, useMemo, useState } from 'react'
import { t } from '@/copy/t'

export function AdminCard({ title, children }: { title?: string; children: ReactNode }) {
    return (
        <section className='admin-card'>
            {title && <h2>{title}</h2>}
            {children}
        </section>
    )
}

export function Section({ title, children }: { title: string; children: ReactNode }) {
    return (
        <section className='admin-section'>
            <div className='section-heading'>
                <h2>{title}</h2>
            </div>
            {children}
        </section>
    )
}

export const soldText = (sold: number, max: number | null) =>
    `${t('admin.sold')} ${sold}${max == null ? '' : `/${max}`}`

export const MAX_SUPPLY = 1_000_000
export const MAX_PER_PERSON = 1000

export function wholeNumber(text: string, min: number, max: number): number | null {
    const n = /^\d+$/.test(text.trim()) ? Number(text) : Number.NaN
    return n >= min && n <= max ? n : null
}

// errors show once a field has been left or a save was tried, never merely for being opened empty
export function useValidation() {
    const [touched, setTouched] = useState<ReadonlySet<string>>(() => new Set())
    const [attempted, setAttempted] = useState(false)
    // stable, so forms can reset in an effect without that effect firing on every keystroke
    const blur = useCallback(
        (key: string) => () =>
            setTouched((prev) => (prev.has(key) ? prev : new Set(prev).add(key))),
        [],
    )
    const attempt = useCallback(() => setAttempted(true), [])
    const reset = useCallback(() => {
        setTouched(new Set())
        setAttempted(false)
    }, [])
    return useMemo(
        () => ({
            error: (key: string, bad: boolean) =>
                (attempted || touched.has(key)) && bad && t('admin.invalid'),
            blur,
            attempt,
            reset,
        }),
        [attempted, touched, blur, attempt, reset],
    )
}

export type Validation = ReturnType<typeof useValidation>
