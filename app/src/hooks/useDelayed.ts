import { useEffect, useState } from 'react'

// turns true only once `on` has held for `ms`, and false right away
export default function useDelayed(on: boolean, ms: number): boolean {
    const [elapsed, setElapsed] = useState(false)
    useEffect(() => {
        if (!on) return
        const timer = setTimeout(() => setElapsed(true), ms)
        return () => {
            clearTimeout(timer)
            setElapsed(false)
        }
    }, [on, ms])
    return on && elapsed
}
