'use client'

import {
    type FocusEvent,
    type PointerEvent,
    useEffect,
    useLayoutEffect,
    useRef,
    useState,
} from 'react'
import { createPortal } from 'react-dom'

type Tip = { text: string; anchor: DOMRect }

// shows on hover with a mouse and on tap with a finger, kept clear of the screen's edges
export function useTooltip() {
    const [tip, setTip] = useState<Tip | null>(null)
    const bubble = useRef<HTMLDivElement>(null)
    const timer = useRef<number | undefined>(undefined)
    const entered = useRef<{ x: number; y: number } | null>(null)
    const cancel = () => {
        window.clearTimeout(timer.current)
        timer.current = undefined
    }
    useEffect(() => () => window.clearTimeout(timer.current), [])

    useLayoutEffect(() => {
        const el = bubble.current
        if (!tip || !el) return
        const { anchor } = tip
        const left = anchor.left + anchor.width / 2 - el.offsetWidth / 2
        const above = anchor.top - el.offsetHeight - 8
        el.style.left = `${Math.min(Math.max(8, left), window.innerWidth - el.offsetWidth - 8)}px`
        el.style.top = `${above >= 8 ? above : anchor.bottom + 8}px`
    }, [tip])

    useEffect(() => {
        if (!tip) return
        const hide = () => setTip(null)
        window.addEventListener('scroll', hide, true)
        document.addEventListener('pointerdown', hide)
        return () => {
            window.removeEventListener('scroll', hide, true)
            document.removeEventListener('pointerdown', hide)
        }
    }, [tip])

    const show = (text: string, el: Element) => setTip({ text, anchor: el.getBoundingClientRect() })
    const props = (text: string, { onTap = true } = {}) => ({
        // content moving under a still pointer also counts as entering, so only real movement shows the tip
        onPointerEnter: (e: PointerEvent) => {
            if (e.pointerType === 'mouse') entered.current = { x: e.clientX, y: e.clientY }
        },
        onPointerMove: (e: PointerEvent) => {
            if (e.pointerType !== 'mouse' || tip || timer.current != null) return
            if (entered.current?.x === e.clientX && entered.current.y === e.clientY) return
            const target = e.currentTarget
            timer.current = window.setTimeout(() => {
                timer.current = undefined
                show(text, target)
            }, 300)
        },
        onPointerLeave: (e: PointerEvent) => {
            if (e.pointerType !== 'mouse') return
            cancel()
            entered.current = null
            setTip(null)
        },
        // a click focuses its button too, which shouldn't pop the tip up just as the click acts
        onFocus: (e: FocusEvent) => {
            if (e.currentTarget.matches(':focus-visible')) show(text, e.currentTarget)
        },
        onBlur: () => setTip(null),
        ...(onTap && { onClick: (e: { currentTarget: Element }) => show(text, e.currentTarget) }),
    })
    const element = tip
        ? createPortal(
              <div ref={bubble} role='tooltip' className='tooltip'>
                  {tip.text}
              </div>,
              document.body,
          )
        : null
    return { props, element }
}
