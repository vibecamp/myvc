import EditRolesPage from '@/components/admin/EditRolesPage'

type Props = { params: Promise<{ accountId: string }> }

export default async function Page({ params }: Props) {
    const { accountId } = await params
    return <EditRolesPage accountId={accountId} />
}
