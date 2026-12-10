export type Theme = 'light' | 'dark' | 'system'

const THEME_KEY = 'theme'

// runs in <head> before the first paint, so a chosen theme never briefly shows the other one
export const THEME_SCRIPT = `try{var t=localStorage.getItem('${THEME_KEY}');if(t==='light'||t==='dark')document.documentElement.dataset.theme=t}catch(e){}`

export function readTheme(): Theme {
    try {
        const stored = localStorage.getItem(THEME_KEY)
        return stored === 'light' || stored === 'dark' ? stored : 'system'
    } catch {
        return 'system'
    }
}

export function applyTheme(theme: Theme) {
    try {
        if (theme === 'system') localStorage.removeItem(THEME_KEY)
        else localStorage.setItem(THEME_KEY, theme)
    } catch {}
    if (theme === 'system') delete document.documentElement.dataset.theme
    else document.documentElement.dataset.theme = theme
}
