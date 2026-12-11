import type { NextRequest } from 'next/server'
import { getJwtPayload } from '@/server/auth'
import { allowUpload, type Crop, MAX_UPLOAD_BYTES, UnsupportedImage } from '@/server/photos'
import { removeProfilePhoto, setProfilePhoto } from '@/server/profiles'

export const dynamic = 'force-dynamic'

const reply = (body: unknown, status: number) =>
    Response.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } })

// stops reading once the limit is passed, whatever Content-Length claimed
async function readCapped(req: NextRequest, max: number): Promise<Buffer | null> {
    if (Number(req.headers.get('content-length') ?? 0) > max) return null
    const reader = req.body?.getReader()
    if (!reader) return Buffer.alloc(0)
    const chunks: Uint8Array[] = []
    let size = 0
    for (;;) {
        const { done, value } = await reader.read()
        if (done) return Buffer.concat(chunks)
        size += value.byteLength
        if (size > max) {
            await reader.cancel()
            return null
        }
        chunks.push(value)
    }
}

// animations arrive uncropped, with the square that was picked in source pixels
function cropFrom(req: NextRequest): Crop | undefined {
    const params = req.nextUrl.searchParams
    if (!params.has('size')) return undefined
    const crop = {
        x: Number(params.get('x')),
        y: Number(params.get('y')),
        size: Number(params.get('size')),
    }
    return Object.values(crop).every(Number.isFinite) && crop.size > 0 ? crop : undefined
}

export async function PUT(req: NextRequest) {
    const jwt = await getJwtPayload(req)
    if (!jwt) return reply(null, 401)
    if (!allowUpload(jwt.account_id)) return reply(null, 429)
    const upload = await readCapped(req, MAX_UPLOAD_BYTES)
    if (!upload) return reply(null, 413)
    try {
        return reply(
            { image_id: await setProfilePhoto(jwt.account_id, upload, cropFrom(req)) },
            200,
        )
    } catch (error) {
        if (error instanceof UnsupportedImage) return reply(null, 415)
        console.error('[PUT /api/v1/profile/photo]', error)
        return reply(null, 500)
    }
}

export async function DELETE(req: NextRequest) {
    const jwt = await getJwtPayload(req)
    if (!jwt) return reply(null, 401)
    try {
        return reply(await removeProfilePhoto(jwt.account_id), 200)
    } catch (error) {
        console.error('[DELETE /api/v1/profile/photo]', error)
        return reply(null, 500)
    }
}
