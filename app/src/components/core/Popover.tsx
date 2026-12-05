'use client'

import { type ReactNode, useEffect, useRef } from 'react'
import { classNames } from '@/lib/ui'

type Props = {
    open: boolean
    onClose: () => void
    trigger: ReactNode
    children: ReactNode
    label: string
    className?: string
    align?: 'start' | 'end'
}

export default function Popover({
    open,
    onClose,
    trigger,
    children,
    label,
    className,
    align = 'end',
}: Props) {
    const anchor = useRef<HTMLDivElement>(null)
    useEffect(() => {
        if (!open) return
        // info dialogs opened from inside the popover render outside it, so presses there don't count as leaving
        const onPress = (e: PointerEvent) => {
            const target = e.target as Element
            if (anchor.current?.contains(target) || target.closest('dialog')) return
            onClose()
        }
        const onKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape' && !document.querySelector('dialog[open]')) onClose()
        }
        document.addEventListener('pointerdown', onPress)
        document.addEventListener('keydown', onKey)
        return () => {
            document.removeEventListener('pointerdown', onPress)
            document.removeEventListener('keydown', onKey)
        }
    }, [onClose, open])
    return (
        <div ref={anchor} className={classNames('popover-anchor', className)}>
            {trigger}
            {open && (
                <div className={classNames('popover', align)} role='dialog' aria-label={label}>
                    {children}
                </div>
            )}
        </div>
    )
}
