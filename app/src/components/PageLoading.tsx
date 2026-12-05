import { t } from '@/copy/t'
import { classNames } from '@/lib/ui'
import LoadingDots from './core/LoadingDots'

export default function PageLoading({ error }: { error?: boolean }) {
    return (
        <div className={classNames('page centered', !error && 'page-loading')}>
            {error ? (
                <p className='muted'>{t('common.failedToLoad')}</p>
            ) : (
                <LoadingDots size={80} color='var(--color-accent-1)' />
            )}
        </div>
    )
}
