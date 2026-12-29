'use client'

import { Fragment, type ReactNode, useRef, useState } from 'react'
import { fill } from '@/copy/fill'
import { t } from '@/copy/t'
import type { Tables } from '@/db/types'
import useBooleanState from '@/hooks/useBooleanState'
import useForm, { fieldToProps } from '@/hooks/useForm'
import { type DayjsEvent, useStore } from '@/hooks/useStore'
import dayjs, { type Dayjs } from '@/lib/dayjs'
import { vibefetch } from '@/lib/fetch'
import {
    checkInProgressEventOverlap,
    currentFestival,
    festivalOf,
    upcomingFestival,
} from '@/lib/rules'
import { fromWallClock, toWallClock } from '@/lib/timeZones'
import { DEFAULT_FORM_ERROR } from '@/lib/ui'
import Button from '../core/Button'
import Checkbox from '../core/Checkbox'
import DateTimeRange from '../core/DateTimeRange'
import ErrorMessage from '../core/ErrorMessage'
import InfoBlurb from '../core/InfoBlurb'
import InfoButton from '../core/InfoButton'
import Input from '../core/Input'
import RadioGroup from '../core/RadioGroup'
import LocationFacts from '../locations/LocationFacts'
import LocationPicker from '../locations/LocationPicker'
import MapInset from '../map/MapInset'
import { useToast } from '../Toast'
import EventDeletionModal from './EventDeletionModal'
import EventOverlapModal from './EventOverlapModal'
import TimeZoneButton from './TimeZoneButton'

type InProgressEvent = {
    event_id: Tables['event']['event_id'] | undefined
    name: string
    description: string
    // wall clocks, so a time stays as typed when its zone changes
    start_datetime: Dayjs | null
    end_datetime: Dayjs | null
    // null follows the festival
    time_zone: string | null
    location_id: Tables['location']['location_id'] | null
    tags: Tables['event']['tags']
    av_needs: string | null
    public: boolean
}

type Props = {
    eventBeingEdited: DayjsEvent | 'new'
    onDone: () => void
    onDeleted: () => void
}

const withInfo = (label: string, info: string) => (
    <span>
        {label} <InfoButton name={label} info={info} />
    </span>
)

const emphasizeDeadline = (paragraph: string): ReactNode => {
    const deadline = t('eventEditor.avAgreementDeadline')
    const [before, after] = paragraph.split(deadline)
    if (after == null) {
        return paragraph
    }
    return (
        <>
            {before}
            <b>{deadline}</b>
            {after}
        </>
    )
}

function paragraphs(
    text: string,
    decorate: (paragraph: string) => ReactNode = (p) => p,
): ReactNode[] {
    let offset = 0
    return text.split('\n\n').map((paragraph) => {
        const key = offset
        offset += paragraph.length + 2
        return (
            <Fragment key={key}>
                {key > 0 && (
                    <>
                        <br />
                        <br />
                    </>
                )}
                {decorate(paragraph)}
            </Fragment>
        )
    })
}

