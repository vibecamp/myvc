'use client'

import Link from 'next/link'
import { useRef, useState } from 'react'
import { t } from '@/copy/t'
import { useStore } from '@/hooks/useStore'
import { vibefetch } from '@/lib/fetch'
import { adminTicketPath } from '@/lib/routes'
import type { SaleNote } from '@/lib/ticketAdmin'
import { DEFAULT_FORM_ERROR } from '@/lib/ui'
import SortableList from '../core/SortableList'
import { useToast } from '../Toast'
import NoteChip from './NoteChip'

export type TypeRow = {
    id: string
    name: string
    price: string
    published: boolean
    note: SaleNote | null
}

// grouped by state, so it's said once per group rather than on every row
export default function TypeList(props: {
    rows: TypeRow[]
    emptyText: string
    onReordered: () => Promise<unknown>
}) {
    const { rows, emptyText, onReordered } = props
    const store = useStore()
    const toast = useToast()
    const [order, setOrder] = useState<string[] | null>(null)
    const latest = useRef<string[] | null>(null)
    const queue = useRef(Promise.resolve())
    const shown = order ? order.flatMap((id) => rows.filter((r) => r.id === id)) : rows
    const groups = [
        { label: t('admin.published'), members: shown.filter((row) => row.published) },
        { label: t('admin.draft'), members: shown.filter((row) => !row.published) },
    ].filter((group) => group.members.length > 0)

    function save(ids: string[]) {
        setOrder(ids)
        latest.current = ids
        // one at a time and only the newest, so quick moves can't land out of order
        queue.current = queue.current.then(async () => {
            if (latest.current !== ids) return
            const saved = await vibefetch(store.jwt, '/admin/tickets/reorder', 'post', {
                ids,
            }).then(
                (res) => res.status === 200,
                () => false,
            )
            if (!saved) toast(DEFAULT_FORM_ERROR)
            await onReordered()
            if (latest.current === ids) setOrder(null)
        })
    }

    // the group's rows trade places among themselves, leaving other groups where they were
    function move(members: readonly TypeRow[], from: number, to: number) {
        const moved = members.map((row) => row.id)
        moved.splice(to, 0, ...moved.splice(from, 1))
        const inGroup = new Set(moved)
        save(shown.map((row) => (inGroup.has(row.id) ? (moved.shift() ?? row.id) : row.id)))
    }

    if (rows.length === 0) return <p className='empty-state'>{emptyText}</p>
    return (
        <div className='status-groups'>
            {groups.map(({ label, members }) => (
                <section key={label}>
                    <h2>{label}</h2>
                    <SortableList
                        items={members}
                        keyOf={(row) => row.id}
                        nameOf={(row) => row.name}
                        onMove={(from, to) => move(members, from, to)}
                        className='list'
                        rowClassName='list-row type-row'
                    >
                        {(row) => (
                            <>
                                <Link className='row-link' href={adminTicketPath(row.id)}>
                                    {row.name}
                                </Link>
                                {row.note ? (
                                    <NoteChip note={row.note} />
                                ) : (
                                    <span className='row-price'>{row.price}</span>
                                )}
                            </>
                        )}
                    </SortableList>
                </section>
            ))}
        </div>
    )
}
