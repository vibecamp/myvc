'use client'

import { useState } from 'react'
import type { PersonJson } from '@/contract/route-types'
import { fill } from '@/copy/fill'
import { t } from '@/copy/t'
import { useStore } from '@/hooks/useStore'
import { vibefetch } from '@/lib/fetch'
import { matchesSearch } from '@/lib/search'
import { DEFAULT_FORM_ERROR } from '@/lib/ui'
import type { OwnedTicket } from '@/server/tickets'
import Button from '../core/Button'
import ErrorMessage from '../core/ErrorMessage'
import Icon from '../core/Icon'
import Modal from '../core/Modal'
import SearchField from '../core/SearchField'
import { useToast } from '../Toast'
import Avatar from './Avatar'

export const giftableTickets = (owned: readonly OwnedTicket[] | undefined) =>
    (owned ?? []).filter((p) => p.is_attendance_ticket && p.parent_purchase_id == null)

type Props = {
    isOpen: boolean
    onClose: () => void
    onGifted: () => void
    ticket?: OwnedTicket
    recipient?: PersonJson
}

export default function GiftFlow({ isOpen, onClose, onGifted, ticket, recipient }: Props) {
    const store = useStore()
    const toast = useToast()
    const tickets = giftableTickets(store.accountInfo.state.result?.owned_tickets)
    const [chosenTicket, setChosenTicket] = useState<OwnedTicket | undefined>(
        ticket ?? (tickets.length === 1 ? tickets[0] : undefined),
    )
    const [chosenPerson, setChosenPerson] = useState<PersonJson | undefined>(recipient)
    const [query, setQuery] = useState('')
    const [busy, setBusy] = useState(false)
    const [error, setError] = useState<string>()

    const people = (store.people.state.result ?? []).filter(
        (p) =>
            !p.is_self &&
            [p.name, p.bio, p.twitter_handle].some((text) => text && matchesSearch(text, query)),
    )

    async function confirm() {
        if (!chosenTicket || !chosenPerson) return
        setBusy(true)
        const { status } = await vibefetch(store.jwt, '/ticket/gift', 'post', {
            purchase_id: chosenTicket.purchase_id,
            recipient_account_id: chosenPerson.account_id,
        })
        if (status !== 200) {
            setBusy(false)
            setError(DEFAULT_FORM_ERROR)
            return
        }
        await Promise.all([store.accountInfo.load(), store.people.load()])
        toast(t('gift.done'))
        onGifted()
    }

    const title = !chosenTicket
        ? t('gift.chooseTicket')
        : !chosenPerson
          ? t('gift.choosePerson')
          : fill(t('gift.confirmQuestion'), { ticket: chosenTicket.name, name: chosenPerson.name })

    return (
        <Modal isOpen={isOpen} onClose={onClose} title={title}>
            {() =>
                !chosenTicket ? (
                    <div className='list'>
                        {tickets.map((option) => (
                            <button
                                type='button'
                                key={option.purchase_id}
                                className='list-row'
                                onClick={() => setChosenTicket(option)}
                            >
                                <Icon name='confirmation_number' />
                                <span className='row-text'>
                                    <span className='title'>{option.name}</span>
                                    <span className='muted'>{option.festival_name}</span>
                                </span>
                                <Icon name='chevron_right' />
                            </button>
                        ))}
                    </div>
                ) : !chosenPerson ? (
                    <div className='stack'>
                        <SearchField
                            search={{
                                value: query,
                                onChange: setQuery,
                                placeholder: t('events.searchPlaceholder'),
                                inTopBar: false,
                            }}
                        />
                        <div className='list gift-people'>
                            {people.map((person) => (
                                <button
                                    type='button'
                                    key={person.account_id}
                                    className='list-row'
                                    onClick={() => setChosenPerson(person)}
                                >
                                    <Avatar
                                        name={person.name}
                                        accountId={person.account_id}
                                        photoImageId={person.photo_image_id}
                                    />
                                    <span className='row-text'>
                                        <span className='title'>{person.name}</span>
                                    </span>
                                    <Icon name='chevron_right' />
                                </button>
                            ))}
                        </div>
                    </div>
                ) : (
                    <div className='gift-confirm'>
                        <div className='gift-summary'>
                            <Avatar
                                name={chosenPerson.name}
                                accountId={chosenPerson.account_id}
                                photoImageId={chosenPerson.photo_image_id}
                            />
                            <span className='title'>{chosenPerson.name}</span>
                        </div>
                        <p className='gift-warning'>{t('gift.irreversible')}</p>
                        <div className='stack tight sheet-actions'>
                            <ErrorMessage error={error} />
                            <Button isPrimary isLoading={busy} onClick={confirm}>
                                <Icon name='gift' />
                                {t('gift.confirm')}
                            </Button>
                            <Button isBorderless onClick={onClose} disabled={busy}>
                                {t('common.cancel')}
                            </Button>
                        </div>
                    </div>
                )
            }
        </Modal>
    )
}
