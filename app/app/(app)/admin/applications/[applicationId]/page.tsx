import ApplicationAdminPage from '@/components/admin/ApplicationAdminPage'

type Props = { params: Promise<{ applicationId: string }> }

export default async function Page({ params }: Props) {
    const { applicationId } = await params
    return <ApplicationAdminPage applicationId={applicationId} />
}
