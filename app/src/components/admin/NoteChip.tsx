import { t } from '@/copy/t'
import Icon, { type IconName } from '../core/Icon'

const ICONS = {
    scheduled: 'schedule',
    closed: 'event_busy',
    salesClosed: 'event_busy',
    soldOut: 'block',
} satisfies Record<string, IconName>

export type Note = keyof typeof ICONS

export default function NoteChip({ note }: { note: Note }) {
    return (
        <span className='chip'>
            <Icon name={ICONS[note]} />
            {t(`admin.${note}`)}
        </span>
    )
}
