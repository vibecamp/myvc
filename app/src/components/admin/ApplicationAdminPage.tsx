'use client'

import { useId, useRef } from 'react'
import type { AdminApplication } from '@/contract/route-types'
import { t } from '@/copy/t'
import { useApplicationAdmin } from '@/hooks/useAdminData'
import { useStore } from '@/hooks/useStore'
import type { Dayjs } from '@/lib/dayjs'
import { vibefetch } from '@/lib/fetch'
import { MAX_NAME } from '@/lib/limits'
import { fromPicker, toPicker } from '@/lib/pickerTime'
import { adminApplicationPath } from '@/lib/routes'
import Button from '../core/Button'
import DateTimeField from '../core/DateTimeField'
import Icon from '../core/Icon'
import Input from '../core/Input'
import SegmentedControl from '../core/SegmentedControl'
import SortableList from '../core/SortableList'
import { usePageHeader } from '../PageHeader'
import PageLoading from '../PageLoading'
import { applicationNote } from './ApplicationsAdminPage'
import EditorPage from './EditorPage'
import { AdminCard, Section, type Validation } from './form'
import Responses from './Responses'
import { useEditor } from './useEditor'
import { useTab } from './useTab'

type Draft = {
    title: string
    description: string
    opens_at: Dayjs | null
    closes_at: Dayjs | null
    questions: string[]
}

const draftOf = (a: AdminApplication): Draft => ({
    title: a.title,
    description: a.description ?? '',
    opens_at: toPicker(a.opens_at),
    closes_at: toPicker(a.closes_at),
    questions: a.questions.length > 0 ? a.questions : [''],
})

const questionBad = (question: string, index: number, all: readonly string[]) => {
    const text = question.trim()
    return !text || all.findIndex((q) => q.trim() === text) < index
}

type Source = ReturnType<typeof useApplicationAdmin>

export default function ApplicationAdminPage({ applicationId }: { applicationId: string }) {
    const source = useApplicationAdmin()
    const application = source.state.result?.applications.find(
        (a) => a.application_id === applicationId,
    )
    usePageHeader({ title: application?.title ?? '' })

    if (!application) return <PageLoading error={source.state.kind !== 'loading'} />
    return <Editor application={application} source={source} />
}

const TABS = ['responses', 'form'] as const

