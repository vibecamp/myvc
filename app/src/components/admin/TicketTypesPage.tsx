'use client'

import Link from 'next/link'
import { useState } from 'react'
import type { AdminTicketType, TicketAdminData } from '@/contract/route-types'
import { t } from '@/copy/t'
import { useTicketAdmin } from '@/hooks/useAdminData'
import { money } from '@/lib/cart'
import { adminSupplyPath, adminTicketPath } from '@/lib/routes'
import { addonProducts, saleNoteOf, supplyCaps } from '@/lib/ticketAdmin'
import Button from '../core/Button'
import Icon from '../core/Icon'
import SegmentedControl from '../core/SegmentedControl'
import { useNav } from '../NavStack'
import PageLoading from '../PageLoading'
import CreateTypeModal from './CreateTypeModal'
import FestivalPicker from './FestivalPicker'
import { soldText } from './form'
import NewCapModal from './NewCapModal'
import TypeList, { type TypeRow } from './TypeList'
import { useFestival } from './useFestival'
import { useTab } from './useTab'

const wholeDollars = (cents: number) => money(cents).replace(/\.00$/, '')

// prices left over from earlier setups that no ticket offers any more don't count
function priceRange(data: TicketAdminData, product: readonly AdminTicketType[]) {
    const offered = product.filter((v) =>
        data.links.some((l) => l.addon_type_id === v.purchase_type_id),
    )
    const prices = (offered.length > 0 ? offered : product).map((v) => v.price_in_cents)
    const low = Math.min(...prices)
    const high = Math.max(...prices)
    return low === high ? wholeDollars(low) : `${wholeDollars(low)}–${wholeDollars(high)}`
}

type Tab = 'tickets' | 'addons' | 'caps'

const TABS: readonly Tab[] = ['tickets', 'addons', 'caps']

const tabLabel = (tab: Tab) =>
    tab === 'tickets'
        ? t('admin.tickets')
        : tab === 'addons'
          ? t('admin.addons')
          : t('admin.supplyCaps')

export default function TicketTypesPage() {
    const nav = useNav()
    const loaded = useTicketAdmin()
    const [festival, pickFestival] = useFestival(loaded.state.result?.festivals)
    const [tab, setTab] = useTab(TABS, 'tickets')
    const [creating, setCreating] = useState<'ticket' | 'addon' | null>(null)
    const [creatingSupply, setCreatingSupply] = useState(false)

    const data = loaded.state.result
    if (!data) return <PageLoading error={loaded.state.kind !== 'loading'} />
    if (!festival) return <PageLoading error />

    const types = data.types.filter((type) => type.festival_id === festival.festival_id)
    const tickets: TypeRow[] = types
        .filter((type) => type.is_attendance_ticket)
        .map((type) => ({
            id: type.purchase_type_id,
            name: type.description,
            price: wholeDollars(type.price_in_cents),
            published: type.published,
            note: saleNoteOf(type, types),
        }))
    const addons: TypeRow[] = addonProducts(types).map((product) => {
        const first = product[0] as AdminTicketType
        return {
            id: first.purchase_type_id,
            name: first.description,
            price: priceRange(data, product),
            published: first.published,
            note: saleNoteOf(first, types),
        }
    })

    const caps = supplyCaps(types)
    const create = {
        tickets: { label: t('admin.newTicket'), open: () => setCreating('ticket') },
        addons: { label: t('admin.newAddon'), open: () => setCreating('addon') },
        caps: { label: t('admin.newCap'), open: () => setCreatingSupply(true) },
    }[tab]

    return (
        <div className='page narrow admin-page'>
            <div className='admin-header'>
                <FestivalPicker
                    festivals={data.festivals}
                    current={festival}
                    onPick={pickFestival}
                />
                <Button isPrimary isCompact isInline onClick={create.open}>
                    <Icon name='add' />
                    {create.label}
                </Button>
            </div>
            <SegmentedControl
                options={TABS.map((id) => ({ id, title: tabLabel(id) }))}
                value={tab}
                onChange={setTab}
            />
            <div role='tabpanel'>
                {tab === 'tickets' && (
                    <TypeList
                        key={`tickets-${festival.festival_id}`}
                        rows={tickets}
                        emptyText={t('admin.noTickets')}
                        onReordered={() => loaded.load()}
                    />
                )}
                {tab === 'addons' && (
                    <TypeList
                        key={`addons-${festival.festival_id}`}
                        rows={addons}
                        emptyText={t('admin.noAddons')}
                        onReordered={() => loaded.load()}
                    />
                )}
                {tab === 'caps' && caps.length === 0 && (
                    <p className='empty-state'>{t('admin.noCaps')}</p>
                )}
                {tab === 'caps' && caps.length > 0 && (
                    <div className='list'>
                        {caps.map((cap) => (
                            <Link
                                key={cap.name}
                                className='list-row'
                                href={adminSupplyPath(festival.festival_id, cap.name)}
                            >
                                <span className='row-text'>
                                    <span className='title'>{cap.name}</span>
                                </span>
                                <span className='row-note'>{soldText(cap.sold, cap.max)}</span>
                            </Link>
                        ))}
                    </div>
                )}
            </div>
            <NewCapModal
                isOpen={creatingSupply}
                festivalId={festival.festival_id}
                tickets={types.filter((type) => type.is_attendance_ticket)}
                onClose={() => setCreatingSupply(false)}
                onCreated={async (name) => {
                    await loaded.preload()
                    setCreatingSupply(false)
                    nav.push(adminSupplyPath(festival.festival_id, name))
                }}
            />
            <CreateTypeModal
                kind={creating}
                festivalId={festival.festival_id}
                onClose={() => setCreating(null)}
                onCreated={async (id) => {
                    await loaded.preload()
                    setCreating(null)
                    nav.push(adminTicketPath(id))
                }}
            />
        </div>
    )
}
