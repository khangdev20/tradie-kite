'use client'

import { useState } from 'react'
import {
  AlertTriangle,
  Check,
  Copy,
  KeyRound,
  Minus,
  RefreshCw,
  ShieldCheck,
  UserMinus,
  UserPlus,
} from 'lucide-react'
import { ConfirmDialog } from '../../../components/confirm'
import { useIntentKey } from '../../../components/form-dialog'
import { TextField } from '../../../components/form-controls'
import { SegmentedControl } from '../../../components/segmented-control'
import { EmptyState, ErrorState, LoadingState } from '../../../components/states'
import { StatusBadge, type StatusTone } from '../../../components/status-badge'
import { Alert, AlertDescription, AlertTitle } from '../../../components/ui/alert'
import { Avatar, AvatarFallback } from '../../../components/ui/avatar'
import { Button } from '../../../components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../../../components/ui/card'
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../../../components/ui/table'
import type { TeamAssignableRole, TeamMember } from '../../../lib/api/facade'
import {
  useChangeTeamJoinCode,
  useChangeTeamMemberRole,
  useCreateTeamInvite,
  useRemoveTeamMember,
  useRevokeTeamInvite,
  useTeamDirectory,
} from '../../../lib/queries/facade'
import { usePanelSession } from '../../panel-session'

const VIEW_OPTIONS = [
  { value: 'people', label: 'People & licences' },
  { value: 'roles', label: 'Roles & access' },
] as const

const INVITE_ROLE_OPTIONS = [
  { value: 'tradie', label: 'Tradie' },
  { value: 'manager', label: 'Manager' },
] as const

const ROLE_DESCRIPTIONS: Record<TeamAssignableRole, string> = {
  manager: 'Runs enquiries, schedule, quotes, and field receivables. Cannot see earnings, BAS, or team admin writes.',
  tradie: 'Uses the mobile app for their own assigned jobs and shared licences. No Business Panel admin access.',
}

const MATRIX_ROLES = ['Owner', 'Manager', 'Tradie'] as const

const PERMISSION_MATRIX: ReadonlyArray<[string, readonly [boolean, boolean, boolean]]> = [
  ['View overview, enquiries, schedule & quotes', [true, true, false]],
  ['Assign jobs & view crew licence status', [true, true, false]],
  ['Collect overdue receivables (without totals)', [true, true, false]],
  ['View payments, BAS reports, insights & Monday Digest', [true, false, false]],
  ['Invite, change roles, manage join code & remove crew', [true, false, false]],
  ['Change default invoice terms & view 12-month activity log', [true, false, false]],
  ['Complete assigned jobs & share own licences in app', [true, true, true]],
]

const TRADE_LABELS: Record<string, string> = {
  PLUMBER: 'Plumber',
  ELECTRICIAN: 'Electrician',
  CARPENTER: 'Carpenter',
  HVAC: 'HVAC technician',
  PAINTER: 'Painter',
  TILER: 'Tiler',
  ROOFER: 'Roofer',
  OTHER: 'Tradesperson',
}

function initials(name: string): string {
  return name.trim().split(/\s+/).slice(0, 2).map((p) => p[0]?.toUpperCase() ?? '').join('') || '?'
}

function formatDate(iso: string | null, timeZone: string): string | null {
  if (!iso) return null
  try {
    return new Intl.DateTimeFormat('en-AU', {
      timeZone,
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    }).format(new Date(iso))
  } catch {
    return iso.slice(0, 10)
  }
}

function formatDateTime(iso: string | null, timeZone: string): string | null {
  if (!iso) return null
  try {
    return new Intl.DateTimeFormat('en-AU', {
      timeZone,
      day: 'numeric',
      month: 'short',
      hour: 'numeric',
      minute: '2-digit',
    }).format(new Date(iso))
  } catch {
    return iso.slice(0, 16).replace('T', ' ')
  }
}

