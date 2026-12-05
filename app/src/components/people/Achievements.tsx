import { useStore } from '@/hooks/useStore'
import { imagePath } from '@/lib/routes'
import { useTooltip } from '../core/Tooltip'

export default function Achievements({ ids }: { ids: readonly string[] }) {
    const definitions = useStore().achievements ?? []
    const tooltip = useTooltip()
    return (
        <>
            <ul className='achievements'>
                {ids.map((id) => {
                    const achievement = definitions.find((a) => a.achievement_id === id)
                    if (!achievement) return null
                    return (
                        <li key={id}>
                            <button
                                type='button'
                                className='achievement'
                                aria-label={achievement.description}
                                {...tooltip.props(achievement.description)}
                            >
                                {/* biome-ignore lint/performance/noImgElement: achievement artwork served from our own image route */}
                                <img src={imagePath(achievement.image_id)} alt='' />
                            </button>
                        </li>
                    )
                })}
            </ul>
            {tooltip.element}
        </>
    )
}
