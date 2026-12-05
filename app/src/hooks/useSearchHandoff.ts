'use client'

import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useNav } from '@/components/NavStack'

export default function useSearchHandoff(loading: boolean) {
    const { screenKey, getScreenState } = useNav()
    const searchRef = useRef<HTMLDivElement>(null)
    const [inTopBar, setInTopBar] = useState(false)

    // judged from the scroll position being restored, so the first frame shows the right header
    useLayoutEffect(() => {
        const el = searchRef.current
        const root = el?.closest('.page-scroll')
        if (loading || !el || !root || !screenKey) return
        const restoring = getScreenState(screenKey)?.scrollTop ?? 0
        const box = el.getBoundingClientRect()
        const top = box.top - root.getBoundingClientRect().top + root.scrollTop
        setInTopBar(restoring > top + box.height / 2)
    }, [getScreenState, loading, screenKey])

    useEffect(() => {
        const el = searchRef.current
        if (loading || !el) return
        const observer = new IntersectionObserver(
            ([entry]) => {
                if (!entry) return
                const above = entry.boundingClientRect.top < (entry.rootBounds?.top ?? 0)
                setInTopBar(above && entry.intersectionRatio < 0.5)
            },
            { root: el.closest('.page-scroll'), threshold: [0, 0.5, 1] },
        )
        observer.observe(el)
        return () => {
            observer.disconnect()
            setInTopBar(false)
        }
    }, [loading])

    return { searchRef, inTopBar }
}
