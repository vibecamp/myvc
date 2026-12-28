import Select from '../core/Select'

type Festival = { festival_id: string; festival_name: string }

export default function FestivalPicker<F extends Festival>(props: {
    festivals: readonly F[]
    current: F
    onPick: (festivalId: string) => void
}) {
    const { festivals, current, onPick } = props
    if (festivals.length < 2) return <h2>{current.festival_name}</h2>
    return (
        <Select
            isTitle
            value={current.festival_id}
            options={festivals.map((f) => ({ id: f.festival_id, title: f.festival_name }))}
            onChange={onPick}
        />
    )
}
