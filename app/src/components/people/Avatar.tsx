import type { CSSProperties } from 'react'
import useImageReady from '@/hooks/useImageReady'
import { useStore } from '@/hooks/useStore'
import { animationImageId, imagePath } from '@/lib/routes'
import { classNames } from '@/lib/ui'
import FadeInImage from '../core/FadeInImage'
import Icon from '../core/Icon'

type Props = {
    name: string
    accountId: string
    highlightedAchievementId?: string | null
    photoImageId?: string | null
    // plays the photo's animated version, if it has one
    animated?: boolean
    size?: 'small' | 'large'
    // makes the corner a button: the highlighted achievement, or a place to add one
    onCornerClick?: () => void
    cornerLabel?: string
    onPhotoClick?: () => void
    photoLabel?: string
}

const initialsOf = (name: string) =>
    name
        .trim()
        .split(/\s+/)
        .slice(0, 2)
        .map((word) => word[0]?.toUpperCase() ?? '')
        .join('') || '?'

// FNV-1a, so each person keeps the same color everywhere
export function hashString(text: string): number {
    let hash = 0x811c9dc5
    for (let i = 0; i < text.length; i++) {
        hash ^= text.charCodeAt(i)
        hash = Math.imul(hash, 0x01000193)
    }
    return hash >>> 0
}

export default function Avatar({
    name,
    accountId,
    highlightedAchievementId,
    photoImageId,
    animated,
    size = 'small',
    onCornerClick,
    cornerLabel,
    onPhotoClick,
    photoLabel,
}: Props) {
    const achievement = useStore().achievements?.find(
        (a) => a.achievement_id === highlightedAchievementId,
    )
    const art = achievement?.image_id
    const cutout = achievement && imagePath(achievement.cutout_image_id)
    const cutoutReady = useImageReady(cutout)
    const artReady = useImageReady(art ? imagePath(art) : undefined)
    const style = {
        '--avatar-hue': hashString(accountId) % 360,
        '--cutout': cutout && `url(${cutout})`,
    } as CSSProperties
    const corner = art ? (
        // biome-ignore lint/performance/noImgElement: achievement artwork served from our own image route
        <img className='avatar-achievement' src={imagePath(art)} crossOrigin='anonymous' alt='' />
    ) : onCornerClick ? (
        <span className='avatar-achievement avatar-add'>
            <Icon name='add' />
        </span>
    ) : null
    const face = (
        <>
            {initialsOf(name)}
            {photoImageId &&
                (animated ? (
                    <picture>
                        <source
                            media='(prefers-reduced-motion: no-preference)'
                            srcSet={imagePath(animationImageId(photoImageId))}
                            type='image/webp'
                        />
                        <FadeInImage
                            className='avatar-photo'
                            src={imagePath(photoImageId)}
                            alt=''
                        />
                    </picture>
                ) : (
                    <FadeInImage className='avatar-photo' src={imagePath(photoImageId)} alt='' />
                ))}
        </>
    )
    return (
        <span
            className={classNames(
                'avatar',
                size,
                art ? cutoutReady && artReady && 'has-achievement' : onCornerClick && 'has-add',
            )}
            style={style}
            aria-hidden={onCornerClick || onPhotoClick ? undefined : true}
        >
            {onPhotoClick ? (
                <button
                    type='button'
                    className='avatar-circle'
                    aria-label={photoLabel}
                    onClick={onPhotoClick}
                >
                    {face}
                </button>
            ) : (
                <span className='avatar-circle'>{face}</span>
            )}
            {onCornerClick ? (
                <button
                    type='button'
                    className='avatar-corner'
                    aria-label={cornerLabel}
                    onClick={onCornerClick}
                >
                    {corner}
                </button>
            ) : (
                corner
            )}
        </span>
    )
}
