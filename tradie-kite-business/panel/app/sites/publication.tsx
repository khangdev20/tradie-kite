'use client'

import { useEffect, useRef } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { ErrorState } from '../../components/states'
import { Badge } from '../../components/legacy-website-ui/badge'
import type { SiteSummary, SiteVersions } from '../../lib/api/sites'
import { scopedKey, usePanelScope } from '../../lib/queries/keys'
import { useSiteVersions } from '../../lib/queries/sites'

const siteLabels = {
  draft: ['Draft', 'panel-badge-draft'],
  live: ['Live', 'panel-badge-live'],
  suspended: ['Suspended', 'panel-badge-failed'],
  archived: ['Archived', 'panel-badge-draft'],
}

const buildLabels = {
  queued: ['Queued', 'panel-badge-queued'],
  building: ['Building', 'panel-badge-building'],
  succeeded: ['Succeeded', 'panel-badge-live'],
  failed: ['Failed', 'panel-badge-failed'],
}

export function SiteStatus({ status }: { status: SiteSummary['status'] }) {
  const [label, colour] = siteLabels[status]
  return <Badge className={colour}>{label}</Badge>
}

export function BuildStatus({ status }: { status: SiteVersions['items'][number]['status'] }) {
  const [label, colour] = buildLabels[status]
  return <Badge className={colour}>{label}</Badge>
}

/** The worker updates the public site separately from the version history. */
export function usePublicationHistory(siteId?: string) {
  const history = useSiteVersions(siteId)
  const latest = history.data?.items[0]
  const publishing = latest?.status === 'queued' || latest?.status === 'building'
  const pendingSite = useRef<string | undefined>(undefined)
  const client = useQueryClient()
  const { orgId, profileId } = usePanelScope()

  useEffect(() => {
    if (siteId && pendingSite.current === siteId && latest && !publishing) {
      void client.invalidateQueries({ queryKey: scopedKey(orgId, profileId, 'sites') })
    }
    pendingSite.current = publishing ? siteId : undefined
  }, [siteId, publishing, latest, client, orgId, profileId])

  return { history, latest, publishing }
}

export function HistoryError({ onRetry }: { onRetry: () => void }) {
  return <ErrorState message="Couldn’t load publication history" retryLabel="Try again" onRetry={onRetry} />
}

export function NoHistory({ site }: { site: SiteSummary }) {
  return <span className="text-tm-muted">
    {site.status === 'draft' && !site.publishedVersionId ? 'Not published yet' : 'No publication history available'}
  </span>
}
