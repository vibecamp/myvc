import { randomUUID } from 'node:crypto'
import { crc32, deflateSync } from 'node:zlib'
import { NextRequest } from 'next/server'
import { describe, expect, it } from 'vitest'
import { createAccountJwt } from '@/server/auth'
import { PUT } from '../app/api/v1/profile/photo/route'

// 50000×50000 pixels in about a kilobyte: decoding it would need gigabytes
function bombPng(): Buffer {
    const chunk = (type: string, data: Buffer) => {
        const body = Buffer.concat([Buffer.from(type), data])
        const length = Buffer.alloc(4)
        length.writeUInt32BE(data.length)
        const crc = Buffer.alloc(4)
        crc.writeUInt32BE(crc32(body))
        return Buffer.concat([length, body, crc])
    }
    const header = Buffer.alloc(13)
    header.writeUInt32BE(50_000, 0)
    header.writeUInt32BE(50_000, 4)
    header[8] = 1
    return Buffer.concat([
        Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
        chunk('IHDR', header),
        chunk('IDAT', deflateSync(Buffer.alloc(6_251 * 200))),
        chunk('IEND', Buffer.alloc(0)),
    ])
}

describe('profile photo upload', () => {
    it('refuses a decompression bomb without decoding it', async () => {
        const jwt = await createAccountJwt({ account_id: randomUUID() })
        const started = Date.now()
        const res = await PUT(
            new NextRequest('http://localhost/api/v1/profile/photo', {
                method: 'PUT',
                headers: { Authorization: `Bearer ${jwt}`, 'Content-Type': 'image/png' },
                body: new Uint8Array(bombPng()),
            }),
        )
        expect(res.status).toBe(415)
        expect(Date.now() - started).toBeLessThan(1_000)
    })
})
