'use client'

import { type PointerEvent, type ReactNode, useRef, useState } from 'react'
import { t } from '@/copy/t'
import { classNames } from '@/lib/ui'
import Icon from './Icon'

type Drag = {
    from: number
    to: number
    offset: number
    // measured from the list's top, so scrolling mid-drag doesn't throw it off
    start: number
    gap: number
    boxes: { top: number; height: number }[]
}

export default function SortableList<T>(props: {
    items: readonly T[]
    keyOf: (item: T, index: number) => string | number
    nameOf: (item: T, index: number) => string
    onMove: (from: number, to: number) => void
    className: string
    rowClassName: string
    children: (item: T, index: number) => ReactNode
}) {
    const { items, keyOf, nameOf, onMove, className, rowClassName, children } = props
    const list = useRef<HTMLDivElement>(null)
    const [drag, setDrag] = useState<Drag | null>(null)

    const grab = (e: PointerEvent<HTMLButtonElement>, index: number) => {
        if (!list.current || e.button !== 0) return
        e.currentTarget.setPointerCapture(e.pointerId)
        const { top } = list.current.getBoundingClientRect()
        const boxes = [...list.current.children].map((row) => {
            const box = row.getBoundingClientRect()
            return { top: box.top - top, height: box.height }
        })
        const [first, second] = boxes
        const gap = first && second ? second.top - first.top - first.height : 0
        setDrag({ from: index, to: index, offset: 0, start: e.clientY - top, gap, boxes })
    }
    const pull = (e: PointerEvent) => {
        const row = drag?.boxes[drag.from]
        const last = drag?.boxes.at(-1)
        if (!list.current || !drag || !row || !last) return
        const y = e.clientY - list.current.getBoundingClientRect().top
        const lowest = last.top + last.height - row.height - row.top
        const offset = Math.min(lowest, Math.max(-row.top, y - drag.start))
        const top = row.top + offset
        const to = drag.boxes.reduce((at, box, i) => {
            const middle = box.top + box.height / 2
            if (i < drag.from) return top < middle ? Math.min(at, i) : at
            return i > drag.from && top + row.height > middle ? i : at
        }, drag.from)
        setDrag({ ...drag, offset, to })
    }
    const drop = () => {
        if (drag && drag.to !== drag.from) onMove(drag.from, drag.to)
        setDrag(null)
    }
    const shift = (index: number) => {
        if (!drag) return 0
        if (index === drag.from) return drag.offset
        const space = (drag.boxes[drag.from]?.height ?? 0) + drag.gap
        if (index > drag.from && index <= drag.to) return -space
        return index < drag.from && index >= drag.to ? space : 0
    }

    return (
        <div ref={list} className={classNames(className, drag && 'sorting')}>
            {items.map((item, index) => (
                <div
                    key={keyOf(item, index)}
                    className={classNames(rowClassName, drag?.from === index && 'dragging')}
                    style={drag ? { transform: `translateY(${shift(index)}px)` } : undefined}
                >
                    {children(item, index)}
                    <button
                        type='button'
                        className='drag-handle'
                        aria-label={`${t('admin.reorder')} ${nameOf(item, index)}`}
                        // keeps its space, so rows line up with other lists when there's nothing to reorder
                        hidden={items.length === 1}
                        onPointerDown={(e) => grab(e, index)}
                        onPointerMove={pull}
                        onPointerUp={drop}
                        onPointerCancel={() => setDrag(null)}
                        onKeyDown={(e) => {
                            const to = index + ({ ArrowUp: -1, ArrowDown: 1 }[e.key] ?? 0)
                            if (to === index || to < 0 || to >= items.length) return
                            e.preventDefault()
                            onMove(index, to)
                            // focus follows the item, so it can be moved again straight away
                            requestAnimationFrame(() =>
                                list.current?.children[to]
                                    ?.querySelector<HTMLElement>('.drag-handle')
                                    ?.focus(),
                            )
                        }}
                    >
                        <Icon name='grip' />
                    </button>
                </div>
            ))}
        </div>
    )
}
