import ResponsePage from '@/components/admin/ResponsePage'

type Props = { params: Promise<{ applicationId: string; accountId: string }> }

export default async function Page({ params }: Props) {
    const { applicationId, accountId } = await params
    return <ResponsePage applicationId={applicationId} accountId={accountId} />
}
