'use client'

import Link from 'next/link'
import { useRef, useState } from 'react'
import { t } from '@/copy/t'
import usePrefetchWhenVisible from '@/hooks/usePrefetchWhenVisible'
import { usePromise } from '@/hooks/usePromise'
import { type DayjsEvent, useStore } from '@/hooks/useStore'
import { vibefetch } from '@/lib/fetch'
import { isMapped } from '@/lib/locations'
import { eventPath, locationPath, personPath } from '@/lib/routes'
import { classNames } from '@/lib/ui'
import Icon from '../core/Icon'
import { useMembersOnly } from '../LoginPrompt'
import MapInset from '../map/MapInset'
import { useNav } from '../NavStack'
import { useToast } from '../Toast'
import EventDescription from './EventDescription'
import { formatEventTime } from './format'

// team events are credited to Vibecamp rather than to whoever entered them
export const isTeamEvent = (event: Pick<DayjsEvent, 'event_type'>) =>
    event.event_type === 'TEAM_OFFICIAL'

export const eventCardClassName = (event: DayjsEvent, extra?: string | false) =>
    classNames('event-card', isTeamEvent(event) && 'TEAM_OFFICIAL', extra)

export default function EventCard({ event }: { event: DayjsEvent }) {
    const nav = useNav()
    const ref = useRef<HTMLDivElement>(null)
    usePrefetchWhenVisible(ref, eventPath(event.event_id))
    return (
        // biome-ignore lint/a11y/useKeyWithClickEvents: the card is a pointer shortcut; the actions inside are real buttons
        // biome-ignore lint/a11y/noStaticElementInteractions: same
        <div
            ref={ref}
            className={eventCardClassName(event)}
            onClick={() => nav.push(eventPath(event.event_id))}
        >
            <EventInfo event={event} />
        </div>
    )
}

export function EventInfo({
    event,
    alreadyViewing,
}: {
    event: DayjsEvent
    alreadyViewing?: boolean
}) {
    const store = useStore()
    const toast = useToast()
    const membersOnly = useMembersOnly()

    // the count is fixed at click time because the bookmark and event reloads land separately
    const [optimistic, setOptimistic] = useState<{ bookmarked: boolean; count: number } | null>(
        null,
    )
    const toggles = useRef(0)
    const savedBookmark = store.bookmarks.state.result?.event_ids.includes(event.event_id) ?? false
    const bookmarked = optimistic?.bookmarked ?? savedBookmark
    const bookmarkCount = optimistic?.count ?? event.bookmarks

    const unbookmarkEvent = usePromise(
        async () => {
            await vibefetch(store.jwt, '/event/unbookmark', 'post', { event_id: event.event_id })
            await Promise.all([store.bookmarks.load(), store.allEvents.load()])
        },
        [event.event_id, store.allEvents, store.bookmarks, store.jwt],
        { lazy: true },
    )

    const bookmarkEvent = usePromise(
        async () => {
            await vibefetch(store.jwt, '/event/bookmark', 'post', { event_id: event.event_id })
            await Promise.all([store.bookmarks.load(), store.allEvents.load()])
        },
        [event.event_id, store.allEvents, store.bookmarks, store.jwt],
        { lazy: true },
    )

    async function toggleBookmark() {
        const toggle = ++toggles.current
        setOptimistic({ bookmarked: !bookmarked, count: bookmarkCount + (bookmarked ? -1 : 1) })
        try {
            await (bookmarked ? unbookmarkEvent : bookmarkEvent).load()
        } finally {
            if (toggles.current === toggle) setOptimistic(null)
        }
    }

    async function share() {
        const url = `${window.location.origin}${eventPath(event.event_id)}`
        try {
            await navigator.clipboard.writeText(url)
            toast(t('events.linkCopied'))
        } catch (err) {
            console.error(err)
        }
    }

    const eventCreatorLabel = isTeamEvent(event) ? t('events.vibecampTeam') : event.creator_name
    const hostProfile =
        alreadyViewing &&
        !isTeamEvent(event) &&
        store.people.state.result?.some((p) => p.account_id === event.created_by_account_id)

    const location = store.locationsById.get(event.location_id)
    const place = alreadyViewing ? location : undefined

    return (
        <div className='event-info'>
            <div className='event-name'>
                {alreadyViewing ? (
                    <h2 className='name-text'>{event.name}</h2>
                ) : (
                    <span className='name-text'>{event.name}</span>
                )}
            </div>

            <div className='event-meta'>
                {eventCreatorLabel && (
                    <div className='info host'>
                        <Icon name='person' />
                        {hostProfile ? (
                            <Link
                                className='event-creator'
                                href={personPath(event.created_by_account_id)}
                            >
                                {eventCreatorLabel}
                            </Link>
                        ) : (
                            <span className='event-creator'>{eventCreatorLabel}</span>
                        )}
                    </div>
                )}

                <div className='info'>
                    <Icon name='schedule' />
                    <span>{formatEventTime(event)}</span>
                </div>

                <div className='info'>
                    <Icon name='location_on' />
                    {alreadyViewing && location && isMapped(location) ? (
                        <Link href={locationPath(event.location_id)} prefetch>
                            {event.location_name}
                        </Link>
                    ) : (
                        <span>{event.location_name}</span>
                    )}
                </div>
            </div>

            {place && <MapInset location={place} href={locationPath(place.location_id)} />}

            <EventDescription description={event.description} />

            <div className='event-actions'>
                <button
                    type='button'
                    className={classNames('event-action', bookmarked && 'active')}
                    onClick={(e) => {
                        e.stopPropagation()
                        if (membersOnly()) return
                        void toggleBookmark()
                    }}
                >
                    <span className='action-icon'>
                        <Icon name='bookmark' fill={bookmarked ? 1 : 0} />
                    </span>
                    {bookmarkCount > 0 && <span className='count'>{bookmarkCount}</span>}
                </button>
                <button
                    type='button'
                    className='event-action'
                    onClick={(e) => {
                        e.stopPropagation()
                        void share()
                    }}
                >
                    <span className='action-icon'>
                        <Icon name='ios_share' />
                    </span>
                </button>
            </div>
        </div>
    )
}
