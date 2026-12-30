import type { TFunction } from 'i18next'
import { i18n } from '../i18n'
import type { StatusTone } from '@tradiemate/ui-native'

export type JobStatusDisplay = {
  label: string
  tone: StatusTone
  /** 'quiet' = coloured dot + muted words (board: Confirmed); 'strong' = coloured words. */
  emphasis: 'strong' | 'quiet'
}

export function needsResponse(job: { source?: string | null; enquiryId?: string | null; status: string }) {
  return job.status === 'DRAFT' && job.source === 'CUSTOMER_BOOKING' && !!job.enquiryId
}

export function needsAppointment(job?: {
  source?: string | null
  enquiryId?: string | null
  status: string
  address?: string | null
  suburb?: string | null
  scheduledAt?: string | null
}) {
  if (job?.status !== 'UPCOMING') return false
  const request = job.source === 'CUSTOMER_BOOKING' && !!job.enquiryId
  const acceptedQuote = job.source === 'WEBSITE' && !job.enquiryId
  return (request || acceptedQuote) &&
    (!job.scheduledAt || !job.address?.trim() || job.address.trim().toLowerCase() === job.suburb?.trim().toLowerCase())
}

/**
 * One place for how a job status looks, so the same status reads and colours the same on
 * Today, Jobs and Job detail (ADR-0057). Words and colours follow docs/design/Jobs.dc.html.
 */
export function jobStatusDisplay(status: string | null | undefined, t: TFunction = i18n.t): JobStatusDisplay {
  switch ((status ?? '').toUpperCase()) {
    case 'CUSTOMER_REQUEST':
      return { label: t('shortcuts.request'), tone: 'warning', emphasis: 'quiet' }
    case 'UNSCHEDULED':
      return { label: t('jobStatus.accepted'), tone: 'warning', emphasis: 'quiet' }
    case 'UPCOMING':
    case 'PENDING':
      return { label: t('jobStatus.confirmed'), tone: 'positive', emphasis: 'quiet' }
    case 'DRAFT':
      return { label: t('jobStatus.draft'), tone: 'muted', emphasis: 'quiet' }
    case 'COMMUTING':
      return { label: t('jobStatus.travel'), tone: 'positive', emphasis: 'strong' }
    case 'ARRIVED':
      return { label: t('jobStatus.arrived'), tone: 'positive', emphasis: 'strong' }
    case 'IN_PROGRESS':
      return { label: t('jobStatus.active'), tone: 'positive', emphasis: 'strong' }
    case 'COMPLETED':
      return { label: t('jobStatus.done'), tone: 'muted', emphasis: 'quiet' }
    case 'INVOICED':
      return { label: t('jobStatus.invoiced'), tone: 'muted', emphasis: 'quiet' }
    case 'CANCELLED':
      return { label: t('jobStatus.cancelled'), tone: 'danger', emphasis: 'strong' }
    default: {
      const words = (status ?? '').replace(/_/g, ' ').toLowerCase()
      return { label: words.charAt(0).toUpperCase() + words.slice(1), tone: 'muted', emphasis: 'quiet' }
    }
  }
}
