'use client'

import { useState } from 'react'
import { ROLES, type Role } from '@/contract/route-types'
import { t } from '@/copy/t'
import { isFirstLoad, usePromise } from '@/hooks/usePromise'
import { useStore } from '@/hooks/useStore'
import { vibefetch } from '@/lib/fetch'
import { hasRole } from '@/lib/roles'
import { ADMIN_PATH, ADMIN_ROLES_ADD_PATH, DEFAULT_PATH } from '@/lib/routes'
import { DEFAULT_FORM_ERROR } from '@/lib/ui'
import Button from '../core/Button'
import Icon from '../core/Icon'
import PickerModal from '../core/PickerModal'
import { useNav } from '../NavStack'
import PageLoading from '../PageLoading'
import Avatar from '../people/Avatar'
import { TwitterLink } from '../people/PersonPage'
import { useToast } from '../Toast'

export default function EditRolesPage({ accountId }: { accountId: string }) {
    const store = useStore()
    const nav = useNav()
    const toast = useToast()
    const loaded = usePromise(
        async () =>
            (await vibefetch(store.jwt, '/admin/roles/account', 'post', { account_id: accountId }))
                .body,
        [store.jwt, accountId],
    )
    const data = loaded.state.result
    // changes stay here until saved, so the whole set lands together or not at all
    const [edits, setEdits] = useState<Role[] | null>(null)
    const [adding, setAdding] = useState(false)
    const [busy, setBusy] = useState(false)

    if (isFirstLoad(loaded.state)) return <PageLoading />
    if (!data) return <PageLoading error />

    const { account, last_admin } = data
    const staged = edits ?? account.roles
    const name = account.name || account.email_address
    const addable = ROLES.filter((r) => !staged.includes(r))
    const changed = ROLES.some((r) => staged.includes(r) !== account.roles.includes(r))
    const leave = () => nav.back({ skip: (url) => url === ADMIN_ROLES_ADD_PATH })

    async function save() {
        setBusy(true)
        const saved = await vibefetch(store.jwt, '/admin/roles/set', 'post', {
            account_id: account.account_id,
            roles: staged,
        }).then(
            (res) => res.status === 200,
            () => false,
        )
        setBusy(false)
        if (!saved) {
            toast(DEFAULT_FORM_ERROR)
            return
        }
        if (account.account_id === store.jwtPayload?.account_id) {
            await store.accountInfo.load()
            if (!hasRole(staged, 'admin')) {
                nav.reset(staged.length > 0 ? ADMIN_PATH : DEFAULT_PATH)
                return
            }
        }
        leave()
    }

    return (
        <div className='page narrow staggered person-page'>
            <header className='person-header'>
                <Avatar
                    name={name}
                    accountId={account.account_id}
                    highlightedAchievementId={account.highlighted_achievement_id}
                    photoImageId={account.photo_image_id}
                    animated={account.photo_animated}
                    size='large'
                />
                <div className='person-heading'>
                    <h1>{name}</h1>
                    {account.twitter_handle && <TwitterLink handle={account.twitter_handle} />}
                </div>
            </header>

            <section>
                <div className='section-heading'>
                    <h2>{t('admin.roles')}</h2>
                </div>
                <div className='list'>
                    {ROLES.filter((r) => staged.includes(r)).map((role) => (
                        <div key={role} className='list-row'>
                            <span className='row-text'>
                                <span className='title'>{t(`role.${role}`)}</span>
                                <span className='muted'>{t(`roleDescription.${role}`)}</span>
                            </span>
                            {!(role === 'admin' && last_admin) && (
                                <button
                                    type='button'
                                    className='icon-button'
                                    aria-label={`${t('admin.remove')} ${t(`role.${role}`)}`}
                                    onClick={() => setEdits(staged.filter((r) => r !== role))}
                                >
                                    <Icon name='close' />
                                </button>
                            )}
                        </div>
                    ))}
                    {addable.length > 0 && (
                        <button type='button' className='list-row' onClick={() => setAdding(true)}>
                            <Icon name='add' />
                            <span className='row-text'>
                                <span className='title'>{t('admin.addRole')}</span>
                            </span>
                        </button>
                    )}
                </div>
            </section>

            <div className='stack tight'>
                <Button isPrimary disabled={!changed} isLoading={busy} onClick={() => void save()}>
                    {t('common.save')}
                </Button>
                <Button isBorderless disabled={busy} onClick={leave}>
                    {t('common.cancel')}
                </Button>
            </div>

            <PickerModal
                isOpen={adding}
                title={t('admin.addRole')}
                items={addable.map((role) => ({
                    id: role,
                    title: t(`role.${role}`),
                    subtitle: t(`roleDescription.${role}`),
                }))}
                onClose={() => setAdding(false)}
                onChoose={(id) => {
                    setAdding(false)
                    const role = ROLES.find((r) => r === id)
                    if (role) setEdits([...staged, role])
                }}
            />
        </div>
    )
}
