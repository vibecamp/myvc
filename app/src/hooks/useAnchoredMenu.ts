import { type RefObject, useEffect, useLayoutEffect, useRef } from 'react'

const GAP = 4
const EDGE = 8

// opens a popover="manual" element against its anchor, flipped and nudged to stay on screen
export default function useAnchoredMenu(props: {
    open: boolean
    anchor: RefObject<HTMLElement | null>
    menu: RefObject<HTMLElement | null>
    onClose: () => void
    matchWidth?: boolean
    inset?: number
}) {
    const { open, anchor, menu, onClose, matchWidth, inset = 0 } = props
    const close = useRef(onClose)
    useEffect(() => {
        close.current = onClose
    })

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
            if (!el.contains(pressed) && !target.contains(pressed)) close.current()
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
    }, [open, anchor, menu, matchWidth, inset])
}
