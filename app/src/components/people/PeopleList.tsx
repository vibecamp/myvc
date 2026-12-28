'use client'

import Link from 'next/link'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { PersonJson } from '@/contract/route-types'
import { t } from '@/copy/t'
import usePrefetchWhenVisible from '@/hooks/usePrefetchWhenVisible'
import { isFirstLoad } from '@/hooks/usePromise'
import useSearchHandoff from '@/hooks/useSearchHandoff'
import { useStore } from '@/hooks/useStore'
import { personPath } from '@/lib/routes'
import { matchesSearch } from '@/lib/search'
import { classNames } from '@/lib/ui'
import SearchField from '../core/SearchField'
import { useNav } from '../NavStack'
import { type HeaderSearch, usePageHeader } from '../PageHeader'
import PageLoading from '../PageLoading'
import Avatar, { hashString } from './Avatar'

const matchesPerson = (p: PersonJson, query: string) =>
    [p.name, p.bio, p.twitter_handle].some((text) => text != null && matchesSearch(text, query))

export default function PeopleList() {
    const store = useStore()
    const { screenKey, getScreenState, setScreenState } = useNav()
    const saved = screenKey ? getScreenState(screenKey) : undefined
    // a fresh order each visit, kept while you come back to the same list
    const [seed] = useState(() => saved?.peopleSeed ?? Math.floor(Math.random() * 2 ** 31))
    useEffect(() => {
        if (screenKey) setScreenState(screenKey, { peopleSeed: seed })
    }, [screenKey, seed, setScreenState])
    const [query, setQuery] = useState(saved?.peopleSearch ?? '')
    const changeQuery = useCallback(
        (text: string) => {
            setQuery(text)
            if (screenKey) setScreenState(screenKey, { peopleSearch: text })
        },
        [screenKey, setScreenState],
    )

    const loading = isFirstLoad(store.people.state)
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

    const people = store.people.state.result ?? []
    const self = people.find((p) => p.is_self)
    const others = useMemo(
        () =>
            people
                .filter((p) => !p.is_self)
                .sort((a, b) => hashString(a.account_id + seed) - hashString(b.account_id + seed)),
        [people, seed],
    )
    const shown = others.filter((p) => matchesPerson(p, query))
    const showSelf = self != null && (!query || matchesPerson(self, query))

    if (loading) return <PageLoading />
    if (store.people.state.kind === 'error' && people.length === 0) return <PageLoading error />

    return (
        <div className='page narrow people-page'>
            <div ref={searchRef} className={classNames('page-search', inTopBar && 'away')}>
                <SearchField search={search} hidden={inTopBar} />
            </div>

            {self && showSelf && <PersonCard person={self} />}

            {shown.map((person) => (
                <PersonCard key={person.account_id} person={person} />
            ))}

            {query && !showSelf && shown.length === 0 && (
                <p className='empty-state'>{t('eventEditor.locationNoMatches')}</p>
            )}
        </div>
    )
}

type CardPerson = Pick<
    PersonJson,
    'account_id' | 'name' | 'bio' | 'photo_image_id' | 'highlighted_achievement_id'
> & { is_self?: boolean }

export function PersonCard({ person, href }: { person: CardPerson; href?: string }) {
    const ref = useRef<HTMLAnchorElement>(null)
    const target = href ?? personPath(person.account_id)
    usePrefetchWhenVisible(ref, target)
    return (
        <Link
            ref={ref}
            className={classNames('person-card', person.is_self && 'self')}
            href={target}
        >
            <Avatar
                name={person.name}
                accountId={person.account_id}
                highlightedAchievementId={person.highlighted_achievement_id}
                photoImageId={person.photo_image_id}
            />
            <span className='person-text'>
                <span className='person-name'>{person.name}</span>
                {person.bio && <span className='person-bio'>{person.bio.split('\n')[0]}</span>}
            </span>
        </Link>
    )
}
