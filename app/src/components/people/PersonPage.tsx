'use client'

import { type CSSProperties, useEffect, useRef, useState } from 'react'
import type { PersonJson } from '@/contract/route-types'
import { t } from '@/copy/t'
import { isFirstLoad } from '@/hooks/usePromise'
import { useStore } from '@/hooks/useStore'
import dayjs from '@/lib/dayjs'
import { nameError, twitterError } from '@/lib/profile'
import { FLASH_VISIBILITY_PATH, imagePath, PEOPLE_PATH } from '@/lib/routes'
import { festivalOf } from '@/lib/rules'
import { normalizeTwitterHandle, twitterUrl } from '@/lib/twitter'
import { classNames, DEFAULT_FORM_ERROR } from '@/lib/ui'
import Button from '../core/Button'
import Icon from '../core/Icon'
import Popover from '../core/Popover'
import { useTooltip } from '../core/Tooltip'
import EventCard, { isTeamEvent } from '../events/Event'
import EventDescription from '../events/EventDescription'
import { useNav } from '../NavStack'
import { usePageHeader } from '../PageHeader'
import PageLoading from '../PageLoading'
import { useToast } from '../Toast'
import Achievements from './Achievements'
import Avatar from './Avatar'
import GiftFlow, { giftableTickets } from './GiftFlow'
import { InlineText, useProfileChoices, useProfileSave } from './InlineEdit'
import PhotoCropper, { loadPhoto, PHOTO_TYPES, type PhotoSource, removePhoto } from './PhotoCropper'

export default function PersonPage({ accountId }: { accountId: string }) {
    const store = useStore()
    const { replace } = useNav()
    const [gifting, setGifting] = useState(false)
    const person = store.people.state.result?.find((p) => p.account_id === accountId)

    usePageHeader(person ? { title: person.name } : { title: '' })

    const unknown = store.people.state.kind === 'result' && person == null
    useEffect(() => {
        if (unknown) replace(PEOPLE_PATH)
    }, [replace, unknown])

    if (person == null || isFirstLoad(store.allEvents.state)) {
        return <PageLoading error={store.people.state.kind === 'error'} />
    }

    const festivals = store.festivals
    const festival =
        festivals?.find((f) => !f.end_date.isBefore(dayjs.utc(), 'day')) ?? festivals?.at(-1)
    const now = dayjs()
    const hosting = (store.allEvents.state.result ?? []).filter(
        (e) =>
            e.created_by_account_id === accountId &&
            !isTeamEvent(e) &&
            festival != null &&
            festivalOf(e.start_datetime, [festival]) === festival &&
            !(e.end_datetime ?? e.start_datetime).isBefore(now),
    )
    const canGift =
        store.loggedIn &&
        !person.is_self &&
        giftableTickets(store.accountInfo.state.result?.owned_tickets).length > 0

    return (
        <div className='page narrow staggered person-page'>
            {person.is_self ? <OwnProfile person={person} /> : <PublicProfile person={person} />}

            {hosting.length > 0 && (
                <section className='location-events'>
                    <div className='section-heading'>
                        <h2>{t('profile.hosting')}</h2>
                    </div>
                    {hosting.map((e) => (
                        <EventCard key={e.event_id} event={e} />
                    ))}
                </section>
            )}

            {canGift && (
                <div className='list'>
                    <button type='button' className='list-row' onClick={() => setGifting(true)}>
                        <Icon name='gift' />
                        <span className='row-text'>
                            <span className='title'>{t('gift.button')}</span>
                        </span>
                        <Icon name='chevron_right' />
                    </button>
                </div>
            )}

            {gifting && (
                <GiftFlow
                    isOpen={gifting}
                    onClose={() => setGifting(false)}
                    onGifted={() => setGifting(false)}
                    recipient={person}
                />
            )}
        </div>
    )
}

export function TwitterLink({ handle }: { handle: string }) {
    return (
        <a href={twitterUrl(handle)} target='_blank' rel='noreferrer'>
            @{handle}
        </a>
    )
}

function PublicProfile({ person }: { person: PersonJson }) {
    return (
        <>
            <header className='person-header'>
                <Avatar
                    name={person.name}
                    accountId={person.account_id}
                    highlightedAchievementId={person.highlighted_achievement_id}
                    photoImageId={person.photo_image_id}
                    animated={person.photo_animated}
                    size='large'
                />
                <div className='person-heading'>
                    <h1>{person.name}</h1>
                    {person.twitter_handle && <TwitterLink handle={person.twitter_handle} />}
                </div>
            </header>

            {person.bio && <EventDescription description={person.bio} />}

            {person.achievements.length > 0 && (
                <section>
                    <div className='section-heading'>
                        <h2>{t('profile.achievements')}</h2>
                    </div>
                    <Achievements ids={person.achievements} />
                </section>
            )}
        </>
    )
}

