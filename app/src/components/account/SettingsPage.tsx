'use client'

import { useSearchParams } from 'next/navigation'
import { useEffect, useId, useRef, useState } from 'react'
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
            <div className='list'>
                <div className='list-row'>
                    <span className='row-text'>
                        <span className='title'>{t('common.emailAddressLabel')}</span>
                        <span className='muted'>{accountInfo.email_address}</span>
                    </span>
                    <Button
                        isCompact
                        label={t('account.changeEmail')}
                        onClick={() => setEditing('email')}
                    >
                        {t('common.change')}
                    </Button>
                </div>
                <div className='list-row'>
                    <span className='row-text'>
                        <span className='title'>{t('common.passwordLabel')}</span>
                    </span>
                    <Button
                        isCompact
                        label={t('account.changePassword')}
                        onClick={() => setEditing('password')}
                    >
                        {t('common.change')}
                    </Button>
                </div>
                <AddressRow saved={accountInfo.address ?? ''} />
            </div>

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

function AddressRow({ saved }: { saved: string }) {
    const store = useStore()
    const toast = useToast()
    const [address, setAddress] = useState(saved)
    const id = useId()

    // the loaded account lags behind a save, so it can't tell whether there's something new to send
    const sent = useRef(saved)

    const save = async () => {
        const next = address.trim()
        const previous = sent.current
        if (next === previous) return
        sent.current = next
        const res = await vibefetch(store.jwt, '/account/update-address', 'put', {
            address: next,
        }).catch(() => null)
        if (res?.status !== 200) {
            sent.current = previous
            toast(DEFAULT_FORM_ERROR)
            return
        }
        await store.accountInfo.load()
    }

    return (
        <form
            className='list-row address-row'
            onSubmit={(e) => {
                e.preventDefault()
                void save()
            }}
        >
            <span className='row-text'>
                <span id={id} className='title'>
                    {t('account.addressLabel')}
                </span>
                <span className='muted'>{t('account.addressPrompt')}</span>
            </span>
            <Input
                labelledBy={id}
                autoComplete='street-address'
                maxLength={MAX_ADDRESS}
                value={address}
                onChange={setAddress}
                onBlur={save}
            />
        </form>
    )
}

// only the server knows the password, so one it turned down stays wrong until it's changed
function useCurrentPassword() {
    const [rejected, setRejected] = useState<string>()
    return {
        reject: setRejected,
        validate: (password: string) => {
            if (password === '') return t('validation.passwordRequired')
            if (password === rejected) return t('validation.passwordIncorrect')
        },
    }
}

function EmailAddressEditor({ stopEditing }: { stopEditing: () => void }) {
    const store = useStore()
    const toast = useToast()
    const current = useCurrentPassword()
    const currentEmail = store.accountInfo.state.result?.email_address

    const form = useForm({
        initial: {
            emailAddress: currentEmail ?? '',
            currentPassword: '',
        },
        validators: {
            emailAddress: getEmailValidationError,
            currentPassword: current.validate,
        },
        submit: async ({ emailAddress, currentPassword }): Promise<undefined> => {
            const { status } = await vibefetch(store.jwt, '/account/update-email', 'put', {
                current_password: currentPassword,
                email_address: emailAddress,
            })

            if (status === 403) {
                current.reject(currentPassword)
                return
            }
            if (status !== 200) {
                toast(DEFAULT_FORM_ERROR)
                return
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

            <Input
                label={t('account.currentPasswordLabel')}
                type='password'
                autoComplete='current-password'
                {...fieldToProps(form.fields.currentPassword)}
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
    const toast = useToast()
    const current = useCurrentPassword()

    const form = useForm({
        initial: {
            currentPassword: '',
            password: '',
            passwordConfirmation: '',
        },
        validators: {
            currentPassword: current.validate,
            password: getPasswordValidationError,
            passwordConfirmation: (passwordConfirmation, { password }) => {
                if (password !== passwordConfirmation) {
                    return t('validation.passwordsDontMatch')
                }
            },
        },
        submit: async ({ currentPassword, password }): Promise<undefined> => {
            const { status } = await vibefetch(store.jwt, '/account/update-password', 'put', {
                current_password: currentPassword,
                password,
            })

            if (status === 403) {
                current.reject(currentPassword)
                return
            }
            if (status !== 200) {
                toast(DEFAULT_FORM_ERROR)
                return
            }

            toast(t('common.saved'))
            stopEditing()
        },
    })

    return (
        <form onSubmit={form.handleSubmit} noValidate className='stack'>
            <Input
                label={t('account.currentPasswordLabel')}
                type='password'
                autoComplete='current-password'
                {...fieldToProps(form.fields.currentPassword)}
            />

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
