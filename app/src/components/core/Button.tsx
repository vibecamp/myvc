'use client'

import type { CSSProperties, MouseEvent, ReactNode } from 'react'
import useDelayed from '@/hooks/useDelayed'
import { classNames } from '@/lib/ui'
import type { CommonFieldProps } from './_common'
import LoadingDots from './LoadingDots'
import { useTooltip } from './Tooltip'

export type ButtonStyleProps = {
    isPrimary?: boolean
    isDanger?: boolean
    isCompact?: boolean
    isBorderless?: boolean
    isInline?: boolean
    isBlock?: boolean
    className?: string
    style?: CSSProperties
    children: ReactNode
}

export function buttonClassName({
    isPrimary,
    isDanger,
    isCompact,
    isBorderless,
    isInline,
    isBlock,
    className,
}: ButtonStyleProps) {
    return classNames(
        'button',
        isPrimary && 'primary',
        isDanger && 'danger',
        isCompact && 'compact',
        isBorderless && 'borderless',
        isInline && 'inline',
        isBlock && 'block',
        className,
    )
}

type Props = ButtonStyleProps &
    Pick<CommonFieldProps<never>, 'disabled'> & {
        // for when the text alone doesn't say what the button acts on
        label?: string
        onClick?: () => void
        isSubmit?: boolean
        isLoading?: boolean
        // turns the button off but leaves it focusable, so anyone can find out why
        disabledReason?: string | false
    }

export default function Button(props: Props) {
    const { style, isSubmit, disabled, isLoading, onClick, isPrimary, isDanger, children } = props
    const tooltip = useTooltip()
    // most requests finish sooner than this, and swapping the label for a moment reads as a flash
    const showDots = useDelayed(!!isLoading, 300)
    const reason = !disabled && !isLoading && props.disabledReason

    const button = (
        <button
            className={classNames(buttonClassName(props), showDots && 'loading')}
            style={style}
            aria-label={props.label}
            type={isSubmit && !reason ? 'submit' : 'button'}
            // a disabled button drops focus, so a loading one stays enabled and ignores presses
            disabled={disabled && !isLoading}
            aria-busy={isLoading || undefined}
            {...(reason
                ? {
                      'aria-disabled': true,
                      'aria-description': reason,
                      ...tooltip.props(reason),
                  }
                : { onClick: isLoading ? (e: MouseEvent) => e.preventDefault() : onClick })}
        >
            {children}
            {showDots && (
                <span className='button-dots'>
                    <LoadingDots
                        size={18}
                        color={
                            isPrimary
                                ? 'var(--color-on-accent)'
                                : isDanger
                                  ? 'var(--color-danger)'
                                  : 'var(--color-primary)'
                        }
                    />
                </span>
            )}
        </button>
    )
    return (
        <>
            {button}
            {reason && tooltip.element}
        </>
    )
}
