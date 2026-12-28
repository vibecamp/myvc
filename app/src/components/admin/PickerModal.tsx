'use client'

import { useEffect, useState } from 'react'
import { t } from '@/copy/t'
import { matchesSearch } from '@/lib/search'
import { classNames } from '@/lib/ui'
import Modal from '../core/Modal'
import SearchField from '../core/SearchField'

type PickerItem = { id: string; title: string; subtitle?: string }

export default function PickerModal(props: {
    isOpen: boolean
    title: string
    items: readonly PickerItem[]
    onClose: () => void
    onChoose: (id: string) => void
}) {
    const { isOpen, title, items, onClose, onChoose } = props
    const [query, setQuery] = useState('')
    useEffect(() => {
        if (isOpen) setQuery('')
    }, [isOpen])
    const shown = items.filter((item) =>
        [item.title, item.subtitle ?? ''].some((text) => matchesSearch(text, query)),
    )

    return (
        <Modal isOpen={isOpen} onClose={onClose} title={title}>
            {() => (
                <div className='stack'>
                    <SearchField
                        search={{
                            value: query,
                            onChange: setQuery,
                            placeholder: t('events.searchPlaceholder'),
                            inTopBar: false,
                        }}
                    />
                    <div className='picker-options'>
                        <ItemList items={items} className='sizer' />
                        {shown.length > 0 ? (
                            <ItemList items={shown} onChoose={onChoose} />
                        ) : (
                            <p className='empty-state'>{t('eventEditor.locationNoMatches')}</p>
                        )}
                    </div>
                </div>
            )}
        </Modal>
    )
}

function ItemList(props: {
    items: readonly PickerItem[]
    onChoose?: (id: string) => void
    className?: string
}) {
    const { items, onChoose, className } = props
    return (
        <div className={classNames('list', className)} inert={!onChoose} aria-hidden={!onChoose}>
            {items.map((item) => (
                <button
                    type='button'
                    key={item.id}
                    className='list-row'
                    onClick={() => onChoose?.(item.id)}
                >
                    <span className='row-text'>
                        <span className='title'>{item.title}</span>
                        {item.subtitle && <span className='muted'>{item.subtitle}</span>}
                    </span>
                </button>
            ))}
        </div>
    )
}
