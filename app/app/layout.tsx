import '../src/styles/index.scss'

import type { Metadata, Viewport } from 'next'
import type { ReactNode } from 'react'
import HashRedirect from '@/components/HashRedirect'
import { NavStackProvider } from '@/components/NavStack'
import { t } from '@/copy/t'
import { env } from '@/env'
import { StoreProvider } from '@/hooks/useStore'
import { SIGNED_IN_SCRIPT } from '@/lib/session'
import { THEME_SCRIPT } from '@/lib/theme'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
    metadataBase: new URL(env.APP_BASE_URL),
    title: t('app.title'),
    description: t('app.description'),
    openGraph: {
        type: 'website',
        images: ['/vibecamp-squircle.png'],
    },
    icons: {
        icon: '/vibecamp-squircle.png',
    },
    manifest: '/manifest.json',
}

export const viewport: Viewport = {
    width: 'device-width',
    initialScale: 1,
    viewportFit: 'cover',
    themeColor: '#fffae5',
}

export default function RootLayout({ children }: { children: ReactNode }) {
    return (
        // the theme script sets data-theme on <html> before React hydrates it
        <html lang='en' suppressHydrationWarning>
            <head>
                {/* biome-ignore lint/security/noDangerouslySetInnerHtml: a fixed inline script, needed before first paint */}
                <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT + SIGNED_IN_SCRIPT }} />
            </head>
            <body>
                <div id='root'>
                    <StoreProvider>
                        <NavStackProvider>
                            <HashRedirect />
                            {children}
                        </NavStackProvider>
                    </StoreProvider>
                </div>
            </body>
        </html>
    )
}
