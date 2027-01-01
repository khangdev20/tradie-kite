'use client'

import { useState } from 'react'
import { DashboardPage } from '@tradiemate/ui'
import { ConfirmDialog } from '../../components/confirm'
import { EmptyState, ErrorState, LoadingState, PlanMissingState } from '../../components/states'
import { Button, ButtonLink } from '../../components/legacy-website-ui/button'
import { Card } from '../../components/legacy-website-ui/card'
import { PanelApiError } from '../../lib/api'
import type { SiteSummary } from '../../lib/api/sites'
import { formatDateTime } from '../../lib/format'
import { useSites, usePublishSite } from '../../lib/queries/sites'
import { editorHref } from '../dashboard/_links'
import { usePanelSession } from '../panel-session'
import { BuildStatus, HistoryError, NoHistory, SiteStatus, usePublicationHistory } from './publication'

function SiteDetails({ site, stale }: { site: SiteSummary; stale: boolean }) {
  const { role, timezone } = usePanelSession()
  const { history, latest, publishing } = usePublicationHistory(site.id)
  const publish = usePublishSite()
  const [intent, setIntent] = useState<{ key: string; revision: number } | null>(null)
  const changed = intent && intent.revision !== site.draftRevision
  const planMissing = publish.error instanceof PanelApiError && publish.error.code === 'PLAN_MISSING'

  return (
    <Card as="section" variant="group" aria-labelledby={`site-${site.id}`}>
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-tm-os-line p-4 sm:p-5">
        <div className="min-w-0">
          <p className="text-[13px] text-tm-muted">Website address</p>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <h2 id={`site-${site.id}`} className="wrap-anywhere text-lg! leading-6 font-semibold">{site.slug}</h2>
            <SiteStatus status={site.status} />
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <ButtonLink href={editorHref} className="min-h-12!" icon="pen">Edit site</ButtonLink>
          <Button variant="secondary" aria-label={`Publish site ${site.slug}`}
            disabled={stale || publishing || publish.isPending || planMissing}
            onClick={() => {
              publish.reset()
              setIntent({ key: crypto.randomUUID(), revision: site.draftRevision })
            }}>
            Publish
          </Button>
        </div>
      </div>
      <dl className="grid gap-4 p-4 text-sm sm:grid-cols-2 sm:p-5 xl:grid-cols-3">
        <div>
          <dt className="text-[13px] text-tm-muted">Latest build</dt>
          <dd className="mt-1" aria-live="polite">
            {history.isLoading ? 'Checking…'
              : history.error ? <HistoryError onRetry={() => void history.refetch()} />
              : latest ? <span className="flex flex-wrap items-center gap-2">
                <BuildStatus status={latest.status} /> Version {latest.number}
              </span>
              : <NoHistory site={site} />}
          </dd>
        </div>
        <div>
          <dt className="text-[13px] text-tm-muted">Last updated</dt>
          <dd className="mt-1"><time dateTime={site.updatedAt}>{formatDateTime(site.updatedAt, timezone ?? undefined)}</time></dd>
        </div>
        <div>
          <dt className="text-[13px] text-tm-muted">Draft template</dt>
          <dd className="mt-1 wrap-anywhere">{site.templateId}</dd>
        </div>
      </dl>
      {!history.error && latest?.status === 'failed' && (
        <p className="px-4 pb-4 text-sm text-tm-danger-text sm:px-5" role="alert">
          Version {latest.number} couldn’t be published. Check the draft in the editor before trying again.
        </p>
      )}
      {publish.data && !history.error && (latest?.number ?? 0) < publish.data.number && (
        <p className="px-4 pb-4 text-sm sm:px-5" role="status">Version {publish.data.number} was queued for publication.</p>
      )}
      {planMissing && <PlanMissingState plan="website" role={role} />}
      <ConfirmDialog
        open={!!intent}
        title="Publish this site?"
        confirmLabel="Publish"
        pending={publish.isPending}
        disabled={!!changed || stale || publishing}
        onCancel={() => setIntent(null)}
        onConfirm={() => {
          if (!intent || changed || stale || publishing || publish.isPending) return
          publish.mutate({
            id: site.id, idempotencyKey: intent.key, draftRevision: intent.revision,
          }, {
            onSuccess: () => setIntent(null),
            onError: error => {
              if (error instanceof PanelApiError && error.code === 'PLAN_MISSING') setIntent(null)
            },
          })
        }}
      >
        This queues the saved draft for <strong className="wrap-anywhere">{site.slug}</strong>.
        {site.status === 'live' ? ' It will replace the live version once the build succeeds.' : ' Visitors can see the site once it goes live.'}
        {changed || stale ? <p role="alert">The site has changed. Close this window and check the draft.</p>
          : publish.error && <p role="alert" className="mt-2 text-tm-danger-text">{publish.error.message}</p>}
      </ConfirmDialog>
    </Card>
  )
}

export default function SitesPage() {
  const sites = useSites()

  return (
    <DashboardPage title="Sites">
      <div className="max-w-5xl space-y-4">
        {sites.isLoading && <LoadingState label="Loading your sites" rows={3} />}
        {sites.error && <ErrorState
          message={sites.data ? 'Site details may be out of date. Refresh them before publishing.' : sites.error.message}
          onRetry={() => void sites.refetch()} />}
        {sites.data && !sites.error && !sites.data.sites.length && (
          <EmptyState title="No sites yet" message="Choose an address and a template. You can edit the draft before publishing."
            action={<ButtonLink href={editorHref} className="min-h-12!">Create site</ButtonLink>} />
        )}
        {sites.data?.sites.map(site => <SiteDetails key={site.id} site={site} stale={sites.isError} />)}
      </div>
    </DashboardPage>
  )
}
