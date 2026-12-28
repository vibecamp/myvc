'use client'

import { useEffect, useState } from 'react'
import type { AdminFestival } from '@/contract/route-types'
import dayjs from '@/lib/dayjs'
import { useNav } from '../NavStack'

// starts on the festival that's coming up or under way, else the latest one, and remembers a different pick
export function useFestival(festivals: readonly AdminFestival[] = []) {
    const { screenKey, getScreenState, setScreenState } = useNav()
    const [picked, setPicked] = useState(() =>
        screenKey ? getScreenState(screenKey)?.festivalId : undefined,
    )
    useEffect(() => {
        if (screenKey && picked) setScreenState(screenKey, { festivalId: picked })
    }, [picked, screenKey, setScreenState])
    const today = dayjs().format('YYYY-MM-DD')
    const festival =
        festivals.find((f) => f.festival_id === picked) ??
        festivals.findLast((f) => f.end_date >= today) ??
        festivals[0]
    return [festival, setPicked] as const
}
