'use client'

import type { ReactNode } from 'react'
import type { AdminTicketType, Restrictions, TicketAdminData } from '@/contract/route-types'
import { t } from '@/copy/t'
import type { Dayjs } from '@/lib/dayjs'
import { fromPicker, toPicker } from '@/lib/pickerTime'
import { addonProducts, productOf, supplyCaps } from '@/lib/ticketAdmin'
import Checkbox from '../core/Checkbox'
import DateTimeField from '../core/DateTimeField'
import Input from '../core/Input'
import Select from '../core/Select'
import CapChoice, { type CapDraft } from './CapChoice'
import { MAX_PER_PERSON, MAX_SUPPLY, Section, type Validation, wholeNumber } from './form'

// every restriction keeps its fields while switched off, so switching it back on loses nothing
export type RestrictionDraft = {
    window: { on: boolean; from: Dayjs | null; to: Dayjs | null }
    approval: { on: boolean; id: string }
    perPerson: { on: boolean; max: string }
    cap: { on: boolean } & CapDraft
    excludes: { on: boolean; ids: string[] }
}

const sameFestival = (type: AdminTicketType, data: TicketAdminData) =>
    data.types.filter((x) => x.festival_id === type.festival_id)

// each add-on goes by its first price row
function excludedBy(type: AdminTicketType, data: TicketAdminData): string[] {
    if (type.is_attendance_ticket) return []
    const types = sameFestival(type, data)
    const own = new Set(productOf(type, types).map((x) => x.purchase_type_id))
    const others = data.exclusions.flatMap((e) =>
        own.has(e.addon_a) ? [e.addon_b] : own.has(e.addon_b) ? [e.addon_a] : [],
    )
    return addonProducts(types)
        .filter((product) => product.some((x) => others.includes(x.purchase_type_id)))
        .map((product) => product[0]?.purchase_type_id ?? '')
}

export function restrictionDraft(type: AdminTicketType, data: TicketAdminData): RestrictionDraft {
    const perPerson = type.is_attendance_ticket ? type.max_per_account : type.max_per_ticket
    // an add-on's cap group only ties its own prices together, so it isn't a shared supply
    const supply = type.is_attendance_ticket ? type.cap_group : null
    const excludes = excludedBy(type, data)
    return {
        window: {
            on: !!(type.available_from || type.available_to),
            from: toPicker(type.available_from),
            to: toPicker(type.available_to),
        },
        approval: {
            on: type.required_application_form_id != null,
            id: type.required_application_form_id ?? '',
        },
        perPerson: { on: perPerson != null, max: perPerson?.toString() ?? '' },
        cap: {
            on: supply != null || type.max_available != null,
            shared: supply != null,
            max: supply ? '' : (type.max_available?.toString() ?? ''),
            supply: supply ?? '',
        },
        excludes: { on: excludes.length > 0, ids: excludes },
    }
}

// what saving would send, so fields left behind by a switched-off restriction don't count as changes
export const restrictionKey = ({ window, approval, perPerson, cap, excludes }: RestrictionDraft) =>
    JSON.stringify([
        window.on && [window.from, window.to],
        approval.on && approval.id,
        perPerson.on && perPerson.max,
        cap.on && (cap.shared ? ['shared', cap.supply] : ['own', cap.max]),
        excludes.on && [...excludes.ids].sort(),
    ])

const windowBad = ({ from, to }: RestrictionDraft['window']) =>
    !(from || to) || (!!from && !!to && !from.isBefore(to))

// null while anything switched on is still incomplete
export function restrictionsOf(draft: RestrictionDraft): Restrictions | null {
    const { window, approval, perPerson, cap, excludes } = draft
    const perAccount = wholeNumber(perPerson.max, 1, MAX_PER_PERSON)
    const max = wholeNumber(cap.max, 0, MAX_SUPPLY)
    const incomplete =
        (window.on && windowBad(window)) ||
        (approval.on && !approval.id) ||
        (perPerson.on && perAccount == null) ||
        (cap.on && (cap.shared ? !cap.supply : max == null)) ||
        (excludes.on && excludes.ids.length === 0)
    if (incomplete) return null
    return {
        window: window.on ? { from: fromPicker(window.from), to: fromPicker(window.to) } : null,
        approval: approval.on ? { application_id: approval.id } : null,
        per_account: perPerson.on && perAccount != null ? { max: perAccount } : null,
        capped: !cap.on
            ? null
            : cap.shared
              ? { kind: 'shared', supply: cap.supply }
              : { kind: 'own', max: max ?? 0 },
    }
}

