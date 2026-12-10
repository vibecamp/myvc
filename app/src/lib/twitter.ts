const HANDLE = /^[A-Za-z0-9_]{1,15}$/

// accepts what people paste ("@name", "x.com/name", "https://twitter.com/name/") and keeps the bare handle
export function normalizeTwitterHandle(input: string | null | undefined): string | null {
    const handle = (input ?? '')
        .trim()
        .replace(/^https?:\/\//i, '')
        .replace(/^(www\.)?(twitter|x)\.com\//i, '')
        .replace(/^@/, '')
        .replace(/[/?#].*$/, '')
    return handle === '' ? null : handle
}

export const isValidTwitterHandle = (handle: string | null) => handle == null || HANDLE.test(handle)

export const twitterUrl = (handle: string) => `https://x.com/${handle}`
