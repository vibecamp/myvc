import { t } from '@/copy/t'
import { isValidTwitterHandle, normalizeTwitterHandle } from '@/lib/twitter'

export function nameError(val: string) {
    if (val.trim() === '') return t('validation.nameRequired')
}

export function twitterError(val: string | null) {
    if (!isValidTwitterHandle(normalizeTwitterHandle(val))) return t('validation.twitterInvalid')
}
