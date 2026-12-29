'use client'

import {
    type ChangeEvent,
    type HTMLInputTypeAttribute,
    type InputHTMLAttributes,
    useCallback,
    useId,
    useState,
} from 'react'
import { classNames } from '@/lib/ui'
import type { CommonFieldProps } from './_common'
import ErrorMessage from './ErrorMessage'

type Props = Omit<CommonFieldProps<string>, 'value'> & {
    labelledBy?: string
    prefix?: string
    onFocus?: () => void
    placeholder?: string
    type?: HTMLInputTypeAttribute
    multiline?: boolean
    readOnly?: boolean
    maxLength?: number
    autoComplete?: InputHTMLAttributes<HTMLInputElement>['autoComplete']
    inputMode?: InputHTMLAttributes<HTMLInputElement>['inputMode']
    value: string | null
}

export default function Input({
    label,
    labelledBy,
    prefix,
    value,
    onChange,
    onFocus,
    onBlur,
    disabled,
    placeholder,
    error,
    multiline,
    readOnly,
    type,
    autoComplete,
    maxLength,
    inputMode,
}: Props) {
    const id = useId()
    const handleChange = useCallback(
        (e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
            onChange(e.target.value)
        },
        [onChange],
    )

    const [isFocused, setIsFocused] = useState(false)
    const handleFocus = useCallback(() => {
        setIsFocused(true)
        onFocus?.()
    }, [onFocus])
    const handleBlur = useCallback(() => {
        setIsFocused(false)
        onBlur?.()
    }, [onBlur])

    const showPlaceholder = placeholder && !isFocused && !value

    const sharedProps = {
        id,
        'aria-labelledby': labelledBy,
        value: value ?? '',
        onChange: handleChange,
        onFocus: handleFocus,
        onBlur: handleBlur,
        disabled,
        readOnly,
        maxLength,
        'aria-invalid': !!error,
    }

    return (
        <label
            htmlFor={id}
            className={classNames(
                'input',
                disabled && 'disabled',
                multiline && 'multiline',
                prefix && 'has-prefix',
                !!error && 'hasError',
            )}
        >
            {label && (
                <div id={`${id}-label`} className='label'>
                    {label}
                </div>
            )}

            <div className='input-wrapper' data-value={multiline ? value : undefined}>
                {prefix && (
                    <span className='prefix' aria-hidden>
                        {prefix}
                    </span>
                )}
                {showPlaceholder && <span className='placeholder'>{placeholder}</span>}

                {multiline ? (
                    <textarea {...sharedProps} />
                ) : (
                    <input
                        {...sharedProps}
                        type={type}
                        autoComplete={autoComplete}
                        inputMode={inputMode}
                    />
                )}
            </div>

            <div id={`${id}-error`}>
                <ErrorMessage error={error} />
            </div>
        </label>
    )
}
