'use client'

import {
    createContext,
    type ReactNode,
    useCallback,
    useContext,
    useLayoutEffect,
    useMemo,
    useRef,
    useState,
} from 'react'

import { classNames } from '@/lib/ui'

const ToastContext = createContext<(text: string) => void>(() => {})

const LEAVE_MS = 160
const GAP = 12

export function ToastProvider({ children }: { children: ReactNode }) {
    const [shown, setShown] = useState<{ text: string; bottom?: number } | null>(null)
    const element = useRef<HTMLDivElement>(null)
    const [leaving, setLeaving] = useState(false)
    const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

    const show = useCallback((next: string) => {
        clearTimeout(timer.current)
        setLeaving(false)
        const bar = document.querySelector('.review-bar, .save-bar.shown')
        setShown({
            text: next,
            bottom: bar ? window.innerHeight - bar.getBoundingClientRect().top + GAP : undefined,
        })
        timer.current = setTimeout(() => {
            setLeaving(true)
            timer.current = setTimeout(() => setShown(null), LEAVE_MS)
        }, 2500)
    }, [])

    // reopened each time, since whatever opened last sits on top and that may be a modal
    useLayoutEffect(() => {
        if (!shown) return
        element.current?.hidePopover()
        element.current?.showPopover()
    }, [shown])

    const value = useMemo(() => show, [show])

    return (
        <ToastContext.Provider value={value}>
            {children}
            {shown && (
                <div
                    ref={element}
                    popover='manual'
                    className={classNames('toast', leaving && 'leaving')}
                    style={{ bottom: shown.bottom }}
                >
                    {shown.text}
                </div>
            )}
        </ToastContext.Provider>
    )
}

export function useToast() {
    return useContext(ToastContext)
}
