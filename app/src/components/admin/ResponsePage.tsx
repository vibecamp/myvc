'use client'

import { useRef, useState } from 'react'
import type { ApplicationResponse } from '@/contract/route-types'
import { t } from '@/copy/t'
import { useApplicationAdmin, useResponses } from '@/hooks/useAdminData'
import { useStore } from '@/hooks/useStore'
import { vibefetch } from '@/lib/fetch'
import { adminResponsePath } from '@/lib/routes'
import { DEFAULT_FORM_ERROR, fillNodes } from '@/lib/ui'
import Answers from '../applications/Answers'
import Button from '../core/Button'
import Icon from '../core/Icon'
import Modal from '../core/Modal'
import { useNav } from '../NavStack'
import { usePageHeader } from '../PageHeader'
import PageLoading from '../PageLoading'
import { TwitterLink } from '../people/PersonPage'
import { useToast } from '../Toast'

const DECISIONS = {
    approved: { label: 'admin.approve', confirm: 'admin.approveConfirm' },
    declined: { label: 'admin.decline', confirm: 'admin.declineConfirm' },
} as const

type Props = { applicationId: string; accountId: string }

export default function ResponsePage({ applicationId, accountId }: Props) {
    const source = useResponses(applicationId)
    const result = source.state.result
    const response = result?.responses.find((r) => r.account_id === accountId)

    if (!result || !response) return <PageLoading error={source.state.kind !== 'loading'} />
    return (
        <Review
            key={accountId}
            applicationId={applicationId}
            questions={result.questions}
            response={response}
            // the arrows stay within one status, so going through what's pending ends with the last one
            queue={result.responses.filter((r) => r.status === response.status)}
            source={source}
        />
    )
}

function Review(props: {
    applicationId: string
    questions: readonly string[]
    response: ApplicationResponse
    queue: readonly ApplicationResponse[]
    source: ReturnType<typeof useResponses>
}) {
    const { applicationId, questions, response, queue, source } = props
    const { jwt } = useStore()
    const nav = useNav()
    const toast = useToast()
    const overview = useApplicationAdmin()
    const [asking, setAsking] = useState<keyof typeof DECISIONS | null>(null)
    const [deciding, setDeciding] = useState(false)
    const locked = useRef(false)

    const index = queue.indexOf(response)
    const previous = queue[index - 1]
    const next = queue[index + 1]
    const open = (r: ApplicationResponse) => {
        if (!locked.current) nav.replace(adminResponsePath(applicationId, r.account_id))
    }
    usePageHeader({ title: response.name })

    async function decide(status: keyof typeof DECISIONS) {
        if (locked.current) return
        locked.current = true
        setDeciding(true)
        const body = { application_id: applicationId, account_id: response.account_id, status }
        const done = await vibefetch(jwt, '/admin/applications/decide', 'post', body).then(
            (res) => res.status === 200,
            () => false,
        )
        if (!done || response.status !== 'pending') {
            if (!done) toast(DEFAULT_FORM_ERROR)
            await Promise.all([source.load(), overview.load()])
            locked.current = false
            setDeciding(false)
            setAsking(null)
            return
        }
        await Promise.allSettled([source.preload(), overview.preload()])
        setAsking(null)
        toast(t(`admin.${status}`))
        const following = next ?? queue.find((r) => r !== response)
        if (following) nav.replace(adminResponsePath(applicationId, following.account_id))
        else nav.back()
    }

    const cancel = () => {
        if (!locked.current) setAsking(null)
    }

    const decision = (status: keyof typeof DECISIONS) =>
        response.status !== status && (
            <Button isInline isPrimary={status === 'approved'} onClick={() => setAsking(status)}>
                {t(DECISIONS[status].label)}
            </Button>
        )

    return (
        <div className='page narrow admin-page response-page'>
            <header className='person-heading'>
                <h1>{response.name || '—'}</h1>
                {response.twitter_handle && <TwitterLink handle={response.twitter_handle} />}
            </header>

            <Answers questions={questions} answers={response.answers} />

            <div className='bottom-bar review-bar'>
                <div className='pager'>
                    <button
                        type='button'
                        className='icon-button'
                        aria-label={t('admin.previous')}
                        disabled={!previous}
                        onClick={() => previous && open(previous)}
                    >
                        <Icon name='chevron_right' style={{ transform: 'scaleX(-1)' }} />
                    </button>
                    <button
                        type='button'
                        className='icon-button'
                        aria-label={t('admin.next')}
                        disabled={!next}
                        onClick={() => next && open(next)}
                    >
                        <Icon name='chevron_right' />
                    </button>
                </div>
                {response.status !== 'pending' && (
                    <span className='decision'>
                        {response.reviewer_name
                            ? fillNodes(t(`admin.${response.status}By`), {
                                  name: <strong>{response.reviewer_name}</strong>,
                              })
                            : t(`admin.${response.status}`)}
                    </span>
                )}
                {decision('declined')}
                {decision('approved')}
            </div>

            <Modal isOpen={asking != null} onClose={cancel} title={response.name}>
                {() =>
                    asking && (
                        <div className='stack'>
                            <p className='sheet-prompt'>{t(DECISIONS[asking].confirm)}</p>
                            <Button
                                isPrimary
                                isLoading={deciding}
                                onClick={() => void decide(asking)}
                            >
                                {t(DECISIONS[asking].label)}
                            </Button>
                            <Button onClick={cancel} disabled={deciding}>
                                {t('common.cancel')}
                            </Button>
                        </div>
                    )
                }
            </Modal>
        </div>
    )
}
