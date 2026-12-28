'use client'

import { useEffect, useState } from 'react'
import { useNav } from '../NavStack'

// remembers the tab, so coming back to the page returns to it
export function useTab<T extends string>(tabs: readonly T[], initial: T) {
    const { screenKey, getScreenState, setScreenState } = useNav()
    const [tab, setTab] = useState<T>(() => {
        const last = screenKey ? getScreenState(screenKey)?.adminTab : undefined
        return tabs.find((x) => x === last) ?? initial
    })
    useEffect(() => {
        if (screenKey) setScreenState(screenKey, { adminTab: tab })
    }, [tab, screenKey, setScreenState])
    return [tab, setTab] as const
}
