import TicketTypePage from '@/components/admin/TicketTypePage'

type Props = { params: Promise<{ purchaseTypeId: string }> }

export default async function Page({ params }: Props) {
    const { purchaseTypeId } = await params
    return <TicketTypePage purchaseTypeId={decodeURIComponent(purchaseTypeId)} />
}
