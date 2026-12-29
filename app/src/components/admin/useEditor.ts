'use client'

import { useRef, useState } from 'react'
import { useDraft } from '@/hooks/useDraft'
import { useStore } from '@/hooks/useStore'
import { applied, changed } from '@/lib/edits'
import { DEFAULT_FORM_ERROR } from '@/lib/ui'
import { useToast } from '../Toast'
import { useValidation } from './form'

// 'leaving' keeps the page as it is until the next one replaces it
export type Outcome = boolean | 'leaving'

export function useEditor<D extends object>(
    id: string,
    saved: D,
    // what saving would send, so anything else doesn't count as a change
    keyOf: (draft: D) => string = JSON.stringify,
) {
    const toast = useToast()
    const { jwt } = useStore()
    const v = useValidation()
    // only what was touched, so someone else's save to the rest isn't undone by this one
    const [edits, setEdits, forget] = useDraft<Record<string, unknown>>(`${id}:${jwt}`)
    const [running, setRunning] = useState<string | null>(null)
    const locked = useRef(false)

    const draft = applied(saved, edits ?? {})

    return {
        v,
        draft,
        dirty: edits != null && keyOf(draft) !== keyOf(saved),
        running,
        set: (patch: Partial<D>) => {
            const touched = changed(draft, patch)
            setEdits((prev) => applied(prev ?? {}, touched))
        },
        discard: () => {
            if (locked.current) return
            setEdits(null)
            v.reset()
        },
        // anything typed while the save was on its way stays behind as a new edit
        accept: () => {
            setEdits((now) => (now === edits ? null : now))
            v.reset()
        },
        reveal: () => {
            v.attempt()
            requestAnimationFrame(() => {
                const field = document.querySelector<HTMLElement>(
                    '.admin-page :is([aria-invalid="true"], .date-time-field:has(.error-message.visible))',
                )
                field?.scrollIntoView({ block: 'center', behavior: 'smooth' })
                field?.focus({ preventScroll: true })
            })
        },
        run: async (name: string, action: () => Promise<Outcome>) => {
            if (locked.current) return
            locked.current = true
            setRunning(name)
            const outcome = await action().catch((error: unknown) => {
                console.error(error)
                return false
            })
            if (outcome === 'leaving') {
                forget()
                return
            }
            locked.current = false
            setRunning(null)
            if (!outcome) toast(DEFAULT_FORM_ERROR)
        },
    }
}

export type Editor<D extends object> = ReturnType<typeof useEditor<D>>
