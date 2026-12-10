import { AwsClient } from 'aws4fetch'
import { env } from '@/env'

const s3 = new AwsClient({
    accessKeyId: env.SPACES_ACCESS_KEY_ID,
    secretAccessKey: env.SPACES_SECRET_ACCESS_KEY,
    service: 's3',
    region: 'us-east-1',
})

const imageUrl = (imageId: string) =>
    `${env.SPACES_ENDPOINT}/${env.SPACES_BUCKET}/images/${encodeURIComponent(imageId)}`

export async function storeImage(imageId: string, body: Uint8Array, contentType: string) {
    const res = await s3.fetch(imageUrl(imageId), {
        method: 'PUT',
        body: new Uint8Array(body),
        headers: {
            'Content-Type': contentType,
            'Cache-Control': 'public, max-age=31536000, immutable',
            'x-amz-acl': 'public-read',
        },
    })
    if (!res.ok) throw new Error(`storing image ${imageId} failed with ${res.status}`)
}

export async function deleteImage(imageId: string) {
    const res = await s3.fetch(imageUrl(imageId), { method: 'DELETE' })
    if (!res.ok && res.status !== 404) {
        throw new Error(`deleting image ${imageId} failed with ${res.status}`)
    }
}
