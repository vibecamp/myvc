'use client'

import Link from 'next/link'
import type { AdminTicketType, TicketAdminData } from '@/contract/route-types'
import { t } from '@/copy/t'
import { useTicketAdmin } from '@/hooks/useAdminData'
import { useStore } from '@/hooks/useStore'
import { parseDollars } from '@/lib/cart'
import { vibefetch } from '@/lib/fetch'
import { MAX_NAME } from '@/lib/limits'
import { adminTicketPath } from '@/lib/routes'
import { addonProducts, productOf } from '@/lib/ticketAdmin'
import Icon from '../core/Icon'
import Input from '../core/Input'
import MoneyInput from '../core/MoneyInput'
import { usePageHeader } from '../PageHeader'
import PageLoading from '../PageLoading'
import { AdminCard, Section, type Validation } from './form'
import {
    type RestrictionDraft,
    RestrictionsSection,
    restrictionDraft,
    restrictionKey,
    restrictionsOf,
} from './Restrictions'
import TypeEditor, { type TypeEditorProps } from './TypeEditor'
import { useEditor } from './useEditor'

const dollars = (cents: number) => (cents / 100).toFixed(2)

const badPrice = (text: string) => text.trim() !== '' && parseDollars(text) == null

export default function TicketTypePage({ purchaseTypeId }: { purchaseTypeId: string }) {
    const source = useTicketAdmin()
    const data = source.state.result
    const type = data?.types.find((x) => x.purchase_type_id === purchaseTypeId)
    usePageHeader({ title: type?.description ?? '' })

    if (!data || !type) return <PageLoading error={source.state.kind !== 'loading'} />
    return type.is_attendance_ticket ? (
        <TicketEditor data={data} type={type} source={source} />
    ) : (
        <AddonEditor data={data} type={type} source={source} />
    )
}

const draftKey = <D extends { restrictions: RestrictionDraft }>(draft: D) =>
    JSON.stringify({ ...draft, restrictions: restrictionKey(draft.restrictions) })

// a whole row opens its ticket or add-on, while its price field stays editable on top
function PriceRows(props: {
    rows: readonly { id: string; name: string; href: string }[]
    values: Record<string, string>
    onChange: (id: string, value: string) => void
    v: Validation
}) {
    const { rows, values, onChange, v } = props
    return (
        <div className='list'>
            {rows.map((row) => {
                const text = values[row.id] ?? ''
                return (
                    <div key={row.id} className='list-row price-row'>
                        <Link id={`price-${row.id}`} className='row-link' href={row.href}>
                            {row.name}
                        </Link>
                        <MoneyInput
                            labelledBy={`price-${row.id}`}
                            value={text}
                            onChange={(value) => onChange(row.id, value)}
                            onBlur={v.blur(`price:${row.id}`)}
                            emptyText={t('admin.notOffered')}
                            error={v.error(`price:${row.id}`, badPrice(text))}
                        />
                        <Icon name='chevron_right' />
                    </div>
                )
            })}
        </div>
    )
}

function BasicsCard(props: {
    description: string
    price?: string
    details: string
    additionalInfo: string
    onChange: (patch: {
        description?: string
        price?: string
        details?: string
        additional_info?: string
    }) => void
    v: Validation
}) {
    const { onChange, v } = props
    return (
        <AdminCard>
            <Input
                label={t('profile.nameLabel')}
                value={props.description}
                onChange={(description) => onChange({ description })}
                onBlur={v.blur('name')}
                maxLength={MAX_NAME}
                error={v.error('name', !props.description.trim())}
            />
            {props.price != null && (
                <MoneyInput
                    label={t('admin.price')}
                    value={props.price}
                    onChange={(price) => onChange({ price })}
                    onBlur={v.blur('price')}
                    error={v.error('price', parseDollars(props.price) == null)}
                />
            )}
            <Input
                label={t('admin.description')}
                value={props.details}
                onChange={(details) => onChange({ details })}
                multiline
            />
            <Input
                label={t('admin.moreInfo')}
                value={props.additionalInfo}
                onChange={(additional_info) => onChange({ additional_info })}
                multiline
            />
        </AdminCard>
    )
}

