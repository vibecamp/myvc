'use client'

import { useLayoutEffect, useRef, useState } from 'react'
import type { ApplicationFormView } from '@/contract/route-types'
import { t } from '@/copy/t'
import { useDraft } from '@/hooks/useDraft'
import { isFirstLoad, usePromise } from '@/hooks/usePromise'
import { useStore } from '@/hooks/useStore'
import { vibefetch } from '@/lib/fetch'
import { MAX_ANSWER } from '@/lib/limits'
import { buyTicketsPath } from '@/lib/routes'
import { DEFAULT_FORM_ERROR } from '@/lib/ui'
import Button from '../core/Button'
import ButtonLink from '../core/ButtonLink'
import Checkbox from '../core/Checkbox'
import ErrorMessage from '../core/ErrorMessage'
import Icon from '../core/Icon'
import Input from '../core/Input'
import { usePageHeader } from '../PageHeader'
import PageLoading from '../PageLoading'
import Answers from './Answers'

export default function ApplicationPage({ applicationId }: { applicationId: string }) {
    const store = useStore()
    const loaded = usePromise(
        async () =>
            (
                await vibefetch(store.jwt, '/applications/form', 'post', {
                    application_id: applicationId,
                })
            ).body,
        [store.jwt, applicationId],
        { cacheKey: `application:${applicationId}:${store.jwt}` },
    )
    const form = loaded.state.result
    const account = store.accountInfo.state.result
    const listed = account?.applications.find((a) => a.application_id === applicationId)
    usePageHeader({ title: form?.title ?? listed?.title ?? '' })

    const heading = useRef<HTMLElement>(null)
    const submitted = useRef(false)
    const answered = !!form?.response
    useLayoutEffect(() => {
        // applying leaves the page scrolled down to where the button was, past the status
        if (answered && submitted.current) heading.current?.closest('.page-scroll')?.scrollTo(0, 0)
    }, [answered])

    if (isFirstLoad(loaded.state)) return <PageLoading />
    if (!form) return <PageLoading error />

    if (form.response) {
        const { status } = form.response
        const catalog = store.catalog.state.result
        const canBuy =
            status === 'approved' &&
            catalog?.products.some(
                (p) =>
                    p.required_application_form_id === applicationId &&
                    p.available > 0 &&
                    !account?.owned_tickets.some((o) => o.purchase_type_id === p.purchase_type_id),
            )
        return (
            <div className='page narrow response-page'>
                <header ref={heading} className='person-heading'>
                    <h1>{form.title}</h1>
                    <p className='response-status'>{t(`applications.status.${status}`)}</p>
                </header>
                {canBuy && catalog?.festival && (
                    <ButtonLink
                        isPrimary
                        className='block'
                        href={buyTicketsPath(catalog.festival.festival_id)}
                    >
                        <Icon name='add_shopping_cart' />
                        {t('tickets.buyTickets')}
                    </ButtonLink>
                )}
                <Answers questions={form.questions} answers={form.response.answers} />
            </div>
        )
    }

    if (!form.open) {
        return (
            <div className='page narrow'>
                <p className='empty-state'>{t('applications.closed')}</p>
            </div>
        )
    }

    return (
        <ApplicationForm
            form={form}
            onSubmitted={() => {
                submitted.current = true
                return loaded.load()
            }}
        />
    )
}

type Draft = { answers: Record<string, string>; emailDecision: boolean }

const EMPTY: Draft = { answers: {}, emailDecision: false }

const tooLong = (answer = '') => answer.trim().length > MAX_ANSWER

function ApplicationForm(props: {
    form: ApplicationFormView
    onSubmitted: () => Promise<unknown>
}) {
    const { form, onSubmitted } = props
    const store = useStore()
    // reviewers judge applicants by their profile, so it needs a name first
    const profileComplete = !!store.accountInfo.state.result?.primary_attendee?.name.trim()
    const [draft, setDraft] = useDraft<Draft>(`answers:${form.application_id}:${store.jwt}`)
    const { answers, emailDecision } = draft ?? EMPTY
    const set = (patch: Partial<Draft>) => setDraft((prev) => ({ ...(prev ?? EMPTY), ...patch }))
    const [busy, setBusy] = useState(false)
    const [error, setError] = useState<string>()
    const complete = form.questions.every((q) => answers[q]?.trim() && !tooLong(answers[q]))

    async function submit() {
        setBusy(true)
        setError(undefined)
        const sent = await vibefetch(store.jwt, '/applications/submit', 'post', {
            application_id: form.application_id,
            answers: form.questions.map((question) => ({
                question,
                answer: (answers[question] ?? '').trim(),
            })),
            email_decision: emailDecision,
        }).then(
            (res) => res.status === 200,
            () => false,
        )
        await Promise.all([store.accountInfo.load(), onSubmitted()])
        setBusy(false)
        if (sent) setDraft(null)
        else setError(DEFAULT_FORM_ERROR)
    }

    return (
        <form
            className='page narrow stack application-form'
            onSubmit={(e) => {
                e.preventDefault()
                void submit()
            }}
        >
            {form.description && <p className='preserve-lines'>{form.description}</p>}
            {form.questions.map((q) => (
                <Input
                    key={q}
                    label={q}
                    value={answers[q] ?? ''}
                    onChange={(value) => set({ answers: { ...answers, [q]: value } })}
                    multiline
                    error={tooLong(answers[q]) && t('applications.answerTooLong')}
                />
            ))}
            <Checkbox value={emailDecision} onChange={(on) => set({ emailDecision: on })}>
                {t('applications.emailDecision')}
            </Checkbox>
            <ErrorMessage error={error} />
            <Button
                isPrimary
                isSubmit
                isLoading={busy}
                disabledReason={!profileComplete && t('applications.profileIncomplete')}
                disabled={profileComplete && !complete}
            >
                {t('applications.apply')}
            </Button>
        </form>
    )
}
