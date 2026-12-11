'use client'

import { type PointerEvent, useEffect, useRef, useState } from 'react'
import { t } from '@/copy/t'
import { useStore } from '@/hooks/useStore'
import { DEFAULT_FORM_ERROR } from '@/lib/ui'
import Button from '../core/Button'
import ErrorMessage from '../core/ErrorMessage'
import Icon from '../core/Icon'
import Modal from '../core/Modal'

export const PHOTO_TYPES = 'image/jpeg,image/png,image/webp,image/gif'
const MAX_FILE_BYTES = 25 * 1024 * 1024
const OUTPUT_SIZE = 512
const MAX_ZOOM = 4

// animations upload whole, so the server can crop every frame; stills are cropped here
export type PhotoSource = { url: string; image: HTMLImageElement; animation: File | null }

async function isAnimated(file: File): Promise<boolean> {
    if (file.type === 'image/gif') return true
    if (file.type !== 'image/webp') return false
    // an animated WebP is the extended format with its animation flag set
    const head = new Uint8Array(await file.slice(0, 21).arrayBuffer())
    return String.fromCharCode(...head.slice(12, 16)) === 'VP8X' && ((head[20] ?? 0) & 0x02) !== 0
}

// checked before decoding, so an oversized or unreadable file never ties up the page
export async function loadPhoto(file: File): Promise<PhotoSource | string> {
    if (file.size > MAX_FILE_BYTES) return t('photo.tooLarge')
    if (!PHOTO_TYPES.split(',').includes(file.type)) return t('photo.unsupported')
    const url = URL.createObjectURL(file)
    const image = new Image()
    image.src = url
    try {
        await image.decode()
    } catch {
        URL.revokeObjectURL(url)
        return t('photo.unsupported')
    }
    return { url, image, animation: (await isAnimated(file)) ? file : null }
}

export async function removePhoto(jwt: string | null | undefined): Promise<boolean> {
    const res = await fetch('/api/v1/profile/photo', {
        method: 'DELETE',
        headers: jwt ? { Authorization: `Bearer ${jwt}` } : undefined,
    })
    return res.ok
}

type View = { zoom: number; x: number; y: number }

