import { useLayoutEffect, useRef, useState } from 'react'

const GAP = 4
const EDGE = 8

// a popover="manual" element that opens against its anchor, flipped and nudged to stay on screen
export default function useAnchoredMenu<Anchor extends HTMLElement>({
    matchWidth,
    inset = 0,
}: {
    matchWidth?: boolean
    inset?: number
} = {}) {
    const anchor = useRef<Anchor>(null)
    const menu = useRef<HTMLDivElement>(null)
    const [open, setOpen] = useState(false)

    useLayoutEffect(() => {
        const el = menu.current
        const target = anchor.current
        if (!open || !el || !target) return
        // the top layer sits above every card, bar and modal, so nothing can cut the menu off
        el.showPopover()
        const place = () => {
            const box = target.getBoundingClientRect()
            const below = window.innerHeight - box.bottom - GAP - EDGE
            const above = box.top - GAP - EDGE
            const up = el.scrollHeight > below && above > below
            el.style.maxHeight = `${up ? above : below}px`
            if (matchWidth) el.style.width = `${box.width}px`
            const left = Math.min(box.left - inset, window.innerWidth - el.offsetWidth - EDGE)
            el.style.left = `${Math.max(EDGE, left)}px`
            el.style.top = `${up ? box.top - GAP - el.offsetHeight : box.bottom + GAP}px`
        }
        place()
        const onPress = (e: PointerEvent) => {
            const pressed = e.target as Node
            if (!el.contains(pressed) && !target.contains(pressed)) setOpen(false)
        }
        // picking several grows the field, which moves the menu under it
        const resized = new ResizeObserver(place)
        resized.observe(target)
        window.addEventListener('scroll', place, true)
        window.addEventListener('resize', place)
        document.addEventListener('pointerdown', onPress)
        return () => {
            resized.disconnect()
            window.removeEventListener('scroll', place, true)
            window.removeEventListener('resize', place)
            document.removeEventListener('pointerdown', onPress)
        }
    }, [open, matchWidth, inset])

    return { anchor, menu, open, setOpen }
}
