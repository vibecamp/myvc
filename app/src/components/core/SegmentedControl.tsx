'use client'

import { type CSSProperties, type KeyboardEvent, type PointerEvent, useRef, useState } from 'react'
import { classNames } from '@/lib/ui'

const DRAG_THRESHOLD = 4
const FLICK_MS = 120

// lingers near each option and hurries between them, so a drag feels lightly held by each one
const detent = (at: number) => {
    const nearest = Math.round(at)
    const away = at - nearest
    return nearest + (Math.sign(away) * (2 * Math.abs(away)) ** 1.4) / 2
}

type Drag = { startX: number; pitch: number; at: number; time: number; velocity: number }

export default function SegmentedControl<T extends string>(props: {
    options: readonly { id: T; title: string }[]
    value: T
    onChange: (id: T) => void
}) {
    const { options, value, onChange } = props
    const index = options.findIndex((o) => o.id === value)
    const drag = useRef<Drag | null>(null)
    const dragged = useRef(false)
    const [at, setAt] = useState<number | null>(null)
    const clamp = (n: number) => Math.min(options.length - 1, Math.max(0, n))

    const grab = (e: PointerEvent<HTMLDivElement>) => {
        dragged.current = false
        drag.current = null
        const [first, second] = e.currentTarget.children
        const onThumb = (e.target as Element).closest('[aria-selected="true"]')
        if (e.button !== 0 || !onThumb || !first || !second) return
        const pitch = second.getBoundingClientRect().left - first.getBoundingClientRect().left
        drag.current = { startX: e.clientX, pitch, at: index, time: e.timeStamp, velocity: 0 }
    }
    const pull = (e: PointerEvent<HTMLDivElement>) => {
        const d = drag.current
        if (!d) return
        if (e.buttons === 0) {
            drag.current = null
            return
        }
        const moved = e.clientX - d.startX
        if (!dragged.current) {
            if (Math.abs(moved) < DRAG_THRESHOLD) return
            dragged.current = true
            e.currentTarget.setPointerCapture(e.pointerId)
        }
        const next = clamp(index + moved / d.pitch)
        const velocity = (next - d.at) / Math.max(1, e.timeStamp - d.time)
        drag.current = { ...d, at: next, time: e.timeStamp, velocity }
        setAt(next)
    }
    const drop = (e: PointerEvent<HTMLDivElement>) => {
        const d = drag.current
        drag.current = null
        setAt(null)
        if (!d || !dragged.current) return
        const flick = e.timeStamp - d.time < 50 ? d.velocity * FLICK_MS : 0
        const target = options[clamp(Math.round(d.at + flick))]
        if (target && target.id !== value) onChange(target.id)
    }
    const cancel = () => {
        drag.current = null
        setAt(null)
    }

    const step = (e: KeyboardEvent<HTMLDivElement>) => {
        const last = options.length - 1
        const to = { ArrowLeft: index - 1, ArrowRight: index + 1, Home: 0, End: last }[e.key]
        const target = to == null ? undefined : options[to]
        if (to == null || !target) return
        e.preventDefault()
        onChange(target.id)
        ;(e.currentTarget.children[to] as HTMLElement | undefined)?.focus()
    }

    const nearest = at == null ? index : Math.round(at)
    const style = { '--segments': options.length, '--at': at == null ? index : detent(at) }
    return (
        <div
            className={classNames('segmented-control', at != null && 'dragging')}
            role='tablist'
            style={style as CSSProperties}
            onPointerDown={grab}
            onPointerMove={pull}
            onPointerUp={drop}
            onPointerCancel={cancel}
            onKeyDown={step}
            // some browsers still click the option a drag started on
            onClickCapture={(e) => {
                if (dragged.current) e.stopPropagation()
                dragged.current = false
            }}
        >
            {options.map(({ id, title }, i) => (
                <button
                    key={id}
                    type='button'
                    role='tab'
                    aria-selected={id === value}
                    tabIndex={id === value ? 0 : -1}
                    className={classNames(i === nearest && 'selected')}
                    onClick={() => onChange(id)}
                >
                    {title}
                </button>
            ))}
        </div>
    )
}
