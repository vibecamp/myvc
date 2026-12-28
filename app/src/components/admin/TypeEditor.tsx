'use client'

import type { ReactNode } from 'react'
import type { AdminTicketType, TicketAdminData } from '@/contract/route-types'
import { t } from '@/copy/t'
import type { useTicketAdmin } from '@/hooks/useAdminData'
import { useStore } from '@/hooks/useStore'
import { vibefetch } from '@/lib/fetch'
import { adminTicketPath } from '@/lib/routes'
import { productOf, saleNoteOf } from '@/lib/ticketAdmin'
import Button from '../core/Button'
import { useNav } from '../NavStack'
import EditorPage from './EditorPage'
import type { Editor } from './useEditor'

export type TypeEditorProps = {
    data: TicketAdminData
    type: AdminTicketType
    source: ReturnType<typeof useTicketAdmin>
}

export default function TypeEditor<D extends object>(
    props: TypeEditorProps & {
        editor: Editor<D>
        send: (() => Promise<string | null>) | null
        children: ReactNode
    },
) {
    const { data, type, source, editor, send, children } = props
    const { jwt } = useStore()
    const nav = useNav()
    const product = productOf(type, data.types)

    async function publish(purchase_type_id: string, published: boolean) {
        const body = { purchase_type_id, published }
        return (await vibefetch(jwt, '/admin/tickets/published', 'post', body)).status === 200
    }

    async function remove() {
        const body = { purchase_type_ids: product.map((x) => x.purchase_type_id) }
        return (await vibefetch(jwt, '/admin/tickets/remove', 'post', body)).status === 200
    }

    async function duplicate() {
        const res = await vibefetch(jwt, '/admin/tickets/duplicate', 'post', {
            purchase_type_id: type.purchase_type_id,
            suffix: t('admin.copy'),
        })
        if (res.status !== 200 || !res.body) return false
        await source.preload()
        nav.push(adminTicketPath(res.body.purchase_type_id))
        return 'leaving'
    }

    return (
        <EditorPage
            editor={editor}
            name={type.description}
            id={type.purchase_type_id}
            pathOf={adminTicketPath}
            source={source}
            send={send}
            publishing={{
                published: type.published,
                note: saleNoteOf(type, data.types),
                set: publish,
            }}
            remove={product.every((x) => x.removable) ? remove : null}
            removeConfirm={t(
                type.is_attendance_ticket
                    ? 'admin.removeTicketConfirm'
                    : 'admin.removeAddonConfirm',
            )}
            actions={
                <Button
                    isLoading={editor.running === 'duplicate'}
                    disabledReason={editor.dirty && t('admin.duplicateBlocked')}
                    onClick={() => void editor.run('duplicate', duplicate)}
                >
                    {t('admin.duplicate')}
                </Button>
            }
        >
            {children}
        </EditorPage>
    )
}
