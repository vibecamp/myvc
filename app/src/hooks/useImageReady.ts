import { useEffect, useReducer } from 'react'

const ready = new Set<string>()
// once collected, the browser can drop the download and refetch it when a mask first uses it
const retained: HTMLImageElement[] = []

export function preloadImage(src: string, onReady?: () => void) {
    if (ready.has(src)) return
    const image = new Image()
    // masks fetch with CORS, so preloading in the same mode lets the mask reuse this download
    image.crossOrigin = 'anonymous'
    image.onload = () => {
        ready.add(src)
        onReady?.()
    }
    image.src = src
    retained.push(image)
}

// a CSS mask that hasn't loaded hides its element entirely, so masks wait for this
export default function useImageReady(src: string | undefined): boolean {
    const [, rerender] = useReducer((n: number) => n + 1, 0)
    useEffect(() => {
        if (src) preloadImage(src, rerender)
    }, [src])
    return src != null && ready.has(src)
}
