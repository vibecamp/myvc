import SupplyPage from '@/components/admin/SupplyPage'

type Props = { params: Promise<{ festivalId: string; name: string }> }

export default async function Page({ params }: Props) {
    const { festivalId, name } = await params
    return <SupplyPage festivalId={festivalId} name={decodeURIComponent(name)} />
}
