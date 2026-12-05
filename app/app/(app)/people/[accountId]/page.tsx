import PersonPage from '@/components/people/PersonPage'

type Props = { params: Promise<{ accountId: string }> }

export default async function Person({ params }: Props) {
    const { accountId } = await params
    return <PersonPage accountId={accountId} />
}
