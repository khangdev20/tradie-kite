import { RequestForm } from './RequestForm'

export const metadata = {
  title: 'Request a quote or booking · TradieKite',
}

export default async function PublicRequestPage({ params }: { params: Promise<{ key: string }> }) {
  const { key } = await params
  return <RequestForm intakeKey={key} />
}