export default function EventEditor({ eventBeingEdited, onDone, onDeleted }: Props) {
    const store = useStore()
    const toast = useToast()
    const { locationsById } = store
    const festivals = store.festivals
    const allEvents = store.allEvents.state.result

    const event_id = typeof eventBeingEdited === 'object' ? eventBeingEdited.event_id : undefined

    const [avChecked, setAvChecked] = useState<boolean>(
        eventBeingEdited !== 'new' && eventBeingEdited.av_needs != null,
    )

    const initial: InProgressEvent =
        eventBeingEdited === 'new'
            ? {
                  event_id: undefined,
                  name: '',
                  description: '',
                  start_datetime: null,
                  end_datetime: null,
                  time_zone: null,
                  location_id: null,
                  tags: [],
                  av_needs: null,
                  public: true,
              }
            : {
                  event_id: eventBeingEdited.event_id,
                  name: eventBeingEdited.name,
                  description: eventBeingEdited.description,
                  start_datetime: toWallClock(
                      eventBeingEdited.start_datetime,
                      eventBeingEdited.time_zone,
                  ),
                  end_datetime:
                      eventBeingEdited.end_datetime &&
                      toWallClock(eventBeingEdited.end_datetime, eventBeingEdited.time_zone),
                  time_zone: eventBeingEdited.time_zone,
                  location_id: eventBeingEdited.location_id,
                  tags: eventBeingEdited.tags,
                  av_needs: eventBeingEdited.av_needs,
                  public: eventBeingEdited.public,
              }

    const festivalAt = (start: Dayjs | null) =>
        start != null
            ? festivals?.find((f) => festivalOf(fromWallClock(start, f.time_zone), [f]))
            : undefined
    const zoneOf = (event: Pick<InProgressEvent, 'time_zone' | 'start_datetime'>) =>
        event.time_zone ??
        (festivalAt(event.start_datetime) ?? currentFestival(festivals))?.time_zone

    // a time left as it was keeps its exact moment, which a repeated hour wouldn't give back
    const instantOf = (
        wallClock: Dayjs | null,
        timeZone: string,
        saved: Dayjs | null | undefined,
        after?: Dayjs | null,
    ) => {
        if (!wallClock) return null
        const kept =
            eventBeingEdited !== 'new' &&
            eventBeingEdited.time_zone === timeZone &&
            saved &&
            toWallClock(saved, timeZone).isSame(wallClock)
        return kept ? saved : fromWallClock(wallClock, timeZone, after)
    }
    const timesOf = (event: InProgressEvent) => {
        const zone = zoneOf(event) ?? 'UTC'
        const saved = eventBeingEdited === 'new' ? undefined : eventBeingEdited
        const start_datetime = instantOf(event.start_datetime, zone, saved?.start_datetime)
        const end_datetime = instantOf(
            event.end_datetime,
            zone,
            saved?.end_datetime,
            start_datetime,
        )
        return { start_datetime, end_datetime }
    }

    const {
        state: confirmingOverlap,
        setTrue: openOverlapModal,
        setFalse: closeOverlapModal,
    } = useBooleanState(false)
    const overlapConfirmed = useRef(false)

    const {
        state: confirmingDeletion,
        setTrue: openDeletionModal,
        setFalse: closeDeletionModal,
    } = useBooleanState(false)

    const {
        fields,
        values: inProgressEvent,
        handleSubmit,
        submitting,
        wholeFormError,
    } = useForm<InProgressEvent>({
        initial,
        validators: {
            name: (val) => {
                if (val === '') {
                    return t('eventEditor.nameRequired')
                }
            },
            start_datetime: (val) => {
                if (val == null) {
                    return t('eventEditor.startRequired')
                }
            },
            end_datetime: (_, event) => {
                const { start_datetime, end_datetime } = timesOf(event)
                if (start_datetime && end_datetime && !start_datetime.isBefore(end_datetime)) {
                    return t('eventEditor.endBeforeStart')
                }
            },
            time_zone: (_, event) => {
                if (zoneOf(event) == null) {
                    return t('validation.required')
                }
            },
            location_id: (val) => {
                if (val == null) {
                    return t('eventEditor.locationRequired')
                }
            },
            av_needs: (val, { location_id }) => {
                const place = location_id ? locationsById.get(location_id) : undefined
                if (place?.has_av && avChecked && (val == null || val.trim() === '')) {
                    return t('eventEditor.avNeedsRequired')
                }
            },
        },
        submit: async (event) => {
            if (overlappingEvents.length > 0 && !overlapConfirmed.current) {
                openOverlapModal()
                return
            }
            overlapConfirmed.current = false

            const { location_id } = event
            if (start_datetime == null || location_id == null || timeZone == null) {
                return
            }

            const av_needs =
                locationsById.get(location_id)?.has_av && avChecked ? event.av_needs : null

            const res = await vibefetch(store.jwt, '/event/save', 'post', {
                event: {
                    ...event,
                    location_id,
                    av_needs,
                    start_datetime: start_datetime.toISOString(),
                    end_datetime: end_datetime?.toISOString() ?? null,
                    time_zone: timeZone,
                },
            })
            if (res.status === 400 && !event.public) {
                toast(t('eventEditor.ticketHoldersStartInvalid'))
                return
            }
            if (res.status !== 200) {
                return DEFAULT_FORM_ERROR
            }

            await store.allEvents.load()
            onDone()
        },
    })

    const { start_datetime, end_datetime } = timesOf(inProgressEvent)
    const festival =
        (start_datetime && festivalOf(start_datetime, festivals)) ?? upcomingFestival(festivals)
    const suggestedStart = dayjs
        .utc(festival?.start_date ?? dayjs().format('YYYY-MM-DD'))
        .add(12, 'hour')
    const timeZone = zoneOf(inProgressEvent)

    const confirmOverlap = () => {
        overlapConfirmed.current = true
        closeOverlapModal()
        handleSubmit()
    }

    // the server also lets the previous festival's ticket holders in
    const previous = festival && festivals?.[festivals.indexOf(festival) - 1]
    const visibilityOptions: readonly { value: boolean; label: ReactNode }[] = [
        {
            value: true,
            label: withInfo(
                t('eventEditor.visibilityPublic'),
                t('eventEditor.visibilityPublicInfo'),
            ),
        },
        {
            value: false,
            label:
                festival && previous
                    ? withInfo(
                          t('eventEditor.visibilityTicketHolders'),
                          fill(t('eventEditor.visibilityTicketHoldersInfo'), {
                              previousFestival: previous.festival_name,
                              festivalName: festival.festival_name,
                          }),
                      )
                    : t('eventEditor.visibilityTicketHolders'),
        },
    ]

    const selected = fields.location_id.value
        ? locationsById.get(fields.location_id.value)
        : undefined

    const overlappingEvents =
        !selected || selected.can_host_multiple_events
            ? []
            : (allEvents?.filter((e) =>
                  checkInProgressEventOverlap(
                      { ...inProgressEvent, start_datetime, end_datetime },
                      e,
                  ),
              ) ?? [])

    return (
        <form onSubmit={handleSubmit} noValidate className='stack'>
            <Input
                label={t('eventEditor.nameLabel')}
                disabled={submitting}
                {...fieldToProps(fields.name)}
            />

            <Input
                label={t('eventEditor.descriptionLabel')}
                disabled={submitting}
                multiline
                {...fieldToProps(fields.description)}
            />

            <DateTimeRange
                label={t('events.compactWhenHeading')}
                disabled={submitting}
                value={{ start: start_datetime, end: end_datetime }}
                timeZone={timeZone ?? 'UTC'}
                initial={suggestedStart}
                onChange={(range) => {
                    fields.start_datetime.set(range.start)
                    fields.end_datetime.set(range.end)
                }}
                onBlur={() => {
                    fields.start_datetime.activateValidation()
                    fields.end_datetime.activateValidation()
                }}
                error={
                    fields.start_datetime.error ??
                    fields.end_datetime.error ??
                    fields.time_zone.error
                }
            >
                <TimeZoneButton
                    value={timeZone}
                    at={inProgressEvent.start_datetime ?? suggestedStart}
                    suggested={festival ? [festival.time_zone] : []}
                    onChange={fields.time_zone.set}
                    disabled={submitting}
                />
            </DateTimeRange>

            <LocationPicker
                currentId={initial.location_id}
                disabled={submitting}
                {...fieldToProps(fields.location_id)}
            />

            {selected && <h3 className='selected-location'>{selected.name}</h3>}

            {selected && <MapInset location={selected} />}

            {selected && <LocationFacts location={selected} />}

            {selected?.has_av && (
                <>
                    <Checkbox value={avChecked} onChange={setAvChecked} disabled={submitting}>
                        {t('eventEditor.avCheckbox')}
                    </Checkbox>

                    {avChecked && (
                        <>
                            <InfoBlurb>
                                {paragraphs(t('eventEditor.avAgreement'), emphasizeDeadline)}
                            </InfoBlurb>

                            <Input
                                label={t('eventEditor.avNeedsLabel')}
                                disabled={submitting}
                                multiline
                                {...fieldToProps(fields.av_needs)}
                            />
                        </>
                    )}
                </>
            )}

            <RadioGroup
                label={t('eventEditor.visibilityLabel')}
                options={visibilityOptions}
                disabled={submitting}
                {...fieldToProps(fields.public)}
            />

            <ErrorMessage error={wholeFormError} />

            <Button isSubmit isPrimary isLoading={submitting}>
                {event_id == null ? t('events.createEvent') : t('eventEditor.saveEvent')}
            </Button>

            <EventOverlapModal
                isOpen={confirmingOverlap}
                onClose={closeOverlapModal}
                overlappingEvents={overlappingEvents}
                onConfirm={confirmOverlap}
            />

            {event_id != null && (
                <>
                    <Button isDanger onClick={openDeletionModal}>
                        {t('eventEditor.deleteEvent')}
                    </Button>

                    <EventDeletionModal
                        eventId={event_id}
                        eventName={fields.name.value}
                        isOpen={confirmingDeletion}
                        onClose={closeDeletionModal}
                        onDone={onDeleted}
                    />
                </>
            )}

            <Button onClick={onDone} disabled={submitting}>
                {t('common.cancel')}
            </Button>
        </form>
    )
}
