import ApplicationPage from '@/components/applications/ApplicationPage'

type Props = { params: Promise<{ applicationId: string }> }

export default async function Page({ params }: Props) {
    const { applicationId } = await params
    return <ApplicationPage applicationId={applicationId} />
}