type TicketDraft = {
    description: string
    price: string
    details: string
    additional_info: string
    restrictions: RestrictionDraft
    // this ticket's price for each add-on, by the add-on's first row; blank isn't offered
    addonPrices: Record<string, string>
}

function ticketDraft(data: TicketAdminData, type: AdminTicketType): TicketDraft {
    const festivalTypes = data.types.filter((x) => x.festival_id === type.festival_id)
    const addonPrices: Record<string, string> = {}
    for (const product of addonProducts(festivalTypes)) {
        const variant = product.find((v) =>
            data.links.some(
                (l) =>
                    l.ticket_type_id === type.purchase_type_id &&
                    l.addon_type_id === v.purchase_type_id,
            ),
        )
        const head = product[0] as AdminTicketType
        addonPrices[head.purchase_type_id] = variant ? dollars(variant.price_in_cents) : ''
    }
    return {
        description: type.description,
        price: dollars(type.price_in_cents),
        details: type.details ?? '',
        additional_info: type.additional_info ?? '',
        restrictions: restrictionDraft(type, data),
        addonPrices,
    }
}

function TicketEditor({ data, type, source }: TypeEditorProps) {
    const { jwt } = useStore()
    const festivalTypes = data.types.filter((x) => x.festival_id === type.festival_id)
    const saved = ticketDraft(data, type)
    const editor = useEditor(type.purchase_type_id, saved, draftKey)
    const { draft, set, v } = editor

    const products = addonProducts(festivalTypes)
    const price = parseDollars(draft.price)
    const restrictions = restrictionsOf(draft.restrictions)
    const addonChanges = products.flatMap((product) => {
        const id = (product[0] as AdminTicketType).purchase_type_id
        const text = draft.addonPrices[id] ?? ''
        if (text === saved.addonPrices[id]) return []
        return [{ addon_id: id, text, price_in_cents: text.trim() ? parseDollars(text) : null }]
    })
    const changes =
        price != null &&
        restrictions &&
        addonChanges.every((c) => !badPrice(c.text)) &&
        draft.description.trim()
            ? {
                  purchase_type_id: type.purchase_type_id,
                  description: draft.description.trim(),
                  price_in_cents: price,
                  details: draft.details,
                  additional_info: draft.additional_info,
                  restrictions,
                  addon_prices: addonChanges.map(({ addon_id, price_in_cents }) => ({
                      addon_id,
                      price_in_cents,
                  })),
              }
            : null

    return (
        <TypeEditor
            data={data}
            type={type}
            source={source}
            editor={editor}
            send={
                changes &&
                (async () => {
                    const res = await vibefetch(jwt, '/admin/tickets/ticket', 'post', changes)
                    return res.status === 200 ? type.purchase_type_id : null
                })
            }
        >
            <BasicsCard
                description={draft.description}
                price={draft.price}
                details={draft.details}
                additionalInfo={draft.additional_info}
                onChange={(patch) => set(patch)}
                v={v}
            />
            <RestrictionsSection
                value={draft.restrictions}
                onChange={(value) => set({ restrictions: value })}
                type={type}
                data={data}
                sold={type.sold}
                v={v}
            />
            {products.length > 0 && (
                <Section title={t('admin.addons')}>
                    <PriceRows
                        rows={products.map((product) => {
                            const head = product[0] as AdminTicketType
                            return {
                                id: head.purchase_type_id,
                                name: head.description,
                                href: adminTicketPath(head.purchase_type_id),
                            }
                        })}
                        values={draft.addonPrices}
                        onChange={(id, value) =>
                            set({ addonPrices: { ...draft.addonPrices, [id]: value } })
                        }
                        v={v}
                    />
                </Section>
            )}
        </TypeEditor>
    )
}

