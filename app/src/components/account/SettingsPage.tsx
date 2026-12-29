'use client'

import { useSearchParams } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import type { ProfileVisibility } from '@/contract/route-types'
import { t } from '@/copy/t'
import useForm, { fieldToProps } from '@/hooks/useForm'
import { isFirstLoad } from '@/hooks/usePromise'
import { useStore } from '@/hooks/useStore'
import { vibefetch } from '@/lib/fetch'
import { MAX_ADDRESS } from '@/lib/limits'
import { SETTINGS_PATH } from '@/lib/routes'
import { applyTheme, readTheme, type Theme } from '@/lib/theme'
import { classNames, DEFAULT_FORM_ERROR } from '@/lib/ui'
import { getEmailValidationError, getPasswordValidationError } from '@/lib/validation'
import Button from '../core/Button'
import InfoButton from '../core/InfoButton'
import Input from '../core/Input'
import Modal from '../core/Modal'
import RadioGroup from '../core/RadioGroup'
import { useNav } from '../NavStack'
import PageLoading from '../PageLoading'
import { useProfileChoices } from '../people/InlineEdit'
import { useToast } from '../Toast'

export default function SettingsPage() {
    const flash = useSearchParams().get('flash') === 'visibility'

    return (
        <div className='page narrow settings-page'>
            <section>
                <h2>{t('nav.account')}</h2>
                <AccountSettings />
            </section>
            <section>
                <h2>{t('settings.appearance')}</h2>
                <AppearanceSettings />
            </section>
            <section>
                <h2>{t('settings.privacy')}</h2>
                <PrivacySettings flash={flash} />
            </section>
        </div>
    )
}

type Editing = 'none' | 'email' | 'password'

function AccountSettings() {
    const store = useStore()
    const accountInfo = store.accountInfo.state.result
    const [editing, setEditing] = useState<Editing>('none')
    const stopEditing = () => setEditing('none')

    if (isFirstLoad(store.accountInfo.state)) return <PageLoading />
    if (accountInfo == null) return <PageLoading error />

    return (
        <>
            <div className='credential-row'>
                <Input
                    label={t('common.emailAddressLabel')}
                    value={accountInfo.email_address}
                    onChange={() => {}}
                    readOnly
                />
                <Button label={t('account.changeEmail')} onClick={() => setEditing('email')}>
                    {t('common.change')}
                </Button>
            </div>
            <div className='credential-row'>
                <Input
                    label={t('common.passwordLabel')}
                    value={t('account.passwordMask')}
                    onChange={() => {}}
                    readOnly
                />
                <Button label={t('account.changePassword')} onClick={() => setEditing('password')}>
                    {t('common.change')}
                </Button>
            </div>
            <AddressField saved={accountInfo.address ?? ''} />

            <Modal
                isOpen={editing === 'email'}
                onClose={stopEditing}
                title={t('account.changeEmail')}
            >
                {() => <EmailAddressEditor stopEditing={stopEditing} />}
            </Modal>

            <Modal
                isOpen={editing === 'password'}
                onClose={stopEditing}
                title={t('account.changePassword')}
            >
                {() => <PasswordEditor stopEditing={stopEditing} />}
            </Modal>
        </>
    )
}

function AddressField({ saved }: { saved: string }) {
    const store = useStore()
    const toast = useToast()
    const [address, setAddress] = useState(saved)

    const save = async () => {
        if (address.trim() === saved) return
        const { status } = await vibefetch(store.jwt, '/account/update-address', 'put', { address })
        if (status !== 200) return toast(DEFAULT_FORM_ERROR)
        await store.accountInfo.load()
    }

    return (
        <form
            onSubmit={(e) => {
                e.preventDefault()
                void save()
            }}
        >
            <Input
                label={t('account.addressLabel')}
                autoComplete='street-address'
                maxLength={MAX_ADDRESS}
                value={address}
                onChange={setAddress}
                onBlur={save}
            />
            <p className='muted small'>{t('account.addressPrompt')}</p>
        </form>
    )
}

