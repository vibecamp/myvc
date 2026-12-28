import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

type UsePromiseResult<T> = {
    state: RequestState<T>
    load: () => Promise<T | undefined>
    // refreshes the shared result for the next page without redrawing this one
    preload: () => Promise<void>
}

type MutableRequestState<T> =
    | { kind: 'idle'; result: Readonly<T> | undefined; error: undefined }
    | { kind: 'loading'; result: Readonly<T> | undefined; error: undefined }
    | { kind: 'result'; result: Readonly<T>; error: undefined }
    | { kind: 'error'; result: Readonly<T> | undefined; error: unknown }

export type RequestState<T> = Readonly<MutableRequestState<T>>

// true only before the first result: a reload keeps showing the previous result instead of an empty state
export const isFirstLoad = <T>(state: RequestState<T>) =>
    state.kind === 'loading' && state.result === undefined

const IDLE_STATE = { kind: 'idle', result: undefined, error: undefined } as const
const LOADING_STATE = { kind: 'loading', result: undefined, error: undefined } as const

// results shared by pages that load the same thing, so moving between them starts with it already there
const shared = new Map<string, unknown>()

function startState<T>(cacheKey: string | undefined): RequestState<T> {
    const result = cacheKey == null ? undefined : (shared.get(cacheKey) as T | undefined)
    return result === undefined ? LOADING_STATE : { kind: 'loading', result, error: undefined }
}

export function usePromise<T>(
    fn: () => Promise<T> | T,
    deps: readonly unknown[],
    { lazy, cacheKey }: { lazy?: boolean; cacheKey?: string } = {},
): UsePromiseResult<T> {
    // biome-ignore lint/correctness/useExhaustiveDependencies: the caller supplies the dependency list, exactly as with useCallback itself
    const request = useCallback(fn, deps)

    const [state, setState] = useState<RequestState<T>>(() =>
        lazy ? IDLE_STATE : startState(cacheKey),
    )

    const [stateRequest, setStateRequest] = useState(() => request)

    const latestRequestId = useRef<string | undefined>(undefined)
    const latestLoad = useRef<Promise<T | undefined> | undefined>(undefined)
    const loadedRequest = useRef<typeof request | undefined>(undefined)
    const load = useCallback((): Promise<T | undefined> => {
        const thisRequestId = String(Math.random())
        latestRequestId.current = thisRequestId
        // only a reload of the same request may keep showing its result; new inputs (e.g. another account) start clean
        const reloading = !lazy && loadedRequest.current === request
        loadedRequest.current = request

        setStateRequest(() => request)
        setState((prev) =>
            reloading
                ? { kind: 'loading', result: prev.result, error: undefined }
                : startState(lazy ? undefined : cacheKey),
        )

        const run = (async () => {
            try {
                const result = await request()
                // a newer load replaced this one's result, so wait for it: once load() resolves, the state is current
                if (thisRequestId !== latestRequestId.current) return latestLoad.current
                // a reload that comes back empty has failed, so what's on screen stays
                setState((prev) =>
                    reloading && result == null && prev.result != null
                        ? { kind: 'error', result: prev.result, error: undefined }
                        : { kind: 'result', result, error: undefined },
                )
                if (cacheKey != null && result != null) shared.set(cacheKey, result)
                return result
            } catch (error: unknown) {
                if (thisRequestId !== latestRequestId.current) return latestLoad.current
                setState((prev) => ({
                    kind: 'error',
                    result: reloading ? prev.result : undefined,
                    error,
                }))
                console.error(error)
                return undefined
            }
        })()
        latestLoad.current = run
        return run
    }, [cacheKey, lazy, request])

    const preload = useCallback(async () => {
        const result = await request()
        if (cacheKey != null && result != null) shared.set(cacheKey, result)
    }, [cacheKey, request])

    useEffect(() => {
        if (!lazy) {
            void load()
        }
    }, [lazy, load])

    const currentState: RequestState<T> =
        !lazy && stateRequest !== request ? startState(cacheKey) : state

    return useMemo(() => ({ state: currentState, load, preload }), [currentState, load, preload])
}
