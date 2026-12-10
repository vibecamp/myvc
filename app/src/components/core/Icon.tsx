import type { CSSProperties } from 'react'
import { CUSTOM_ICON_PATHS } from './custom-icon-paths'
import { ICON_PATHS, ICON_VIEWBOX } from './icon-paths'

const PATHS = { ...ICON_PATHS, ...CUSTOM_ICON_PATHS }

export type IconName = keyof typeof PATHS

type Props = {
    name: IconName
    fill?: number
    style?: CSSProperties
}

export default function Icon({ fill = 0, style, name }: Props) {
    const paths: string | readonly [string, string] = PATHS[name]
    return (
        <svg className='icon' viewBox={ICON_VIEWBOX} aria-hidden style={style}>
            {typeof paths === 'string' ? (
                <path d={paths} />
            ) : (
                <>
                    <path d={paths[0]} style={{ opacity: 1 - fill }} />
                    <path d={paths[1]} style={{ opacity: fill }} />
                </>
            )}
        </svg>
    )
}
