import sharp, { type Region } from 'sharp'

export const PHOTO_SIZE = 512
// stills arrive already cropped and scaled by the browser; animations arrive whole, cropped here
export const MAX_UPLOAD_BYTES = 25 * 1024 * 1024
const MAX_PIXELS = 2048 * 2048
// frames beyond these are dropped rather than refused, so a long animation just loops sooner
const MAX_FRAMES = 150
const MAX_ANIMATION_PIXELS = 60_000_000
const ANIMATION_ENCODINGS = [
    { size: 320, quality: 70 },
    { size: 240, quality: 60 },
] as const
const MAX_ANIMATION_BYTES = 4 * 1024 * 1024
const WEBP_MAX = 65535
const UPLOADS_PER_HOUR = 10

export class UnsupportedImage extends Error {}

export type Crop = { x: number; y: number; size: number }
export type NormalizedPhoto = { still: Buffer; animation: Buffer | null }

// checked before any decoder sees the bytes, so formats like SVG never reach one
const SIGNATURES: readonly (readonly (number | null)[])[] = [
    [0xff, 0xd8, 0xff],
    [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a],
    [0x52, 0x49, 0x46, 0x46, null, null, null, null, 0x57, 0x45, 0x42, 0x50],
    [0x47, 0x49, 0x46, 0x38],
]

const matches = (bytes: Uint8Array, signature: readonly (number | null)[]) =>
    bytes.length >= signature.length && signature.every((b, i) => b == null || bytes[i] === b)

// re-encoding drops everything but the pixels: metadata, location, trailing payloads
export async function normalizePhoto(upload: Uint8Array, crop?: Crop): Promise<NormalizedPhoto> {
    if (!SIGNATURES.some((s) => matches(upload, s))) throw new UnsupportedImage()
    try {
        const meta = await sharp(upload, { animated: true, limitInputPixels: false }).metadata()
        const width = meta.width ?? 0
        const height = meta.pageHeight ?? meta.height ?? 0
        if (!width || !height || width * height > MAX_PIXELS) throw new UnsupportedImage()
        const pages = meta.pages ?? 1
        const animated = pages > 1 && (meta.format === 'gif' || meta.format === 'webp')
        if (!animated) {
            if (!['jpeg', 'png', 'webp', 'gif'].includes(meta.format ?? ''))
                throw new UnsupportedImage()
            // a one-frame GIF arrives whole like any animation, so it still needs cropping
            const region = crop ? cropRegion(width, height, crop) : null
            return { still: await still(upload, { page: 0 }, region), animation: null }
        }
        const region = cropRegion(width, height, crop)
        const frames = Math.min(
            pages,
            MAX_FRAMES,
            Math.floor(MAX_ANIMATION_PIXELS / (width * height)),
        )
        const delay = (meta.delay ?? [])
            .slice(0, frames)
            .map((d) => Math.min(WEBP_MAX, Math.max(20, d || 100)))
        // GIFs can ask for more repeats than WebP allows, which in practice means forever
        const loop = (meta.loop ?? 0) > WEBP_MAX ? 0 : (meta.loop ?? 0)
        for (const { size, quality } of ANIMATION_ENCODINGS) {
            const data = await sharp(upload, {
                animated: true,
                pages: frames,
                limitInputPixels: false,
            })
                .extract(region)
                .resize(size, size)
                .webp({ quality, loop, delay: delay.length ? delay : undefined })
                .toBuffer()
            if (data.length <= MAX_ANIMATION_BYTES) {
                return { still: await still(upload, { page: 0 }, region), animation: data }
            }
        }
        // even the smallest encoding was too heavy, so the first frame stands in for it
        return { still: await still(upload, { page: 0 }, region), animation: null }
    } catch (error) {
        if (error instanceof UnsupportedImage) throw error
        // most are bad files, but logging them keeps a processing bug from passing as one
        console.warn('photo rejected:', error instanceof Error ? error.message : error)
        throw new UnsupportedImage()
    }
}

function still(upload: Uint8Array, options: { page: number }, region: Region | null) {
    const image = sharp(upload, { ...options, limitInputPixels: MAX_PIXELS }).rotate()
    return (region ? image.extract(region) : image)
        .resize(PHOTO_SIZE, PHOTO_SIZE, { fit: 'cover' })
        .webp({ quality: 82 })
        .toBuffer()
}

// the browser's crop, kept inside the frame; without one, the centred square
function cropRegion(width: number, height: number, crop?: Crop): Region {
    const fallback = Math.min(width, height)
    const size = Math.max(1, Math.min(Math.round(crop?.size ?? fallback), width, height))
    const left = Math.min(Math.max(0, Math.round(crop?.x ?? (width - size) / 2)), width - size)
    const top = Math.min(Math.max(0, Math.round(crop?.y ?? (height - size) / 2)), height - size)
    return { left, top, width: size, height: size }
}

const recentUploads = new Map<string, number[]>()

// every replaced photo stays in the bucket for 30 days, so uploads per account are capped
export function allowUpload(accountId: string): boolean {
    const now = Date.now()
    const recent = (recentUploads.get(accountId) ?? []).filter((t) => now - t < 3_600_000)
    if (recent.length >= UPLOADS_PER_HOUR) return false
    recentUploads.set(accountId, [...recent, now])
    return true
}
