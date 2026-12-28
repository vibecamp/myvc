'use client'

import { type ReactNode, useEffect, useState } from 'react'
import { t } from '@/copy/t'
import { DEFAULT_FORM_ERROR } from '@/lib/ui'
import Button from '../core/Button'
import Modal from '../core/Modal'
import { useToast } from '../Toast'
import type { Validation } from './form'

export default function CreateModal(props: {
    isOpen: boolean
    title: string
    valid: boolean
    v: Validation
    // empties the fields, which happens each time it opens
    reset: () => void
    // false when nothing was created
    create: () => Promise<boolean>
    onClose: () => void
    children: () => ReactNode
}) {
    const { isOpen, title, valid, v, reset, create, onClose, children } = props
    const toast = useToast()
    const [busy, setBusy] = useState(false)
    // biome-ignore lint/correctness/useExhaustiveDependencies: only opening should empty the fields, not a new callback
    useEffect(() => {
        if (!isOpen) return
        reset()
        v.reset()
    }, [isOpen])

    async function submit() {
        if (!valid) {
            v.attempt()
            return
        }
        setBusy(true)
        const created = await create().catch((error: unknown) => {
            console.error(error)
            return false
        })
        setBusy(false)
        if (!created) toast(DEFAULT_FORM_ERROR)
    }

    return (
        <Modal isOpen={isOpen} onClose={onClose} title={title}>
            {() => (
                <form
                    className='stack ticket-form'
                    noValidate
                    onSubmit={(e) => {
                        e.preventDefault()
                        void submit()
                    }}
                >
                    {children()}
                    <Button isSubmit isPrimary isLoading={busy}>
                        {t('admin.create')}
                    </Button>
                    <Button onClick={onClose} disabled={busy}>
                        {t('common.cancel')}
                    </Button>
                </form>
            )}
        </Modal>
    )
}
