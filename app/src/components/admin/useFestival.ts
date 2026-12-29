'use client'

import { useEffect, useState } from 'react'
import type { Festival } from '@/contract/route-types'
import { currentFestival } from '@/lib/rules'
import { useNav } from '../NavStack'

// starts on the festival that's coming up or under way, else the latest one, and remembers a different pick
export function useFestival(festivals: readonly Festival[] = []) {
    const { screenKey, getScreenState, setScreenState } = useNav()
    const [picked, setPicked] = useState(() =>
        screenKey ? getScreenState(screenKey)?.festivalId : undefined,
    )
    useEffect(() => {
        if (screenKey && picked) setScreenState(screenKey, { festivalId: picked })
    }, [picked, screenKey, setScreenState])
    const festival = festivals.find((f) => f.festival_id === picked) ?? currentFestival(festivals)
    return [festival, setPicked] as const
}
