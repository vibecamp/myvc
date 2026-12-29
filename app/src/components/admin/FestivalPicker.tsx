import type { Festival } from '@/contract/route-types'
import Select from '../core/Select'

export default function FestivalPicker(props: {
    festivals: readonly Festival[]
    current: Festival
    onPick: (festivalId: string) => void
}) {
    const { festivals, current, onPick } = props
    if (festivals.length < 2) return <h2>{current.festival_name}</h2>
    return (
        <Select
            isTitle
            value={current.festival_id}
            options={festivals
                .map((f) => ({ id: f.festival_id, title: f.festival_name }))
                .reverse()}
            onChange={onPick}
        />
    )
}