export default function PhotoCropper({
    source,
    onClose,
}: {
    source: PhotoSource | null
    onClose: () => void
}) {
    const store = useStore()
    const stage = useRef<HTMLDivElement>(null)
    const pointers = useRef(new Map<number, { x: number; y: number }>())
    const [size, setSize] = useState(0)
    const [view, setView] = useState<View>({ zoom: 1, x: 0, y: 0 })
    const [busy, setBusy] = useState(false)
    const [error, setError] = useState<string>()

    // biome-ignore lint/correctness/useExhaustiveDependencies: each newly picked photo starts centered and unzoomed
    useEffect(() => {
        setView({ zoom: 1, x: 0, y: 0 })
        setError(undefined)
    }, [source])

    useEffect(() => {
        const el = stage.current
        if (!el) return
        const observer = new ResizeObserver(() => setSize(el.clientWidth))
        observer.observe(el)
        return () => observer.disconnect()
    })

    const image = source?.image
    const cover = image && size ? size / Math.min(image.naturalWidth, image.naturalHeight) : 0
    const width = image ? image.naturalWidth * cover * view.zoom : 0
    const height = image ? image.naturalHeight * cover * view.zoom : 0

    // the photo always fills the circle, so there's never an empty edge to save
    const clamp = (next: View): View => {
        const zoom = Math.min(MAX_ZOOM, Math.max(1, next.zoom))
        const w = (image?.naturalWidth ?? 0) * cover * zoom
        const h = (image?.naturalHeight ?? 0) * cover * zoom
        const maxX = Math.max(0, (w - size) / 2)
        const maxY = Math.max(0, (h - size) / 2)
        return {
            zoom,
            x: Math.min(maxX, Math.max(-maxX, next.x)),
            y: Math.min(maxY, Math.max(-maxY, next.y)),
        }
    }

    // zooms about a point given relative to the stage's center, keeping that point under the finger
    const zoomAt = (current: View, zoom: number, px = 0, py = 0) => {
        const ratio = Math.min(MAX_ZOOM, Math.max(1, zoom)) / current.zoom
        return clamp({
            zoom,
            x: px - (px - current.x) * ratio,
            y: py - (py - current.y) * ratio,
        })
    }

    const local = (clientX: number, clientY: number) => {
        const rect = stage.current?.getBoundingClientRect()
        return rect
            ? { x: clientX - rect.left - rect.width / 2, y: clientY - rect.top - rect.height / 2 }
            : { x: 0, y: 0 }
    }

    const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
        e.currentTarget.setPointerCapture(e.pointerId)
        pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    }

    const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
        const previous = pointers.current.get(e.pointerId)
        if (!previous) return
        const others = [...pointers.current.entries()].filter(([id]) => id !== e.pointerId)
        pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
        const other = others[0]?.[1]
        if (other) {
            const before = Math.hypot(previous.x - other.x, previous.y - other.y)
            const after = Math.hypot(e.clientX - other.x, e.clientY - other.y)
            const mid = local((e.clientX + other.x) / 2, (e.clientY + other.y) / 2)
            if (before > 0) setView((v) => zoomAt(v, (v.zoom * after) / before, mid.x, mid.y))
        } else {
            const dx = e.clientX - previous.x
            const dy = e.clientY - previous.y
            setView((v) => clamp({ ...v, x: v.x + dx, y: v.y + dy }))
        }
    }

    const onPointerUp = (e: PointerEvent<HTMLDivElement>) => {
        pointers.current.delete(e.pointerId)
    }

    // React's wheel listener is passive, so the page would scroll along with the zoom
    useEffect(() => {
        const el = stage.current
        if (!el) return
        const onWheel = (e: WheelEvent) => {
            e.preventDefault()
            const rect = el.getBoundingClientRect()
            const px = e.clientX - rect.left - rect.width / 2
            const py = e.clientY - rect.top - rect.height / 2
            setView((v) => zoomAt(v, v.zoom * Math.exp(-e.deltaY * 0.002), px, py))
        }
        el.addEventListener('wheel', onWheel, { passive: false })
        return () => el.removeEventListener('wheel', onWheel)
    })

    async function save() {
        if (!image || !size) return
        setBusy(true)
        setError(undefined)
        const blob = source?.animation ?? (await render())
        const crop = source?.animation ? cropInSource() : null
        const res = blob
            ? await fetch(`/api/v1/profile/photo${crop ? `?${new URLSearchParams(crop)}` : ''}`, {
                  method: 'PUT',
                  headers: {
                      'Content-Type': blob.type,
                      ...(store.jwt ? { Authorization: `Bearer ${store.jwt}` } : undefined),
                  },
                  body: blob,
              }).catch(() => null)
            : null
        if (res?.ok) await store.people.load()
        setBusy(false)
        if (res?.ok) onClose()
        else setError(DEFAULT_FORM_ERROR)
    }

    // the visible square, in the original's pixels
    function cropInSource() {
        if (!image) return null
        const scale = image.naturalWidth / width
        return {
            x: String(Math.round(-((size - width) / 2 + view.x) * scale)),
            y: String(Math.round(-((size - height) / 2 + view.y) * scale)),
            size: String(Math.round(size * scale)),
        }
    }

    async function render() {
        if (!image) return null
        const canvas = document.createElement('canvas')
        canvas.width = OUTPUT_SIZE
        canvas.height = OUTPUT_SIZE
        const g = canvas.getContext('2d')
        const k = OUTPUT_SIZE / size
        if (g) {
            g.imageSmoothingQuality = 'high'
            g.drawImage(
                image,
                ((size - width) / 2 + view.x) * k,
                ((size - height) / 2 + view.y) * k,
                width * k,
                height * k,
            )
        }
        const encode = (type: string, quality: number) =>
            new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality))
        // browsers that can't write WebP hand back a PNG instead, so JPEG is the fallback
        const blob = await encode('image/webp', 0.9)
        return blob?.type === 'image/webp' ? blob : await encode('image/jpeg', 0.92)
    }

    return (
        <Modal
            isOpen={source != null}
            onClose={busy ? undefined : onClose}
            title={t('photo.title')}
        >
            {() => (
                <div className='stack photo-cropper'>
                    <div
                        ref={stage}
                        className='crop-stage'
                        onPointerDown={onPointerDown}
                        onPointerMove={onPointerMove}
                        onPointerUp={onPointerUp}
                        onPointerCancel={onPointerUp}
                    >
                        {source && (
                            // biome-ignore lint/performance/noImgElement: a local file the browser is cropping, which next/image can't serve
                            <img
                                src={source.url}
                                alt=''
                                draggable={false}
                                style={{
                                    width,
                                    height,
                                    left: (size - width) / 2 + view.x,
                                    top: (size - height) / 2 + view.y,
                                }}
                            />
                        )}
                    </div>
                    <label className='crop-zoom'>
                        <Icon name='remove' />
                        <input
                            type='range'
                            min={1}
                            max={MAX_ZOOM}
                            step={0.01}
                            value={view.zoom}
                            aria-label={t('photo.zoom')}
                            onChange={(e) => setView((v) => zoomAt(v, Number(e.target.value)))}
                        />
                        <Icon name='add' />
                    </label>
                    <div className='stack tight sheet-actions'>
                        <ErrorMessage error={error} />
                        <Button isPrimary isLoading={busy} onClick={() => void save()}>
                            {t('common.save')}
                        </Button>
                        <Button isBorderless onClick={onClose} disabled={busy}>
                            {t('common.cancel')}
                        </Button>
                    </div>
                </div>
            )}
        </Modal>
    )
}