type AddonDraft = {
    description: string
    details: string
    additional_info: string
    restrictions: RestrictionDraft
    prices: Record<string, string>
}

function addonDraft(data: TicketAdminData, product: readonly AdminTicketType[]): AddonDraft {
    const first = product[0] as AdminTicketType
    const ids = product.map((v) => v.purchase_type_id)
    const festivalTypes = data.types.filter((x) => x.festival_id === first.festival_id)
    const prices: Record<string, string> = {}
    for (const ticket of festivalTypes.filter((x) => x.is_attendance_ticket)) {
        const link = data.links.find(
            (l) => l.ticket_type_id === ticket.purchase_type_id && ids.includes(l.addon_type_id),
        )
        const variant = product.find((v) => v.purchase_type_id === link?.addon_type_id)
        prices[ticket.purchase_type_id] = variant ? dollars(variant.price_in_cents) : ''
    }
    return {
        description: first.description,
        details: first.details ?? '',
        additional_info: first.additional_info ?? '',
        restrictions: restrictionDraft(first, data),
        prices,
    }
}

function AddonEditor({ data, type, source }: TypeEditorProps) {
    const { jwt } = useStore()
    const festivalTypes = data.types.filter((x) => x.festival_id === type.festival_id)
    const product = productOf(type, data.types)
    const editor = useEditor(type.purchase_type_id, addonDraft(data, product), draftKey)
    const { draft, set, v } = editor

    const tickets = festivalTypes.filter((x) => x.is_attendance_ticket)

    const restrictions = restrictionsOf(draft.restrictions)
    const priced = tickets.flatMap((ticket) => {
        const text = draft.prices[ticket.purchase_type_id] ?? ''
        return text.trim()
            ? [{ ticket_type_id: ticket.purchase_type_id, price_in_cents: parseDollars(text) }]
            : []
    })
    const changes =
        restrictions && priced.every((p) => p.price_in_cents != null) && draft.description.trim()
            ? {
                  purchase_type_ids: product.map((x) => x.purchase_type_id),
                  description: draft.description.trim(),
                  details: draft.details,
                  additional_info: draft.additional_info,
                  restrictions,
                  prices: priced.map((p) => ({
                      ticket_type_id: p.ticket_type_id,
                      price_in_cents: p.price_in_cents ?? 0,
                  })),
                  excludes: draft.restrictions.excludes.on ? draft.restrictions.excludes.ids : [],
              }
            : null
    const sold = product.reduce((sum, x) => sum + x.sold, 0)

    return (
        <TypeEditor
            data={data}
            type={type}
            source={source}
            editor={editor}
            send={
                changes &&
                (async () => {
                    const res = await vibefetch(jwt, '/admin/tickets/addon', 'post', changes)
                    if (res.status === 409) await source.load()
                    if (res.status !== 200 || !res.body) return null
                    const ids = res.body.purchase_type_ids
                    return ids.includes(type.purchase_type_id)
                        ? type.purchase_type_id
                        : (ids[0] ?? null)
                })
            }
        >
            <BasicsCard
                description={draft.description}
                details={draft.details}
                additionalInfo={draft.additional_info}
                onChange={(patch) => set(patch)}
                v={v}
            />

            <RestrictionsSection
                value={draft.restrictions}
                onChange={(value) => set({ restrictions: value })}
                type={type}
                data={data}
                sold={sold}
                v={v}
            />

            <Section title={t('admin.tickets')}>
                <PriceRows
                    rows={tickets.map((ticket) => ({
                        id: ticket.purchase_type_id,
                        name: ticket.description,
                        href: adminTicketPath(ticket.purchase_type_id),
                    }))}
                    values={draft.prices}
                    onChange={(id, value) => set({ prices: { ...draft.prices, [id]: value } })}
                    v={v}
                />
            </Section>
        </TypeEditor>
    )
}
