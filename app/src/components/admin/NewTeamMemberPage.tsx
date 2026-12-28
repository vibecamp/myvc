'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import type { AdminAccount } from '@/contract/route-types'
import { t } from '@/copy/t'
import { isFirstLoad, usePromise } from '@/hooks/usePromise'
import useSearchHandoff from '@/hooks/useSearchHandoff'
import { useStore } from '@/hooks/useStore'
import { vibefetch } from '@/lib/fetch'
import { adminRolesPath } from '@/lib/routes'
import { matchesSearch } from '@/lib/search'
import { classNames } from '@/lib/ui'
import SearchField from '../core/SearchField'
import { useNav } from '../NavStack'
import { type HeaderSearch, usePageHeader } from '../PageHeader'
import PageLoading from '../PageLoading'
import { hashString } from '../people/Avatar'
import { PersonCard } from '../people/PeopleList'

// thousands of accounts are too many cards to build at once on a phone, so more appear as you near the end
const BATCH = 60

const matchesAccount = (a: AdminAccount, query: string) =>
    [a.name, a.email_address, a.twitter_handle, a.bio].some(
        (text) => text != null && matchesSearch(text, query),
    )

export default function NewTeamMemberPage() {
    const store = useStore()
    const { screenKey, getScreenState, setScreenState } = useNav()
    const saved = screenKey ? getScreenState(screenKey) : undefined
    // a fresh order each visit, kept while you come back to the same list
    const [seed] = useState(() => saved?.peopleSeed ?? Math.floor(Math.random() * 2 ** 31))
    useEffect(() => {
        if (screenKey) setScreenState(screenKey, { peopleSeed: seed })
    }, [screenKey, seed, setScreenState])
    const [query, setQuery] = useState(saved?.peopleSearch ?? '')
    const [limit, setLimit] = useState(BATCH)
    const changeQuery = useCallback(
        (text: string) => {
            setQuery(text)
            setLimit(BATCH)
            if (screenKey) setScreenState(screenKey, { peopleSearch: text })
        },
        [screenKey, setScreenState],
    )

    const loaded = usePromise(
        async () => (await vibefetch(store.jwt, '/admin/roles/accounts', 'get', undefined)).body,
        [store.jwt],
    )
    const loading = isFirstLoad(loaded.state)
    const { searchRef, inTopBar } = useSearchHandoff(loading)
    const search = useMemo(
        (): HeaderSearch => ({
            value: query,
            onChange: changeQuery,
            placeholder: t('events.searchPlaceholder'),
            inTopBar,
        }),
        [changeQuery, inTopBar, query],
    )
    usePageHeader({ search })

    const accounts = loaded.state.result?.accounts
    const ordered = useMemo(
        () =>
            (accounts ?? [])
                .slice()
                .sort((a, b) => hashString(a.account_id + seed) - hashString(b.account_id + seed)),
        [accounts, seed],
    )
    const shown = useMemo(() => ordered.filter((a) => matchesAccount(a, query)), [ordered, query])
    const hasMore = shown.length > limit

    // a fresh marker per batch, so it reports at once if the end is still in reach
    const watchEnd = useCallback((el: HTMLDivElement | null) => {
        if (!el) return
        const observer = new IntersectionObserver(
            ([entry]) => {
                if (entry?.isIntersecting) setLimit((n) => n + BATCH)
            },
            { root: el.closest('.page-scroll'), rootMargin: '1200px 0px' },
        )
        observer.observe(el)
        return () => observer.disconnect()
    }, [])

    if (loading) return <PageLoading />
    if (!accounts) return <PageLoading error />

    return (
        <div className='page narrow people-page'>
            <div ref={searchRef} className={classNames('page-search', inTopBar && 'away')}>
                <SearchField search={search} hidden={inTopBar} />
            </div>

            {shown.slice(0, limit).map((a) => (
                <PersonCard key={a.account_id} person={a} href={adminRolesPath(a.account_id)} />
            ))}

            {hasMore && <div key={limit} ref={watchEnd} />}

            {query && shown.length === 0 && (
                <p className='empty-state'>{t('eventEditor.locationNoMatches')}</p>
            )}
        </div>
    )
}
