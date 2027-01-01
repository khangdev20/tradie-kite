'use client'

import { useState } from 'react'
import { Building2, Clock, FileText, History, ShieldCheck } from 'lucide-react'
import { ConfirmDialog } from '../../../components/confirm'
import { useIntentKey } from '../../../components/form-dialog'
import { SegmentedControl } from '../../../components/segmented-control'
import { EmptyState, ErrorState, ForbiddenState, LoadingState } from '../../../components/states'
import { StatusBadge } from '../../../components/status-badge'
import { Alert, AlertDescription, AlertTitle } from '../../../components/ui/alert'
import { Button } from '../../../components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../../../components/ui/card'
import { Separator } from '../../../components/ui/separator'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../../../components/ui/table'
import type { InvoiceDueDays } from '../../../lib/api/facade'
import {
  useOrgActivity,
  useOrgSettings,
  useUpdateOrgSettings,
} from '../../../lib/queries/facade'
import { usePanelSession, usePanelSessionActions } from '../../panel-session'

const SECTIONS = [
  { label: 'Business & Invoicing', value: 'business' },
  { label: 'Security & Activity', value: 'security' },
]

const DUE_DAY_OPTIONS = [
  { label: '7 days', value: '7' },
  { label: '14 days', value: '14' },
  { label: '30 days', value: '30' },
]

const SOURCE_LABELS: Record<string, string> = {
  panel: 'Business Panel',
  app: 'Mobile app',
  website: 'Website',
  webhook: 'Webhook',
  worker: 'Background job',
}

function formatAbn(abn: string | null): string {
  if (!abn) return 'Not on file'
  const digits = abn.replace(/\D/g, '')
  if (digits.length === 11) {
    return `${digits.slice(0, 2)} ${digits.slice(2, 5)} ${digits.slice(5, 8)} ${digits.slice(8)}`
  }
  return abn
}

function formatActivityTime(iso: string, timeZone: string): string {
  try {
    return new Intl.DateTimeFormat('en-AU', {
      timeZone,
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    }).format(new Date(iso))
  } catch {
    return iso.slice(0, 16).replace('T', ' ')
  }
}

function formatEntityLabel(entity: string): string {
  return entity.replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase())
}

