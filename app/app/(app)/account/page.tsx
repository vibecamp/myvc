import { redirect } from 'next/navigation'
import { SETTINGS_PATH } from '@/lib/routes'

// the account page became the Settings page; old links still land there
export default function Page() {
    redirect(SETTINGS_PATH)
}
