'use client'

import { Fragment, type ReactNode, useRef, useState } from 'react'
import { fill } from '@/copy/fill'
import { t } from '@/copy/t'
import type { Tables } from '@/db/types'
import useBooleanState from '@/hooks/useBooleanState'
import useForm, { fieldToProps } from '@/hooks/useForm'
import { type DayjsEvent, useStore } from '@/hooks/useStore'
import dayjs from '@/lib/dayjs'
import { vibefetch } from '@/lib/fetch'
import { emptyPeriod, inOrder, inZone, type Period } from '@/lib/period'
import {
    checkInProgressEventOverlap,
    currentFestival,
    festivalOf,
    isDuring,
    upcomingFestival,
} from '@/lib/rules'
import { toWallClock } from '@/lib/timeZones'
import { DEFAULT_FORM_ERROR } from '@/lib/ui'
import Button from '../core/Button'
import Checkbox from '../core/Checkbox'
import ErrorMessage from '../core/ErrorMessage'
import InfoBlurb from '../core/InfoBlurb'
import InfoButton from '../core/InfoButton'
import Input from '../core/Input'
import PeriodField from '../core/PeriodField'
import RadioGroup from '../core/RadioGroup'
import LocationFacts from '../locations/LocationFacts'
import LocationPicker from '../locations/LocationPicker'
import MapInset from '../map/MapInset'
import { useToast } from '../Toast'
import EventDeletionModal from './EventDeletionModal'
import EventOverlapModal from './EventOverlapModal'

type InProgressEvent = {
    event_id: Tables['event']['event_id'] | undefined
    name: string
    description: string
    when: Period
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
                  when: emptyPeriod(currentFestival(festivals)?.time_zone ?? ''),
                  location_id: null,
                  tags: [],
                  av_needs: null,
                  public: true,
              }
            : {
                  event_id: eventBeingEdited.event_id,
                  name: eventBeingEdited.name,
                  description: eventBeingEdited.description,
                  when: {
                      start: eventBeingEdited.start_datetime.toISOString(),
                      end: eventBeingEdited.end_datetime?.toISOString() ?? null,
                      time_zone: eventBeingEdited.time_zone,
                  },
                  location_id: eventBeingEdited.location_id,
                  tags: eventBeingEdited.tags,
                  av_needs: eventBeingEdited.av_needs,
                  public: eventBeingEdited.public,
              }

    // until someone picks a zone, the times are written in that of the festival they land on
    const [zoneChosen, setZoneChosen] = useState(eventBeingEdited !== 'new')
    const inFestivalZone = (when: Period) => {
        const landsOn = festivals?.find((f) => {
            const { start } = inZone(when, f.time_zone)
            return start && isDuring(f, start)
        })
        const festival = landsOn ?? currentFestival(festivals)
        return festival ? inZone(when, festival.time_zone) : when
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
            when: (when) => {
                if (when.start == null) return t('eventEditor.startRequired')
                if (!inOrder(when)) return t('eventEditor.endBeforeStart')
                if (!when.time_zone) return t('validation.required')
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

            const { when, location_id, ...rest } = event
            if (when.start == null || location_id == null) {
                return
            }

            const av_needs =
                locationsById.get(location_id)?.has_av && avChecked ? event.av_needs : null

            const res = await vibefetch(store.jwt, '/event/save', 'post', {
                event: {
                    ...rest,
                    location_id,
                    av_needs,
                    start_datetime: when.start,
                    end_datetime: when.end,
                    time_zone: when.time_zone,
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

    const { when } = inProgressEvent
    const start_datetime = when.start ? dayjs(when.start) : null
    const end_datetime = when.end ? dayjs(when.end) : null
    const festival =
        (start_datetime && festivalOf(start_datetime, festivals)) ?? upcomingFestival(festivals)
    const suggestedDay = festival
        ? dayjs.utc(festival.start_date)
        : toWallClock(dayjs(), when.time_zone).startOf('day')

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

            <PeriodField
                label={t('events.compactWhenHeading')}
                disabled={submitting}
                suggested={suggestedDay.add(12, 'hour')}
                suggestedZone={festival?.time_zone}
                {...fieldToProps(fields.when)}
                onChange={(next, picked) => {
                    if (picked) setZoneChosen(true)
                    fields.when.set(picked || zoneChosen ? next : inFestivalZone(next))
                }}
            />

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
