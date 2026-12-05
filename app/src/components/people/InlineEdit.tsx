'use client'

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { ProfileInput } from '@/contract/route-types'
import { useStore } from '@/hooks/useStore'
import { vibefetch } from '@/lib/fetch'
import { classNames, DEFAULT_FORM_ERROR } from '@/lib/ui'
import { useToast } from '../Toast'

type Save = (
    patch: Partial<ProfileInput>,
    options?: { keepalive?: boolean },
) => Promise<string | undefined>

// saves go out one at a time, so the server applies them in the order they were made
let queue: Promise<unknown> = Promise.resolve()

export function useProfileSave(): Save {
    const store = useStore()
    return useCallback(
        async (patch, { keepalive } = {}) => {
            const send = () => vibefetch(store.jwt, '/profile', 'put', patch, { keepalive })
            // the page is going away, so this can't wait its turn
            const request = keepalive ? send() : queue.then(send)
            queue = request.catch(() => {})
            const { status } = await request
            if (status !== 200) return DEFAULT_FORM_ERROR
            await Promise.all([
                store.accountInfo.load(),
                store.people.load(),
                // event cards carry their host's name
                'name' in patch && store.allEvents.load(),
            ])
        },
        [store],
    )
}

type Choices = Partial<Pick<ProfileInput, 'visibility' | 'highlighted_achievement_id'>>

// a choice shows at once and stays until the saved profile has reloaded
export function useProfileChoices() {
    const save = useProfileSave()
    const toast = useToast()
    const [chosen, setChosen] = useState<Choices>({})
    const versions = useRef<Partial<Record<keyof Choices, number>>>({})
    const choose = useCallback(
        async (patch: Choices) => {
            const keys = Object.keys(patch) as (keyof Choices)[]
            const stamps = keys.map(
                (key) => (versions.current[key] = (versions.current[key] ?? 0) + 1),
            )
            setChosen((current) => ({ ...current, ...patch }))
            const failed = await save(patch)
            // a later choice for the same setting stays on screen until its own save lands
            setChosen((current) => {
                const next = { ...current }
                keys.forEach((key, i) => {
                    if (versions.current[key] === stamps[i]) delete next[key]
                })
                return next
            })
            if (failed) toast(failed)
        },
        [save, toast],
    )
    return { chosen, choose }
}

type Props = {
    as: 'h1' | 'div' | 'pre'
    className?: string
    value: string | null
    placeholder: string
    multiline?: boolean
    // shown before the value and kept while editing, like the @ of a handle
    prefix?: string
    validate?: (value: string) => string | undefined
    onSave: (value: string, keepalive: boolean) => Promise<string | undefined>
}

export function InlineText({
    as: Tag,
    className,
    value,
    placeholder,
    multiline,
    prefix = '',
    validate,
    onSave,
}: Props) {
    const toast = useToast()
    const [draft, setDraft] = useState<string | null>(null)
    // the saved text stays on screen until the reload lands, so the old value never flashes back
    const [pending, setPending] = useState<string | null>(null)
    const field = useRef<HTMLInputElement & HTMLTextAreaElement>(null)
    const settled = useRef(true)
    const latestSave = useRef(0)
    const editing = draft != null

    const commit = async (text: string, keepalive = false) => {
        if (settled.current) return
        settled.current = true
        setDraft(null)
        const trimmed = text.trim()
        const bare = trimmed.startsWith(prefix) ? trimmed.slice(prefix.length) : trimmed
        if (bare === (value ?? '')) return
        const invalid = validate?.(bare)
        if (invalid) return toast(invalid)
        const mine = ++latestSave.current
        setPending(bare)
        const failed = await onSave(bare, keepalive)
        if (latestSave.current === mine) setPending(null)
        if (failed) toast(failed)
    }
    const latest = useRef({ commit, draft })
    latest.current = { commit, draft }

    useEffect(() => {
        if (!editing) return
        const el = field.current
        el?.focus()
        el?.setSelectionRange(el.value.length, el.value.length)
        // a reload or closed tab never blurs the field, so save on the way out
        const flush = () => {
            const { commit, draft } = latest.current
            if (draft != null) void commit(draft, true)
        }
        window.addEventListener('pagehide', flush)
        return () => window.removeEventListener('pagehide', flush)
    }, [editing])

    useLayoutEffect(() => {
        const el = field.current
        if (!multiline || !el || draft == null) return
        // scrollHeight is whole pixels, so count lines and size by the exact line height to match the text
        const line = Number.parseFloat(getComputedStyle(el).lineHeight)
        el.style.height = '0'
        el.style.height = `${Math.max(1, Math.round(el.scrollHeight / line)) * line}px`
    }, [draft, multiline])

    const start = () => {
        settled.current = false
        setDraft(prefix + (pending ?? value ?? ''))
    }
    const keys = (e: React.KeyboardEvent) => {
        if (e.key === 'Escape') {
            settled.current = true
            setDraft(null)
        } else if (e.key === 'Enter' && !multiline) {
            e.currentTarget instanceof HTMLElement && e.currentTarget.blur()
        }
    }

    const shown = pending ?? value
    return (
        <Tag className={classNames('inline-field', editing && 'editing', className)}>
            {editing ? (
                multiline ? (
                    <textarea
                        ref={field}
                        className='inline-input'
                        rows={1}
                        value={draft}
                        placeholder={placeholder}
                        onChange={(e) => setDraft(e.target.value)}
                        onBlur={() => commit(draft)}
                        onKeyDown={keys}
                    />
                ) : (
                    <input
                        ref={field}
                        className='inline-input'
                        value={draft}
                        placeholder={placeholder}
                        onChange={(e) => setDraft(e.target.value)}
                        onBlur={() => commit(draft)}
                        onKeyDown={keys}
                    />
                )
            ) : (
                <button type='button' className='inline-display' onClick={start}>
                    {shown ? prefix + shown : <span className='unset'>{placeholder}</span>}
                </button>
            )}
        </Tag>
    )
}