function EmailAddressEditor({ stopEditing }: { stopEditing: () => void }) {
    const store = useStore()
    const currentEmail = store.accountInfo.state.result?.email_address

    const form = useForm({
        initial: {
            emailAddress: currentEmail ?? '',
        },
        validators: {
            emailAddress: getEmailValidationError,
        },
        submit: async ({ emailAddress }) => {
            const { status } = await vibefetch(store.jwt, '/account/update-email', 'put', {
                email_address: emailAddress,
            })

            if (status !== 200) {
                return DEFAULT_FORM_ERROR
            }

            await store.accountInfo.load()
            stopEditing()
        },
    })

    return (
        <form onSubmit={form.handleSubmit} noValidate className='stack'>
            <Input
                label={t('account.newEmailAddressLabel')}
                type='email'
                autoComplete='email'
                {...fieldToProps(form.fields.emailAddress)}
            />

            <Button
                isSubmit
                isPrimary
                isLoading={form.submitting}
                disabled={form.fields.emailAddress.value === currentEmail}
            >
                {t('common.submit')}
            </Button>
        </form>
    )
}

function PasswordEditor({ stopEditing }: { stopEditing: () => void }) {
    const store = useStore()

    const form = useForm({
        initial: {
            password: '',
            passwordConfirmation: '',
        },
        validators: {
            password: getPasswordValidationError,
            passwordConfirmation: (passwordConfirmation, { password }) => {
                if (password !== passwordConfirmation) {
                    return t('validation.passwordsDontMatch')
                }
            },
        },
        submit: async ({ password }) => {
            const { status } = await vibefetch(store.jwt, '/account/update-password', 'put', {
                password,
            })

            if (status !== 200) {
                return DEFAULT_FORM_ERROR
            }

            await store.accountInfo.load()
            stopEditing()
        },
    })

    return (
        <form onSubmit={form.handleSubmit} noValidate className='stack'>
            <Input
                label={t('common.newPasswordLabel')}
                type='password'
                autoComplete='new-password'
                {...fieldToProps(form.fields.password)}
            />

            <Input
                label={t('common.confirmPasswordLabel')}
                type='password'
                autoComplete='new-password'
                {...fieldToProps(form.fields.passwordConfirmation)}
            />

            <Button isSubmit isPrimary isLoading={form.submitting}>
                {t('common.submit')}
            </Button>
        </form>
    )
}

const THEMES: { value: Theme; label: string }[] = [
    { value: 'light', label: t('settings.themeLight') },
    { value: 'dark', label: t('settings.themeDark') },
    { value: 'system', label: t('settings.themeSystem') },
]

// kept on this device, like the device's own light or dark setting
function AppearanceSettings() {
    const [theme, setTheme] = useState(readTheme)
    return (
        <RadioGroup
            label={t('settings.theme')}
            options={THEMES}
            value={theme}
            onChange={(choice) => {
                setTheme(choice)
                applyTheme(choice)
            }}
        />
    )
}

const VISIBILITY_OPTIONS: { value: ProfileVisibility; label: string; info: string }[] = [
    { value: 'public', label: t('profile.public'), info: t('profile.publicHelp') },
    {
        value: 'ticket_holders',
        label: t('profile.ticketHolders'),
        info: t('profile.ticketHoldersHelp'),
    },
    { value: 'private', label: t('profile.private'), info: t('profile.privateHelp') },
]

function PrivacySettings({ flash }: { flash: boolean }) {
    const store = useStore()
    const { replace } = useNav()
    const { chosen, choose } = useProfileChoices()
    const [flashing, setFlashing] = useState(flash)
    const block = useRef<HTMLDivElement>(null)
    const self = store.people.state.result?.find((p) => p.is_self)
    const loaded = self != null
    useEffect(() => {
        if (flash && loaded) block.current?.scrollIntoView({ block: 'nearest' })
    }, [flash, loaded])

    if (self == null) return <PageLoading error={store.people.state.kind === 'error'} />

    return (
        <div
            ref={block}
            className={classNames('setting-block', flashing && 'flash')}
            onAnimationEnd={() => {
                setFlashing(false)
                // otherwise a reload would flash it again
                if (flash) replace(SETTINGS_PATH)
            }}
        >
            <RadioGroup
                label={t('profile.visibilityLabel')}
                options={VISIBILITY_OPTIONS.map((o) => ({
                    value: o.value,
                    label: (
                        <>
                            {o.label} <InfoButton name={o.label} info={o.info} />
                        </>
                    ),
                }))}
                value={chosen.visibility ?? self.visibility ?? 'public'}
                onChange={(choice) => choose({ visibility: choice })}
            />
        </div>
    )
}
