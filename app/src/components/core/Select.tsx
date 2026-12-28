'use client'

import { type KeyboardEvent, useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { classNames } from '@/lib/ui'
import ErrorMessage from './ErrorMessage'
import Icon from './Icon'

type Option = { id: string; title: string; note?: string }

type Props = {
    label?: string
    labelledBy?: string
    placeholder?: string
    options: readonly Option[]
    error?: string | false
    disabled?: boolean
    isTitle?: boolean
} & (
    | { multiple?: false; value: string; onChange: (id: string) => void }
    | { multiple: true; value: readonly string[]; onChange: (ids: string[]) => void }
)

const GAP = 4
const EDGE = 8
// a title has no border or padding of its own, so its menu shifts to line the text up
const TITLE_INSET = 17

export default function Select(props: Props) {
    const { label, labelledBy, placeholder, options, error, disabled, isTitle } = props
    const id = useId()
    const trigger = useRef<HTMLButtonElement>(null)
    const menu = useRef<HTMLDivElement>(null)
    const typed = useRef({ text: '', at: 0 })
    const [open, setOpen] = useState(false)
    const [active, setActive] = useState(0)
    const chosen = options.filter((o) =>
        props.multiple ? props.value.includes(o.id) : o.id === props.value,
    )
    const labelId = label ? `${id}-label` : labelledBy

    const show = () => {
        // Safari doesn't focus a clicked button, and the arrow keys need focus here
        trigger.current?.focus()
        setActive(Math.max(0, chosen[0] ? options.indexOf(chosen[0]) : 0))
        setOpen(true)
    }
    const choose = (index: number) => {
        const option = options[index]
        if (!option) return
        if (props.multiple) {
            const next = new Set(props.value)
            if (!next.delete(option.id)) next.add(option.id)
            props.onChange([...next])
            return
        }
        setOpen(false)
        if (option.id !== props.value) props.onChange(option.id)
    }

    useLayoutEffect(() => {
        const el = menu.current
        const button = trigger.current
        if (!open || !el || !button) return
        // the top layer sits above every card, bar and modal, so nothing can cut the menu off
        el.showPopover()
        const place = () => {
            const anchor = button.getBoundingClientRect()
            const below = window.innerHeight - anchor.bottom - GAP - EDGE
            const above = anchor.top - GAP - EDGE
            const up = el.scrollHeight > below && above > below
            el.style.maxHeight = `${up ? above : below}px`
            if (!isTitle) el.style.width = `${anchor.width}px`
            const start = isTitle ? anchor.left - TITLE_INSET : anchor.left
            const left = Math.min(start, window.innerWidth - el.offsetWidth - EDGE)
            el.style.left = `${Math.max(EDGE, left)}px`
            el.style.top = `${up ? anchor.top - GAP - el.offsetHeight : anchor.bottom + GAP}px`
        }
        place()
        const onPress = (e: PointerEvent) => {
            const target = e.target as Node
            if (!el.contains(target) && !button.contains(target)) setOpen(false)
        }
        // picking several grows the field, which moves the menu under it
        const resized = new ResizeObserver(place)
        resized.observe(button)
        window.addEventListener('scroll', place, true)
        window.addEventListener('resize', place)
        document.addEventListener('pointerdown', onPress)
        return () => {
            resized.disconnect()
            window.removeEventListener('scroll', place, true)
            window.removeEventListener('resize', place)
            document.removeEventListener('pointerdown', onPress)
        }
    }, [open, isTitle])

    useEffect(() => {
        if (open) menu.current?.children[active]?.scrollIntoView({ block: 'nearest' })
    }, [open, active])

    const onKeyDown = (e: KeyboardEvent) => {
        const last = options.length - 1
        const moves: Record<string, number> = {
            ArrowDown: Math.min(last, active + 1),
            ArrowUp: Math.max(0, active - 1),
            Home: 0,
            End: last,
        }
        const to = moves[e.key]
        if (to != null) {
            e.preventDefault()
            if (open) setActive(to)
            else show()
        } else if (open && (e.key === 'Enter' || e.key === ' ')) {
            e.preventDefault()
            choose(active)
        } else if (open && e.key === 'Escape') {
            // keeps the same press from also closing a modal behind the menu
            e.preventDefault()
            e.stopPropagation()
            setOpen(false)
        } else if (e.key.length === 1 && e.key !== ' ' && !e.ctrlKey && !e.metaKey && !e.altKey) {
            const text = (e.timeStamp - typed.current.at < 600 ? typed.current.text : '') + e.key
            typed.current = { text, at: e.timeStamp }
            const match = options.findIndex((o) =>
                o.title.toLowerCase().startsWith(text.toLowerCase()),
            )
            if (!open) show()
            if (match >= 0) setActive(match)
        }
    }

    return (
        <div
            className={classNames('select', isTitle && 'is-title', props.multiple && 'is-multiple')}
        >
            {label && (
                <span id={labelId} className='label'>
                    {label}
                </span>
            )}
            <button
                ref={trigger}
                type='button'
                role='combobox'
                className='select-trigger'
                aria-haspopup='listbox'
                aria-expanded={open}
                aria-controls={`${id}-menu`}
                aria-activedescendant={open ? `${id}-${active}` : undefined}
                aria-labelledby={classNames(labelId, `${id}-value`)}
                aria-invalid={!!error}
                disabled={disabled}
                onClick={() => (open ? setOpen(false) : show())}
                onKeyDown={onKeyDown}
                onBlur={() => setOpen(false)}
            >
                <span id={`${id}-value`} className='value'>
                    {chosen.length === 0 && <span className='placeholder'>{placeholder}</span>}
                    {chosen.map((option) => (
                        <span key={option.id}>{option.title}</span>
                    ))}
                </span>
                <Icon name='chevron_right' />
            </button>
            <ErrorMessage error={error} />
            {open && (
                <div
                    ref={menu}
                    id={`${id}-menu`}
                    popover='manual'
                    role='listbox'
                    aria-labelledby={labelId ?? `${id}-value`}
                    aria-multiselectable={props.multiple}
                    className={classNames('select-menu', props.multiple && 'is-multiple')}
                    // focus stays on the button, so a press here doesn't blur it and close the menu first
                    onMouseDown={(e) => e.preventDefault()}
                >
                    {options.map((option, index) => (
                        <button
                            key={option.id}
                            id={`${id}-${index}`}
                            type='button'
                            role='option'
                            tabIndex={-1}
                            aria-selected={chosen.includes(option)}
                            className={classNames(index === active && 'active')}
                            onPointerMove={() => setActive(index)}
                            onClick={() => choose(index)}
                        >
                            <span className='check' />
                            <span className='title'>{option.title}</span>
                            {option.note && <span className='note'>{option.note}</span>}
                        </button>
                    ))}
                </div>
            )}
        </div>
    )
}
