import { AwsV4Signer } from 'aws4fetch'
import { env } from '@/env'

const imageUrl = (imageId: string) =>
    `${env.SPACES_ENDPOINT}/${env.SPACES_BUCKET}/images/${encodeURIComponent(imageId)}`

// aws4fetch's own fetch passes Next's fetch a Request, which loses the body's length, and Spaces rejects chunked uploads
async function send(
    url: string,
    method: 'PUT' | 'DELETE',
    body?: Uint8Array<ArrayBuffer>,
    headers?: Record<string, string>,
) {
    const signed = await new AwsV4Signer({
        url,
        method,
        headers,
        body,
        accessKeyId: env.SPACES_ACCESS_KEY_ID,
        secretAccessKey: env.SPACES_SECRET_ACCESS_KEY,
        service: 's3',
        region: 'us-east-1',
    }).sign()
    return fetch(signed.url, { method, headers: signed.headers, body })
}

export async function storeImage(imageId: string, body: Uint8Array, contentType: string) {
    const res = await send(imageUrl(imageId), 'PUT', new Uint8Array(body), {
        'Content-Type': contentType,
        'Cache-Control': 'public, max-age=31536000, immutable',
        'x-amz-acl': 'public-read',
    })
    if (!res.ok) {
        throw new Error(`storing image ${imageId} failed with ${res.status}: ${await res.text()}`)
    }
}

export async function deleteImage(imageId: string) {
    const res = await send(imageUrl(imageId), 'DELETE')
    if (!res.ok && res.status !== 404) {
        throw new Error(`deleting image ${imageId} failed with ${res.status}: ${await res.text()}`)
    }
}
