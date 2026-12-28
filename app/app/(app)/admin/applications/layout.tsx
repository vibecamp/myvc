import type { ReactNode } from 'react'
import RequireRole from '@/components/admin/RequireRole'

export default function Layout({ children }: { children: ReactNode }) {
    return <RequireRole needs='application_editor'>{children}</RequireRole>
}