function licenceBadge(member: TeamMember, timeZone: string): { tone: StatusTone; label: string } {
  const exp = formatDate(member.licenceExpiresAt, timeZone)
  switch (member.licenceStatus) {
    case 'ok':
      return { tone: 'positive', label: exp ? `Verified · ends ${exp}` : 'Verified' }
    case 'expiring':
      return { tone: 'warning', label: exp ? `Expiring ${exp}` : 'Expiring within 60 days' }
    case 'blocked':
      return { tone: 'danger', label: member.expiredCount > 0 ? 'Expired · blocked from new jobs' : 'Pending verification · blocked' }
    default:
      return { tone: 'neutral', label: 'No licence on file' }
  }
}

function roleLabel(role: TeamMember['role']): string {
  if (role === 'owner') return 'Owner'
  if (role === 'manager') return 'Manager'
  return 'Tradie'
}

export function TeamDirectory() {
  const session = usePanelSession()
  const isOwner = session.role === 'owner'
  const [section, setSection] = useState<'people' | 'roles'>('people')
  const [invitePhone, setInvitePhone] = useState('')
  const [inviteName, setInviteName] = useState('')
  const [inviteRole, setInviteRole] = useState<TeamAssignableRole>('tradie')
  const [confirmInviteOpen, setConfirmInviteOpen] = useState(false)
  const [memberToRemove, setMemberToRemove] = useState<TeamMember | null>(null)
  const [memberRoleChange, setMemberRoleChange] = useState<{ member: TeamMember; nextRole: TeamAssignableRole } | null>(null)
  const [revealedJoinCode, setRevealedJoinCode] = useState<string | null>(null)
  const [copiedCode, setCopiedCode] = useState(false)
  const [statusNotice, setStatusNotice] = useState('')
  const [errorNotice, setErrorNotice] = useState('')
  const intentKey = useIntentKey()

  const teamQuery = useTeamDirectory()
  const createInvite = useCreateTeamInvite()
  const revokeInvite = useRevokeTeamInvite()
  const changeJoinCode = useChangeTeamJoinCode()
  const changeRole = useChangeTeamMemberRole()
  const removeMember = useRemoveTeamMember()

  if (teamQuery.isPending) {
    return <LoadingState label="Loading team directory" rows={5} />
  }

  if (teamQuery.isError) {
    return (
      <ErrorState
        message={teamQuery.error.message || 'Could not load team directory.'}
        onRetry={() => void teamQuery.refetch()}
      />
    )
  }

  const directory = teamQuery.data
  if (!directory) return null

  const tz = directory.timezone || session.timezone || 'Australia/Brisbane'
  const attentionMembers = directory.members.filter(
    (m) => m.licenceStatus === 'blocked' || m.licenceStatus === 'expiring',
  )

  function handleInviteSubmit(e: React.FormEvent) {
    e.preventDefault()
    setErrorNotice('')
    setStatusNotice('')
    if (!invitePhone.trim()) {
      setErrorNotice('Enter an Australian mobile number before sending an invite.')
      return
    }
    setConfirmInviteOpen(true)
  }

  function handleConfirmInvite() {
    const body = {
      phone: invitePhone.trim(),
      role: inviteRole,
      ...(inviteName.trim() ? { displayName: inviteName.trim() } : {}),
    }
    createInvite.mutate(
      { body, idempotencyKey: intentKey(body) },
      {
        onSuccess: (created) => {
          setConfirmInviteOpen(false)
          setInvitePhone('')
          setInviteName('')
          setErrorNotice('')
          setStatusNotice(
            `Invite created for ${created.displayName ?? `mobile ending ${created.phoneEnding ?? '****'}`} as ${created.role === 'manager' ? 'Manager' : 'Tradie'}. Valid for 7 days.`,
          )
        },
        onError: (err) => {
          setConfirmInviteOpen(false)
          setErrorNotice(err.message || 'Could not create team invite.')
        },
      },
    )
  }

  function handleRevokeInvite(inviteId: string) {
    setErrorNotice('')
    setStatusNotice('')
    revokeInvite.mutate(
      { inviteId, idempotencyKey: intentKey({ action: 'revoke-invite', inviteId }) },
      {
        onSuccess: () => setStatusNotice('Pending invite revoked.'),
        onError: (err) => setErrorNotice(err.message || 'Could not revoke invite.'),
      },
    )
  }

  function handleJoinCodeAction(action: 'rotate' | 'revoke') {
    setErrorNotice('')
    setStatusNotice('')
    setCopiedCode(false)
    changeJoinCode.mutate(
      { body: { action }, idempotencyKey: intentKey({ action, v: directory?.joinCode?.version ?? 0 }) },
      {
        onSuccess: (res) => {
          setRevealedJoinCode(res.code)
          setStatusNotice(
            res.active
              ? 'Generated a new 24-hour join code. Share it on site — requests still wait for your approval.'
              : 'Team join code disabled.',
          )
        },
        onError: (err) => setErrorNotice(err.message || 'Could not update join code.'),
      },
    )
  }

  async function handleCopyCode() {
    if (!revealedJoinCode) return
    try {
      await navigator.clipboard.writeText(revealedJoinCode)
      setCopiedCode(true)
    } catch {
      setCopiedCode(false)
    }
  }

  function handleConfirmRoleChange() {
    if (!memberRoleChange) return
    const { member, nextRole } = memberRoleChange
    setErrorNotice('')
    setStatusNotice('')
    changeRole.mutate(
      {
        memberProfileId: member.profileId,
        role: nextRole,
        idempotencyKey: intentKey({ action: 'role', profileId: member.profileId, nextRole }),
      },
      {
        onSuccess: () => {
          setMemberRoleChange(null)
          setStatusNotice(`Updated ${member.displayName}'s role to ${nextRole === 'manager' ? 'Manager' : 'Tradie'}.`)
        },
        onError: (err) => {
          setMemberRoleChange(null)
          setErrorNotice(err.message || 'Could not update role.')
        },
      },
    )
  }

  function handleConfirmRemove() {
    if (!memberToRemove) return
    const member = memberToRemove
    setErrorNotice('')
    setStatusNotice('')
    removeMember.mutate(
      {
        memberProfileId: member.profileId,
        idempotencyKey: intentKey({ action: 'remove', profileId: member.profileId }),
      },
      {
        onSuccess: (res) => {
          setMemberToRemove(null)
          const jobsSummary = res.unassignedCount > 0
            ? ` ${res.unassignedCount} open ${res.unassignedCount === 1 ? 'job moved' : 'jobs moved'} to Unassigned.`
            : ''
          const handover = res.handoverInProgressCount > 0
            ? ` ${res.handoverInProgressCount} in-progress ${res.handoverInProgressCount === 1 ? 'job needs' : 'jobs need'} urgent handover.`
            : ''
          setStatusNotice(`Removed ${member.displayName} and revoked their access.${jobsSummary}${handover}`)
        },
        onError: (err) => {
          setMemberToRemove(null)
          setErrorNotice(err.message || 'Could not remove team member.')
        },
      },
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <SegmentedControl
          label="Team sections"
          options={[...VIEW_OPTIONS]}
          value={section}
          onChange={(v) => setSection(v as 'people' | 'roles')}
        />
        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          <StatusBadge tone="neutral">
            {directory.seatLimit
              ? `${directory.activeCount} of ${directory.seatLimit} seats used`
              : `${directory.activeCount} active ${directory.activeCount === 1 ? 'member' : 'members'}`}
          </StatusBadge>
          {!isOwner && <StatusBadge tone="neutral">Manager view · Read only</StatusBadge>}
        </div>
      </div>

      <div aria-live="polite" className="space-y-2">
        {statusNotice && (
          <Alert className="border-primary/25 bg-primary-container text-primary-container-foreground">
            <ShieldCheck className="size-4" aria-hidden="true" />
            <AlertDescription className="font-medium text-primary-container-foreground">
              {statusNotice}
            </AlertDescription>
          </Alert>
        )}
        {errorNotice && (
          <Alert variant="destructive">
            <AlertTriangle className="size-4" aria-hidden="true" />
            <AlertTitle>Action could not be completed</AlertTitle>
            <AlertDescription>{errorNotice}</AlertDescription>
          </Alert>
        )}
      </div>

      {section === 'people' ? (
        <div className="space-y-6">
          {attentionMembers.length > 0 && (
            <Alert className="border-warning/25 bg-warning-container text-warning-container-foreground">
              <AlertTriangle className="size-4" aria-hidden="true" />
              <AlertDescription className="text-warning-container-foreground">
                <strong className="font-semibold">
                  {attentionMembers.length} {attentionMembers.length === 1 ? 'person needs' : 'people need'} licence attention.
                </strong>{' '}
                {attentionMembers.map((m) => m.displayName).join(', ')} — crew with missing or expired licences cannot be assigned to new jobs until updated.
              </AlertDescription>
            </Alert>
          )}

          {directory.members.length === 0 ? (
            <EmptyState
              title="No active crew profiles yet"
              message="Invite your first team member or generate an on-site join code to start scheduling crew."
            />
          ) : (
            <Card className="min-w-0">
              <CardHeader className="pb-3">
                <CardTitle className="text-base">Crew &amp; licence readiness</CardTitle>
                <CardDescription>
                  Each person manages and shares their own trade documents from the TradieKite app.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="overflow-x-auto rounded-lg border border-border">
                  <Table aria-label="Team members">
                    <TableHeader>
                      <TableRow>
                        <TableHead>Person</TableHead>
                        <TableHead>Role</TableHead>
                        <TableHead>Licences &amp; documents</TableHead>
                        <TableHead className="text-right">Jobs this week</TableHead>
                        {isOwner && <TableHead className="text-right">Actions</TableHead>}
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {directory.members.map((member) => {
                        const lic = licenceBadge(member, tz)
                        const nextRole: TeamAssignableRole = member.role === 'manager' ? 'tradie' : 'manager'
                        return (
                          <TableRow key={member.profileId}>
                            <TableCell>
                              <div className="flex items-center gap-3">
                                <Avatar className="size-9 shrink-0">
                                  <AvatarFallback className="bg-primary-container text-xs font-semibold text-primary">
                                    {initials(member.displayName)}
                                  </AvatarFallback>
                                </Avatar>
                                <div className="min-w-0">
                                  <p className="font-medium text-foreground">
                                    {member.displayName}
                                    {member.isSelf && (
                                      <span className="ml-1.5 text-xs font-normal text-muted-foreground">(You)</span>
                                    )}
                                  </p>
                                  <p className="text-xs text-muted-foreground">
                                    {member.tradeType ? (TRADE_LABELS[member.tradeType] ?? member.tradeType) : 'Team member'}
                                  </p>
                                </div>
                              </div>
                            </TableCell>
                            <TableCell className="whitespace-nowrap font-medium text-foreground">
                              {roleLabel(member.role)}
                            </TableCell>
                            <TableCell className="whitespace-normal">
                              <StatusBadge tone={lic.tone}>{lic.label}</StatusBadge>
                              {member.sharedDocCount > 0 && (
                                <span className="mt-1 block text-xs text-muted-foreground">
                                  {member.sharedDocCount} shared {member.sharedDocCount === 1 ? 'document' : 'documents'}
                                </span>
                              )}
                            </TableCell>
                            <TableCell className="text-right tabular-nums text-foreground">
                              {member.jobsThisWeek}
                              {member.inProgressJobsCount > 0 && (
                                <span className="mt-0.5 block text-xs text-muted-foreground">
                                  {member.inProgressJobsCount} in progress
                                </span>
                              )}
                            </TableCell>
                            {isOwner && (
                              <TableCell className="text-right">
                                {member.role !== 'owner' && !member.isSelf ? (
                                  <div className="inline-flex flex-wrap justify-end gap-2">
                                    <Button
                                      type="button"
                                      size="sm"
                                      variant="outline"
                                      className="min-h-11"
                                      aria-label={`Change ${member.displayName} to ${nextRole === 'manager' ? 'Manager' : 'Tradie'}`}
                                      onClick={() => setMemberRoleChange({ member, nextRole })}
                                    >
                                      Make {nextRole === 'manager' ? 'Manager' : 'Tradie'}
                                    </Button>
                                    <Button
                                      type="button"
                                      size="sm"
                                      variant="ghost"
                                      className="min-h-11 text-destructive hover:bg-destructive/10 hover:text-destructive"
                                      aria-label={`Remove ${member.displayName} from team`}
                                      onClick={() => setMemberToRemove(member)}
                                    >
                                      <UserMinus className="size-4" aria-hidden="true" />
                                      Remove
                                    </Button>
                                  </div>
                                ) : (
                                  <span className="text-xs text-muted-foreground">Protected</span>
                                )}
                              </TableCell>
                            )}
                          </TableRow>
                        )
                      })}
                    </TableBody>
                  </Table>
                </div>
              </CardContent>
            </Card>
          )}

          {isOwner && (
            <div className="grid items-start gap-6 lg:grid-cols-2">
              <Card className="min-w-0">
                <CardHeader className="pb-3">
                  <CardTitle className="flex items-center gap-2 text-base">
                    <UserPlus className="size-4 text-primary" aria-hidden="true" />
                    Invite a team member
                  </CardTitle>
                  <CardDescription>
                    Creates a single-use invitation valid for 7 days. The recipient must verify their mobile number before joining.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-5">
                  <form className="space-y-4" onSubmit={handleInviteSubmit}>
                    <TextField
                      label="Australian mobile number"
                      type="tel"
                      inputMode="tel"
                      placeholder="0412 345 678"
                      value={invitePhone}
                      onChange={(e) => setInvitePhone(e.target.value)}
                    />
                    <TextField
                      label="Name (optional)"
                      placeholder="Luke Kelly"
                      value={inviteName}
                      onChange={(e) => setInviteName(e.target.value)}
                    />
                    <div className="space-y-1.5">
                      <p className="text-sm font-medium text-foreground">Role</p>
                      <SegmentedControl
                        label="Invite role"
                        options={[...INVITE_ROLE_OPTIONS]}
                        value={inviteRole}
                        onChange={(v) => setInviteRole(v as TeamAssignableRole)}
                      />
                      <p className="text-xs text-muted-foreground">{ROLE_DESCRIPTIONS[inviteRole]}</p>
                    </div>
                    <Button type="submit" className="min-h-11 w-full" disabled={createInvite.isPending}>
                      {createInvite.isPending ? 'Creating invite…' : 'Send invite'}
                    </Button>
                  </form>

                  <div className="space-y-2.5 border-t border-border pt-4">
                    <h2 className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
                      Pending invites ({directory.invites.length})
                    </h2>
                    {directory.invites.length === 0 ? (
                      <p className="text-sm text-muted-foreground">No pending invitations.</p>
                    ) : (
                      <ul className="divide-y divide-border text-sm">
                        {directory.invites.map((inv) => (
                          <li key={inv.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0">
                            <div className="min-w-0">
                              <p className="font-medium text-foreground">
                                {inv.displayName ?? 'Pending member'}{' '}
                                <span className="font-normal tabular-nums text-muted-foreground">
                                  •••• {inv.phoneEnding ?? '****'}
                                </span>
                              </p>
                              <p className="text-xs text-muted-foreground">
                                {inv.role === 'manager' ? 'Manager' : 'Tradie'} · Expires {formatDate(inv.expiresAt, tz)}
                              </p>
                            </div>
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              className="min-h-11 text-destructive hover:bg-destructive/10 hover:text-destructive"
                              aria-label={`Revoke invite for ${inv.displayName ?? `ending ${inv.phoneEnding ?? '****'}`}`}
                              disabled={revokeInvite.isPending}
                              onClick={() => handleRevokeInvite(inv.id)}
                            >
                              Revoke
                            </Button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </CardContent>
              </Card>

              <Card className="min-w-0">
                <CardHeader className="pb-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <CardTitle className="flex items-center gap-2 text-base">
                      <KeyRound className="size-4 text-primary" aria-hidden="true" />
                      On-site 24-hour join code
                    </CardTitle>
                    <StatusBadge tone={directory.joinCode?.active ? 'positive' : 'neutral'}>
                      {directory.joinCode?.active ? 'Active' : 'Off'}
                    </StatusBadge>
                  </div>
                  <CardDescription>
                    For adding crew face-to-face. Anyone entering this code submits a request that still requires your approval.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  {revealedJoinCode ? (
                    <div className="rounded-lg border border-primary/25 bg-primary-container p-4">
                      <p className="text-xs font-medium text-primary-container-foreground uppercase tracking-wider">
                        One-time join code (shown once)
                      </p>
                      <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
                        <span className="font-mono text-2xl font-bold tracking-widest tabular-nums text-foreground">
                          {revealedJoinCode}
                        </span>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="min-h-11"
                          onClick={() => { void handleCopyCode() }}
                        >
                          <Copy className="size-4" aria-hidden="true" />
                          {copiedCode ? 'Copied' : 'Copy code'}
                        </Button>
                      </div>
                      {directory.joinCode?.expiresAt && (
                        <p className="mt-2 text-xs text-muted-foreground">
                          Expires {formatDateTime(directory.joinCode.expiresAt, tz)} ({tz})
                        </p>
                      )}
                    </div>
                  ) : (
                    <div className="rounded-lg border border-border bg-surface-container p-4 text-sm text-muted-foreground">
                      {directory.joinCode?.active ? (
                        <p>
                          An active join code (version {directory.joinCode.version}) expires{' '}
                          <strong className="font-medium text-foreground">
                            {formatDateTime(directory.joinCode.expiresAt, tz)}
                          </strong>
                          . Rotate to generate a new code if you need to read it aloud.
                        </p>
                      ) : (
                        <p>No active on-site join code. Generate one when adding a tradie in person.</p>
                      )}
                    </div>
                  )}

                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      variant={directory.joinCode?.active ? 'outline' : 'default'}
                      className="min-h-11"
                      disabled={changeJoinCode.isPending}
                      onClick={() => handleJoinCodeAction('rotate')}
                    >
                      <RefreshCw className="size-4" aria-hidden="true" />
                      {directory.joinCode?.active ? 'Rotate join code' : 'Generate 24-hour code'}
                    </Button>
                    {directory.joinCode?.active && (
                      <Button
                        type="button"
                        variant="ghost"
                        className="min-h-11 text-destructive hover:bg-destructive/10 hover:text-destructive"
                        disabled={changeJoinCode.isPending}
                        onClick={() => handleJoinCodeAction('revoke')}
                      >
                        Disable code
                      </Button>
                    )}
                  </div>

                  <p className="text-xs text-muted-foreground">
                    Join codes are hashed on the server, expire automatically after 24 hours, and can never be used as a sign-in factor.
                  </p>
                </CardContent>
              </Card>
            </div>
          )}
        </div>
      ) : (
        <Card className="min-w-0">
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Role permissions</CardTitle>
            <CardDescription>
              Access is enforced per organisation profile on the Core API and Business Panel server.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto rounded-lg border border-border">
              <Table className="w-full text-sm">
                <TableCaption className="sr-only">Permissions by role</TableCaption>
                <TableHeader>
                  <TableRow>
                    <TableHead scope="col">Capability</TableHead>
                    {MATRIX_ROLES.map((matrixRole) => (
                      <TableHead key={matrixRole} scope="col" className="w-24 text-center">
                        {matrixRole}
                      </TableHead>
                    ))}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {PERMISSION_MATRIX.map(([permission, allowedList]) => (
                    <TableRow key={permission}>
                      <TableCell className="whitespace-normal text-foreground">{permission}</TableCell>
                      {allowedList.map((allowed, index) => (
                        <TableCell key={MATRIX_ROLES[index]} className="w-24 text-center">
                          {allowed ? (
                            <span
                              className="inline-flex items-center justify-center"
                              role="img"
                              aria-label={`${MATRIX_ROLES[index]}: allowed`}
                            >
                              <Check className="size-4 text-primary" aria-hidden="true" />
                            </span>
                          ) : (
                            <span
                              className="inline-flex items-center justify-center"
                              role="img"
                              aria-label={`${MATRIX_ROLES[index]}: no access`}
                            >
                              <Minus className="size-4 text-muted-foreground/50" aria-hidden="true" />
                            </span>
                          )}
                        </TableCell>
                      ))}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      )}

      <ConfirmDialog
        open={confirmInviteOpen}
        title="Send team invitation?"
        confirmLabel="Create invite"
        pending={createInvite.isPending}
        onCancel={() => setConfirmInviteOpen(false)}
        onConfirm={handleConfirmInvite}
      >
        <p>
          Invite <strong>{inviteName.trim() || invitePhone.trim()}</strong> to join{' '}
          <strong>{directory.orgName}</strong> as{' '}
          <strong>{inviteRole === 'manager' ? 'Manager' : 'Tradie'}</strong>.
        </p>
        <p>The single-use link expires in 7 days and requires mobile number verification before access is granted.</p>
      </ConfirmDialog>

      <ConfirmDialog
        open={memberRoleChange !== null}
        title={`Change ${memberRoleChange?.member.displayName ?? 'member'} to ${memberRoleChange?.nextRole === 'manager' ? 'Manager' : 'Tradie'}?`}
        confirmLabel="Update role"
        pending={changeRole.isPending}
        onCancel={() => setMemberRoleChange(null)}
        onConfirm={handleConfirmRoleChange}
      >
        <p>
          {memberRoleChange?.nextRole === 'manager'
            ? 'Managers can open the Business Panel to run enquiries, schedule, quotes, and field receivables (no financial totals or team admin writes).'
            : 'Tradies can only access their own assigned jobs and documents in the mobile app and lose Business Panel access.'}
        </p>
      </ConfirmDialog>

      <ConfirmDialog
        open={memberToRemove !== null}
        title={`Remove ${memberToRemove?.displayName ?? 'member'} from ${directory.orgName}?`}
        confirmLabel="Remove from team"
        destructive
        pending={removeMember.isPending}
        onCancel={() => setMemberToRemove(null)}
        onConfirm={handleConfirmRemove}
      >
        <p>
          Access to <strong>{directory.orgName}</strong> and active sessions for this profile will be revoked immediately. Their personal account and any work in other organisations stay untouched.
        </p>
        {memberToRemove && memberToRemove.openJobsCount > 0 ? (
          <p>
            <strong>
              {memberToRemove.openJobsCount} open {memberToRemove.openJobsCount === 1 ? 'job' : 'jobs'}
            </strong>{' '}
            will move to Unassigned with appointment times preserved.
            {memberToRemove.inProgressJobsCount > 0 && (
              <>
                {' '}
                <strong>
                  {memberToRemove.inProgressJobsCount} {memberToRemove.inProgressJobsCount === 1 ? 'job is' : 'jobs are'} currently in progress and will need urgent handover.
                </strong>
              </>
            )}
          </p>
        ) : (
          <p>Completed jobs, invoices, and historical records are preserved.</p>
        )}
      </ConfirmDialog>
    </div>
  )
}
