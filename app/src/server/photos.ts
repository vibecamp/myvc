import sharp from 'sharp'

export const PHOTO_SIZE = 512
// the browser crops and scales before uploading, so anything near this size isn't a real upload
export const MAX_UPLOAD_BYTES = 2 * 1024 * 1024
const MAX_PIXELS = 2048 * 2048
const UPLOADS_PER_HOUR = 10

export class UnsupportedImage extends Error {}

// checked before any decoder sees the bytes, so formats like SVG never reach one
const SIGNATURES: readonly (readonly (number | null)[])[] = [
    [0xff, 0xd8, 0xff],
    [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a],
    [0x52, 0x49, 0x46, 0x46, null, null, null, null, 0x57, 0x45, 0x42, 0x50],
]

const matches = (bytes: Uint8Array, signature: readonly (number | null)[]) =>
    bytes.length >= signature.length && signature.every((b, i) => b == null || bytes[i] === b)

// re-encoding drops everything but the pixels: metadata, location, trailing payloads
export async function normalizePhoto(upload: Uint8Array): Promise<Buffer> {
    if (!SIGNATURES.some((s) => matches(upload, s))) throw new UnsupportedImage()
    try {
        const image = sharp(upload, { limitInputPixels: MAX_PIXELS, animated: false })
        const { format } = await image.metadata()
        if (format !== 'jpeg' && format !== 'png' && format !== 'webp') throw new UnsupportedImage()
        return await image
            .rotate()
            .resize(PHOTO_SIZE, PHOTO_SIZE, { fit: 'cover' })
            .webp({ quality: 82 })
            .toBuffer()
    } catch {
        throw new UnsupportedImage()
    }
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