function OwnProfile({ person }: { person: PersonJson }) {
    const save = useProfileSave()
    const tooltip = useTooltip()
    const nav = useNav()
    const store = useStore()
    const toast = useToast()
    const definitions = store.achievements ?? []
    const [menu, setMenu] = useState<'highlight' | 'photo' | null>(null)
    const [photo, setPhoto] = useState<PhotoSource | null>(null)
    const fileInput = useRef<HTMLInputElement>(null)
    const { chosen, choose } = useProfileChoices()
    const visibility = chosen.visibility ?? person.visibility ?? 'public'
    const highlight =
        chosen.highlighted_achievement_id !== undefined
            ? chosen.highlighted_achievement_id
            : person.highlighted_achievement_id

    const pick = (id: string | null) => {
        setMenu(null)
        void choose({ highlighted_achievement_id: id })
    }
    const choosePhoto = () => {
        setMenu(null)
        fileInput.current?.click()
    }
    const closeCropper = () => {
        if (photo) URL.revokeObjectURL(photo.url)
        setPhoto(null)
    }
    const deletePhoto = async () => {
        setMenu(null)
        if (await removePhoto(store.jwt)) await store.people.load()
        else toast(DEFAULT_FORM_ERROR)
    }

    const achieved = person.achievements.flatMap((id) =>
        definitions.filter((a) => a.achievement_id === id),
    )

    return (
        <>
            {visibility === 'private' && (
                <div className='private-banner' role='status'>
                    <p>{t('profile.privateBanner')}</p>
                    <div className='private-banner-actions'>
                        <Button isCompact isInline onClick={() => choose({ visibility: 'public' })}>
                            {t('profile.makePublic')}
                        </Button>
                        <Button
                            isCompact
                            isInline
                            isBorderless
                            onClick={() => nav.push(FLASH_VISIBILITY_PATH)}
                        >
                            {t('profile.settings')}
                        </Button>
                    </div>
                </div>
            )}

            <header className='person-header'>
                <Popover
                    open={menu != null}
                    onClose={() => setMenu(null)}
                    label={menu === 'photo' ? t('photo.title') : t('profile.highlightHeading')}
                    align='start'
                    trigger={
                        <Avatar
                            name={person.name}
                            accountId={person.account_id}
                            highlightedAchievementId={highlight}
                            photoImageId={person.photo_image_id}
                            animated={person.photo_animated}
                            size='large'
                            onCornerClick={
                                achieved.length > 0
                                    ? () => setMenu((m) => (m === 'highlight' ? null : 'highlight'))
                                    : undefined
                            }
                            cornerLabel={t('profile.highlightHeading')}
                            onPhotoClick={
                                person.photo_image_id
                                    ? () => setMenu((m) => (m === 'photo' ? null : 'photo'))
                                    : choosePhoto
                            }
                            photoLabel={person.photo_image_id ? t('photo.title') : t('photo.add')}
                        />
                    }
                >
                    {menu === 'photo' ? (
                        <div className='photo-menu'>
                            <button type='button' onClick={choosePhoto}>
                                {t('photo.change')}
                            </button>
                            <button type='button' onClick={() => void deletePhoto()}>
                                {t('photo.remove')}
                            </button>
                        </div>
                    ) : (
                        <>
                            <h3 className='picker-heading'>{t('profile.highlightHeading')}</h3>
                            <div
                                className='achievement-picker'
                                style={
                                    {
                                        '--columns': Math.min(achieved.length + 1, 4),
                                    } as CSSProperties
                                }
                            >
                                <button
                                    type='button'
                                    className={classNames(
                                        'achievement-choice',
                                        'none',
                                        highlight == null && 'chosen',
                                    )}
                                    aria-pressed={highlight == null}
                                    onClick={() => pick(null)}
                                >
                                    {t('profile.noHighlight')}
                                </button>
                                {achieved.map((a) => (
                                    <button
                                        key={a.achievement_id}
                                        type='button'
                                        className={classNames(
                                            'achievement-choice',
                                            a.achievement_id === highlight && 'chosen',
                                        )}
                                        aria-pressed={a.achievement_id === highlight}
                                        aria-label={a.description}
                                        {...tooltip.props(a.description, { onTap: false })}
                                        onClick={() => pick(a.achievement_id)}
                                    >
                                        {/* biome-ignore lint/performance/noImgElement: achievement artwork served from our own image route */}
                                        <img src={imagePath(a.image_id)} alt='' />
                                    </button>
                                ))}
                            </div>
                            {tooltip.element}
                        </>
                    )}
                </Popover>

                <input
                    ref={fileInput}
                    type='file'
                    accept={PHOTO_TYPES}
                    hidden
                    onChange={async (e) => {
                        const file = e.target.files?.[0]
                        e.target.value = ''
                        if (!file) return
                        const loaded = await loadPhoto(file)
                        if (typeof loaded === 'string') toast(loaded)
                        else setPhoto(loaded)
                    }}
                />
                <PhotoCropper source={photo} onClose={closeCropper} />

                <div className='person-heading'>
                    <InlineText
                        as='h1'
                        value={person.name}
                        placeholder={t('profile.nameLabel')}
                        validate={nameError}
                        onSave={(name, keepalive) => save({ name }, { keepalive })}
                    />
                    <InlineText
                        as='div'
                        className='person-twitter'
                        prefix='@'
                        value={person.twitter_handle}
                        placeholder={t('profile.twitterLabel')}
                        validate={twitterError}
                        onSave={(handle, keepalive) =>
                            save({ twitter_handle: normalizeTwitterHandle(handle) }, { keepalive })
                        }
                    />
                </div>
            </header>

            <InlineText
                as='pre'
                multiline
                value={person.bio}
                placeholder={t('profile.bioLabel')}
                onSave={(bio, keepalive) => save({ bio }, { keepalive })}
            />

            {person.achievements.length > 0 && (
                <section>
                    <div className='section-heading'>
                        <h2>{t('profile.achievements')}</h2>
                    </div>
                    <Achievements ids={person.achievements} />
                </section>
            )}
        </>
    )
}