function Editor({ application, source }: { application: AdminApplication; source: Source }) {
    const { application_id } = application
    const { jwt } = useStore()
    const [tab, setTab] = useTab(TABS, application.answered ? 'responses' : 'form')
    // someone can respond while these are being edited, which drops the edits
    const questionsIn = (d: Draft) => (application.answered ? application.questions : d.questions)
    const editor = useEditor(`application:${application_id}`, draftOf(application), (d) =>
        JSON.stringify({ ...d, questions: questionsIn(d) }),
    )
    const { draft, set, v } = editor

    const opens = fromPicker(draft.opens_at)
    const closes = fromPicker(draft.closes_at)
    const datesBad = !!opens && !!closes && opens >= closes
    const questions = questionsIn(draft)
    const valid = !!draft.title.trim() && !datesBad && !questions.some(questionBad)

    async function send() {
        const res = await vibefetch(jwt, '/admin/applications/save', 'post', {
            application_id,
            title: draft.title.trim(),
            description: draft.description,
            opens_at: opens,
            closes_at: closes,
            questions: questions.map((q) => q.trim()),
        })
        if (res.status === 409) await source.load()
        return res.status === 200 ? application_id : null
    }

    async function publish(_: string, published: boolean) {
        const body = { application_id, published }
        return (await vibefetch(jwt, '/admin/applications/published', 'post', body)).status === 200
    }

    async function remove() {
        const body = { application_id }
        return (await vibefetch(jwt, '/admin/applications/remove', 'post', body)).status === 200
    }

    return (
        <EditorPage
            editor={editor}
            name={application.title}
            id={application_id}
            pathOf={adminApplicationPath}
            source={source}
            send={valid ? send : null}
            onInvalid={() => setTab('form')}
            publishing={{
                published: application.published,
                note: applicationNote(application),
                set: publish,
            }}
            remove={tab === 'form' && application.removable ? remove : null}
            removeLabel={t('admin.delete')}
            removeConfirm={t('admin.deleteApplicationConfirm')}
        >
            <SegmentedControl
                options={TABS.map((id) => ({ id, title: t(`admin.${id}`) }))}
                value={tab}
                onChange={setTab}
            />
            <div role='tabpanel' className='admin-panel'>
                {tab === 'responses' ? (
                    <Responses applicationId={application_id} />
                ) : (
                    <>
                        <AdminCard>
                            <Input
                                label={t('admin.title')}
                                value={draft.title}
                                onChange={(title) => set({ title })}
                                onBlur={v.blur('title')}
                                maxLength={MAX_NAME}
                                error={v.error('title', !draft.title.trim())}
                            />
                            <Input
                                label={t('admin.description')}
                                value={draft.description}
                                onChange={(description) => set({ description })}
                                multiline
                            />
                            <div className='window-fields'>
                                <DateTimeField
                                    label={t('admin.opens')}
                                    value={draft.opens_at}
                                    onChange={(opens_at) => set({ opens_at })}
                                    placeholder={t('admin.optional')}
                                />
                                <DateTimeField
                                    label={t('admin.closes')}
                                    value={draft.closes_at}
                                    min={draft.opens_at}
                                    onChange={(closes_at) => set({ closes_at })}
                                    onBlur={v.blur('dates')}
                                    placeholder={t('admin.optional')}
                                    error={v.error('dates', datesBad)}
                                />
                            </div>
                        </AdminCard>
                        <Section title={t('admin.questions')}>
                            <AdminCard>
                                {application.answered ? (
                                    <ol className='question-list'>
                                        {questions.map((q, index) => (
                                            <li key={q} className='question-row'>
                                                <span className='number'>{index + 1}</span>
                                                <p className='preserve-lines'>{q}</p>
                                            </li>
                                        ))}
                                    </ol>
                                ) : (
                                    <Questions
                                        value={questions}
                                        onChange={(questions) => set({ questions })}
                                        v={v}
                                    />
                                )}
                            </AdminCard>
                        </Section>
                    </>
                )}
            </div>
        </EditorPage>
    )
}

function Questions(props: { value: string[]; onChange: (value: string[]) => void; v: Validation }) {
    const { value, onChange, v } = props
    const id = useId()
    const root = useRef<HTMLDivElement>(null)
    const nameOf = (index: number) => `${t('admin.question')} ${index + 1}`

    return (
        <div ref={root} className='stack'>
            <SortableList
                items={value}
                // the text changes as it's typed, so it can't be the key
                keyOf={(_, index) => index}
                nameOf={(_, index) => nameOf(index)}
                onMove={(from, to) => {
                    const moved = [...value]
                    moved.splice(to, 0, ...moved.splice(from, 1))
                    onChange(moved)
                }}
                className='question-list'
                rowClassName='question-row'
            >
                {(question, index) => (
                    <>
                        <span
                            id={`${id}-${index}`}
                            className='number'
                            role='img'
                            aria-label={nameOf(index)}
                        >
                            {index + 1}
                        </span>
                        <Input
                            labelledBy={`${id}-${index}`}
                            value={question}
                            onChange={(text) => onChange(value.with(index, text))}
                            multiline
                            onBlur={v.blur(`question:${index}`)}
                            error={v.error(
                                `question:${index}`,
                                questionBad(question, index, value),
                            )}
                        />
                        {value.length > 1 && (
                            <button
                                type='button'
                                className='icon-button'
                                aria-label={`${t('admin.remove')} ${nameOf(index)}`}
                                onClick={() => onChange(value.toSpliced(index, 1))}
                            >
                                <Icon name='close' />
                            </button>
                        )}
                    </>
                )}
            </SortableList>
            <div>
                <Button
                    isInline
                    isCompact
                    onClick={() => {
                        onChange([...value, ''])
                        requestAnimationFrame(() =>
                            [...(root.current?.querySelectorAll('textarea') ?? [])].at(-1)?.focus(),
                        )
                    }}
                >
                    <Icon name='add' />
                    {t('admin.addQuestion')}
                </Button>
            </div>
        </div>
    )
}
