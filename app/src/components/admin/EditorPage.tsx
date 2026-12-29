'use client'

import { type ReactNode, useState } from 'react'
import { t } from '@/copy/t'
import { classNames } from '@/lib/ui'
import Button from '../core/Button'
import Modal from '../core/Modal'
import { useNav } from '../NavStack'
import { useToast } from '../Toast'
import NoteChip, { type Note } from './NoteChip'
import type { Editor } from './useEditor'

export default function EditorPage<D extends object>(props: {
    editor: Editor<D>
    name: string
    id: string
    pathOf: (id: string) => string
    source: { load: () => Promise<unknown>; preload: () => Promise<void> }
    // stores the draft and gives back its id, which a save can change; null while a field is invalid
    send: (() => Promise<string | null>) | null
    onInvalid?: () => void
    publishing?: {
        published: boolean
        note: Note | null
        set: (id: string, published: boolean) => Promise<boolean>
    }
    // null when it can't be removed
    remove: (() => Promise<boolean>) | null
    removeLabel?: string
    removeConfirm: string
    actions?: ReactNode
    children: ReactNode
}) {
    const { editor, name, id, pathOf, source, send, onInvalid, publishing, remove } = props
    const { removeLabel = t('admin.remove') } = props
    const nav = useNav()
    const toast = useToast()
    const [removing, setRemoving] = useState(false)

    async function refresh(nextId: string) {
        if (nextId === id) return (await source.load()) != null
        await source.preload()
        nav.rename(pathOf(nextId))
        return 'leaving'
    }

    const reveal = () => {
        onInvalid?.()
        editor.reveal()
    }

    const save = () => {
        if (!send) {
            reveal()
            return
        }
        void editor.run('save', async () => {
            const nextId = await send()
            if (nextId == null) return false
            const outcome = await refresh(nextId)
            if (outcome === true) editor.accept()
            if (outcome) toast(t('common.saved'))
            return outcome
        })
    }

    const publish = (published: boolean) => {
        // publishing shows people what's on screen, so it takes unsaved edits along
        const saving = published && (editor.dirty || !send)
        if (saving && !send) {
            reveal()
            return
        }
        void editor.run('publish', async () => {
            const nextId = saving && send ? await send() : id
            if (nextId == null) return false
            const done = await publishing?.set(nextId, published)
            const outcome = await refresh(nextId)
            if (saving && outcome === true) editor.accept()
            return !!done && outcome
        })
    }

    return (
        <div className='page narrow admin-page'>
            {publishing && (
                <div className='admin-header'>
                    <div className='publish-status' role='status'>
                        <h2>{t(publishing.published ? 'admin.published' : 'admin.draft')}</h2>
                        {publishing.note && <NoteChip note={publishing.note} />}
                    </div>
                    <Button
                        isCompact
                        isInline
                        isPrimary={!publishing.published}
                        isLoading={editor.running === 'publish'}
                        onClick={() => publish(!publishing.published)}
                    >
                        {t(publishing.published ? 'admin.unpublish' : 'admin.publish')}
                    </Button>
                </div>
            )}

            {props.children}

            {(props.actions || remove) && (
                <div className='stack tight'>
                    {props.actions}
                    {remove && (
                        <Button isDanger onClick={() => setRemoving(true)}>
                            {removeLabel}
                        </Button>
                    )}
                </div>
            )}

            <section
                className={classNames('bottom-bar save-bar', editor.dirty && 'shown')}
                aria-label={t('common.save')}
            >
                <span>{t('admin.unsaved')}</span>
                <Button isInline isBorderless onClick={editor.discard}>
                    {t('admin.discard')}
                </Button>
                <Button isInline isPrimary isLoading={editor.running === 'save'} onClick={save}>
                    {t('common.save')}
                </Button>
            </section>

            {remove && (
                <Modal isOpen={removing} onClose={() => setRemoving(false)} title={name}>
                    {() => (
                        <div className='stack'>
                            <p className='sheet-prompt'>{props.removeConfirm}</p>
                            <Button
                                isDanger
                                isPrimary
                                isLoading={editor.running === 'remove'}
                                onClick={() =>
                                    void editor.run('remove', async () => {
                                        if (!(await remove())) return false
                                        await source.preload()
                                        setRemoving(false)
                                        nav.back()
                                        return 'leaving'
                                    })
                                }
                            >
                                {removeLabel}
                            </Button>
                            <Button onClick={() => setRemoving(false)}>{t('common.cancel')}</Button>
                        </div>
                    )}
                </Modal>
            )}
        </div>
    )
}