export function SettingsForms() {
  const session = usePanelSession()
  const { signOut, signingOut } = usePanelSessionActions()
  const [section, setSection] = useState<'business' | 'security'>('business')
  const [pendingTerms, setPendingTerms] = useState<InvoiceDueDays | null>(null)
  const [statusMessage, setStatusMessage] = useState<string>('')
  const intentKey = useIntentKey()

  const settingsQuery = useOrgSettings()
  const updateTerms = useUpdateOrgSettings()
  const activityQuery = useOrgActivity()

  if (session.role !== 'owner') {
    return <ForbiddenState message="Only the business owner can view organisation settings and the 12-month activity log." />
  }

  const settings = settingsQuery.data
  const tz = settings?.timezone ?? session.timezone ?? 'Australia/Brisbane'

  function handleSelectTerms(nextValue: string) {
    const parsed = Number(nextValue) as InvoiceDueDays
    if (!settings || parsed === settings.defaultInvoiceDueDays) return
    setStatusMessage('')
    updateTerms.reset()
    setPendingTerms(parsed)
  }

  function handleConfirmTerms() {
    if (!settings || !pendingTerms || updateTerms.isPending) return
    const payload = {
      defaultInvoiceDueDays: pendingTerms,
      revision: settings.settingsRevision,
    }
    const key = intentKey(payload)
    updateTerms.mutate(
      { body: payload, idempotencyKey: key },
      {
        onSuccess: (updated) => {
          setPendingTerms(null)
          setStatusMessage(
            `Default invoice payment terms updated to ${updated.defaultInvoiceDueDays} days for newly issued invoices.`,
          )
        },
        onError: () => {
          setPendingTerms(null)
          void settingsQuery.refetch()
        },
      },
    )
  }

  return (
    <div className="space-y-6">
      <SegmentedControl
        label="Settings sections"
        options={SECTIONS}
        value={section}
        onChange={(value) => setSection(value as 'business' | 'security')}
      />

      {section === 'business' ? (
        settingsQuery.isPending ? (
          <LoadingState label="Loading organisation settings" rows={5} />
        ) : settingsQuery.isError ? (
          <ErrorState
            message={settingsQuery.error.message || 'Could not load organisation settings.'}
            onRetry={() => void settingsQuery.refetch()}
          />
        ) : settings ? (
          <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
            <Card className="min-w-0">
              <CardHeader className="pb-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <CardTitle className="flex items-center gap-2 text-base">
                    <Building2 className="size-4 text-primary" aria-hidden="true" />
                    Business details
                  </CardTitle>
                  <StatusBadge tone={settings.abnVerified ? 'positive' : 'warning'}>
                    {settings.abnVerified ? 'ABN verified' : 'ABN required for invoices'}
                  </StatusBadge>
                </div>
                <CardDescription>
                  Managed in your Core organisation profile and used across quotes, invoices, and customer links.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <dl className="divide-y divide-border text-sm">
                  <div className="flex flex-wrap justify-between gap-2 py-3 first:pt-0">
                    <dt className="text-muted-foreground">Business name</dt>
                    <dd className="font-medium text-foreground">{settings.name}</dd>
                  </div>
                  <div className="flex flex-wrap justify-between gap-2 py-3">
                    <dt className="text-muted-foreground">ABN</dt>
                    <dd className="font-medium tabular-nums text-foreground">{formatAbn(settings.abn)}</dd>
                  </div>
                  <div className="flex flex-wrap justify-between gap-2 py-3">
                    <dt className="text-muted-foreground">GST registration</dt>
                    <dd>
                      <StatusBadge tone={settings.gstRegistered ? 'positive' : 'neutral'}>
                        {settings.gstRegistered ? 'Registered for GST (10%)' : 'Not registered for GST'}
                      </StatusBadge>
                    </dd>
                  </div>
                  <div className="flex flex-wrap justify-between gap-2 py-3">
                    <dt className="text-muted-foreground">Business time zone</dt>
                    <dd className="font-medium text-foreground">{settings.timezone}</dd>
                  </div>
                  <div className="flex flex-wrap justify-between gap-2 py-3">
                    <dt className="text-muted-foreground">Public phone</dt>
                    <dd className="font-medium tabular-nums text-foreground">
                      {settings.publicPhone ?? 'Not set'}
                    </dd>
                  </div>
                  <div className="flex flex-wrap justify-between gap-2 py-3 last:pb-0">
                    <dt className="text-muted-foreground">Business address</dt>
                    <dd className="font-medium text-foreground">
                      {settings.publicAddress ?? 'Not set'}
                    </dd>
                  </div>
                </dl>
              </CardContent>
            </Card>

            <Card className="min-w-0">
              <CardHeader className="pb-3">
                <CardTitle className="flex items-center gap-2 text-base">
                  <FileText className="size-4 text-primary" aria-hidden="true" />
                  Default invoice payment terms
                </CardTitle>
                <CardDescription>
                  Sets the due date for newly issued invoices in {settings.timezone}.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-2">
                  <p className="text-sm font-medium text-foreground">Customers have to pay within</p>
                  <SegmentedControl
                    label="Default invoice payment terms"
                    options={DUE_DAY_OPTIONS}
                    value={String(settings.defaultInvoiceDueDays)}
                    onChange={handleSelectTerms}
                  />
                </div>

                <div className="rounded-lg border border-border bg-surface-container p-3.5 text-sm text-muted-foreground">
                  <p className="flex items-start gap-2">
                    <Clock className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
                    <span>
                      The due date is locked in your local business time zone when an invoice is first issued. Changing this default never alters already-issued invoices.
                    </span>
                  </p>
                </div>

                <div aria-live="polite" className="space-y-2">
                  {statusMessage && (
                    <p role="status" className="text-sm font-medium text-primary">
                      {statusMessage}
                    </p>
                  )}
                  {updateTerms.isError && (
                    <Alert variant="destructive">
                      <AlertTitle>Could not save payment terms</AlertTitle>
                      <AlertDescription>{updateTerms.error.message}</AlertDescription>
                    </Alert>
                  )}
                </div>
              </CardContent>
            </Card>
          </div>
        ) : null
      ) : (
        <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,340px)_minmax(0,1fr)]">
          <Card className="min-w-0">
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-base">
                <ShieldCheck className="size-4 text-primary" aria-hidden="true" />
                Session &amp; security
              </CardTitle>
              <CardDescription>
                Active Business Panel session managed by Core Auth.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-5">
              <div className="flex items-start justify-between gap-3 rounded-lg border border-border bg-surface-container p-3.5">
                <div className="min-w-0 space-y-1">
                  <p className="text-sm font-medium text-foreground">Current browser session</p>
                  <p className="text-xs text-muted-foreground">
                    {session.orgName ?? 'Business organisation'} · Owner · {tz}
                  </p>
                  <p className="text-xs tabular-nums text-muted-foreground">
                    Expires {formatActivityTime(session.expiresAt, tz)}
                  </p>
                </div>
                <StatusBadge tone="positive">Active</StatusBadge>
              </div>

              <Button
                type="button"
                variant="outline"
                className="min-h-11 w-full text-destructive hover:bg-destructive/10 hover:text-destructive"
                disabled={signingOut}
                onClick={() => { void signOut() }}
              >
                {signingOut ? 'Signing out…' : 'Sign out of this browser'}
              </Button>

              <Separator />

              <div className="space-y-1.5 text-sm">
                <h2 className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
                  Two-factor authentication (2FA)
                </h2>
                <p className="text-muted-foreground">
                  TOTP authenticator setup and recovery codes are rolled out via Core Auth (ADR-0176 Stage 1) and never stored in browser settings.
                </p>
              </div>
            </CardContent>
          </Card>

          <section aria-labelledby="activity-log-heading" className="min-w-0 space-y-3">
            <Card className="min-w-0">
              <CardHeader className="pb-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <CardTitle id="activity-log-heading" className="flex items-center gap-2 text-base">
                      <History className="size-4 text-primary" aria-hidden="true" />
                      Activity log
                    </CardTitle>
                    <CardDescription>
                      Immutable organisation audit trail retained for {activityQuery.retentionMonths} months. Sensitive values and tokens are never shown.
                    </CardDescription>
                  </div>
                  <StatusBadge tone="neutral">Last {activityQuery.retentionMonths} months</StatusBadge>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                {activityQuery.isPending ? (
                  <LoadingState label="Loading activity log" rows={5} />
                ) : activityQuery.isError ? (
                  <ErrorState
                    message={activityQuery.error.message || 'Could not load activity log.'}
                    onRetry={() => void activityQuery.refetch()}
                  />
                ) : activityQuery.items.length === 0 ? (
                  <EmptyState
                    title="No activity recorded yet"
                    message="Owner and manager changes across invoices, quotes, schedule, and settings will appear here automatically."
                  />
                ) : (
                  <>
                    <div className="overflow-x-auto rounded-lg border border-border">
                      <Table aria-label="Organisation activity log">
                        <TableHeader>
                          <TableRow>
                            <TableHead>When</TableHead>
                            <TableHead>Who</TableHead>
                            <TableHead>Activity</TableHead>
                            <TableHead>Source</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {activityQuery.items.map((entry) => (
                            <TableRow key={entry.id}>
                              <TableCell className="whitespace-nowrap tabular-nums text-muted-foreground">
                                {formatActivityTime(entry.at, activityQuery.timezone ?? tz)}
                              </TableCell>
                              <TableCell className="whitespace-nowrap font-medium text-foreground">
                                {entry.actorName}
                              </TableCell>
                              <TableCell className="whitespace-normal text-foreground">
                                <span>{entry.summary}</span>
                                <span className="mt-0.5 block text-xs text-muted-foreground">
                                  {formatEntityLabel(entry.entity)}
                                </span>
                              </TableCell>
                              <TableCell className="whitespace-nowrap text-muted-foreground">
                                {SOURCE_LABELS[entry.source] ?? entry.source}
                              </TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                      <p role="status" className="text-xs text-muted-foreground">
                        Showing {activityQuery.items.length} recorded {activityQuery.items.length === 1 ? 'event' : 'events'}.
                      </p>
                      {activityQuery.hasNextPage && (
                        <Button
                          type="button"
                          variant="outline"
                          className="min-h-11"
                          disabled={activityQuery.isFetchingNextPage}
                          onClick={() => { void activityQuery.fetchNextPage() }}
                        >
                          {activityQuery.isFetchingNextPage ? 'Loading more…' : 'Load more'}
                        </Button>
                      )}
                    </div>
                  </>
                )}
              </CardContent>
            </Card>
          </section>
        </div>
      )}

      <ConfirmDialog
        open={pendingTerms !== null}
        title={`Change default payment terms to ${pendingTerms ?? 7} days?`}
        confirmLabel="Save payment terms"
        pending={updateTerms.isPending}
        onCancel={() => setPendingTerms(null)}
        onConfirm={handleConfirmTerms}
      >
        <p>
          New invoices issued after this change will be due in <strong>{pendingTerms} days</strong> in {tz}.
        </p>
        <p>Already-issued invoices keep their original due date and reminder schedule.</p>
      </ConfirmDialog>
    </div>
  )
}
