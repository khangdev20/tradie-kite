import Link from 'next/link'
import { usePanelSession } from '../app/panel-session'
import { businessDay, formatDateTime } from '../lib/format'

export function JobScheduleLink({ id, scheduledAt }: { id: string; scheduledAt: string | null }) {
  const { timezone } = usePanelSession()
  const day = scheduledAt && timezone ? businessDay(0, new Date(scheduledAt), timezone) : null
  return (
    <Link
      className="inline-flex min-h-11 items-center text-sm font-medium underline underline-offset-4"
      href={`/dashboard/schedule${day ? '?day=' + day : ''}#job-${id}`}
    >
      {scheduledAt ? formatDateTime(scheduledAt, timezone ?? undefined) : 'Waiting to schedule'}
    </Link>
  )
}