function Restriction(props: {
    name: string
    description: string
    on: boolean
    onToggle: (on: boolean) => void
    disabled?: boolean
    children: ReactNode
}) {
    const { name, description, on, onToggle, disabled, children } = props
    return (
        <div className='restriction'>
            <Checkbox value={on} onChange={onToggle} disabled={disabled}>
                <span className='restriction-text'>
                    <span className='title'>{name}</span>
                    <span className='muted'>{description}</span>
                </span>
            </Checkbox>
            {on && <div className='restriction-fields'>{children}</div>}
        </div>
    )
}

export function RestrictionsSection(props: {
    value: RestrictionDraft
    onChange: (value: RestrictionDraft) => void
    type: AdminTicketType
    data: TicketAdminData
    sold: number
    v: Validation
}) {
    const { value, onChange, type, data, sold, v } = props
    const { window, approval, perPerson, cap, excludes } = value
    const isTicket = type.is_attendance_ticket
    const types = sameFestival(type, data)
    const applications = data.applications.filter((a) => a.festival_id === type.festival_id)
    const otherAddons = isTicket
        ? []
        : addonProducts(types)
              .filter((p) => !p.some((x) => x.purchase_type_id === type.purchase_type_id))
              .map((p) => ({
                  id: p[0]?.purchase_type_id ?? '',
                  title: p[0]?.description ?? '',
              }))
    const set = (patch: Partial<RestrictionDraft>) => onChange({ ...value, ...patch })

    return (
        <Section title={t('admin.restrictions')}>
            <div className='list'>
                <Restriction
                    name={t('restriction.window')}
                    description={t('restriction.window.description')}
                    on={window.on}
                    onToggle={(on) => set({ window: { ...window, on } })}
                >
                    <div className='window-fields'>
                        <DateTimeField
                            label={t('admin.opens')}
                            value={window.from}
                            onChange={(from) => set({ window: { ...window, from } })}
                            onBlur={v.blur('window')}
                        />
                        <DateTimeField
                            label={t('admin.closes')}
                            value={window.to}
                            min={window.from}
                            onChange={(to) => set({ window: { ...window, to } })}
                            onBlur={v.blur('window')}
                            error={v.error('window', windowBad(window))}
                        />
                    </div>
                </Restriction>

                <Restriction
                    name={t('restriction.approval')}
                    description={t('restriction.approval.description')}
                    on={approval.on}
                    onToggle={(on) =>
                        set({
                            approval: {
                                on,
                                id: approval.id || (applications[0]?.application_id ?? ''),
                            },
                        })
                    }
                    // needs an application to point at, so it waits until one exists
                    disabled={applications.length === 0 && !approval.on}
                >
                    <Select
                        label={t('admin.application')}
                        value={approval.id}
                        options={applications.map((a) => ({
                            id: a.application_id,
                            title: a.title,
                        }))}
                        onChange={(id) => set({ approval: { on: true, id } })}
                    />
                </Restriction>

                {/* an add-on belongs to one ticket, so its limit is per ticket rather than per account */}
                <Restriction
                    name={t(isTicket ? 'restriction.perAccount' : 'restriction.perTicket')}
                    description={t(
                        isTicket
                            ? 'restriction.perAccount.description'
                            : 'restriction.perTicket.description',
                    )}
                    on={perPerson.on}
                    onToggle={(on) => set({ perPerson: { on, max: perPerson.max || '1' } })}
                >
                    <Input
                        label={t('admin.maximum')}
                        value={perPerson.max}
                        onChange={(max) => set({ perPerson: { on: true, max } })}
                        onBlur={v.blur('perPerson')}
                        inputMode='numeric'
                        placeholder={t('admin.typeNumber')}
                        error={v.error(
                            'perPerson',
                            wholeNumber(perPerson.max, 1, MAX_PER_PERSON) == null,
                        )}
                    />
                </Restriction>

                <Restriction
                    name={t('restriction.capped')}
                    description={t(
                        isTicket
                            ? 'restriction.capped.description'
                            : 'restriction.cappedAddon.description',
                    )}
                    on={cap.on}
                    onToggle={(on) => set({ cap: { ...cap, on } })}
                >
                    <CapChoice
                        value={cap}
                        onChange={(next) => set({ cap: { on: true, ...next } })}
                        supplies={isTicket ? supplyCaps(types) : []}
                        typeId={type.purchase_type_id}
                        sold={sold}
                        v={v}
                    />
                </Restriction>

                {otherAddons.length > 0 && (
                    <Restriction
                        name={t('restriction.excludes')}
                        description={t('restriction.excludes.description')}
                        on={excludes.on}
                        onToggle={(on) => set({ excludes: { ...excludes, on } })}
                    >
                        <Select
                            multiple
                            label={t('admin.addons')}
                            placeholder={t('admin.selectAddons')}
                            value={excludes.ids}
                            options={otherAddons}
                            onChange={(ids) => set({ excludes: { on: true, ids } })}
                            error={v.error('excludes', excludes.ids.length === 0)}
                        />
                    </Restriction>
                )}
            </div>
        </Section>
    )
}
