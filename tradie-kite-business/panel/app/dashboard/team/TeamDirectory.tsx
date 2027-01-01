'use client'

import { useMemo, useState } from 'react'
import {
  AlertCircle,
  AlertTriangle,
  BadgeCheck,
  Briefcase,
  Calendar,
  Check,
  CheckCircle2,
  Copy,
  KeyRound,
  Minus,
  RefreshCw,
  Search,
  ShieldCheck,
  Table2,
  User,
  UserPlus,
} from 'lucide-react'
import { ConfirmDialog } from '../../../components/confirm'
import { useIntentKey } from '../../../components/form-dialog'
import { TextField } from '../../../components/form-controls'
import { SegmentedControl } from '../../../components/segmented-control'
import { EmptyState, ErrorState, LoadingState } from '../../../components/states'
import { Alert, AlertDescription, AlertTitle } from '../../../components/ui/alert'
import { Button } from '../../../components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '../../../components/ui/dialog'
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
import { cn } from '../../../lib/utils'
import { usePanelSession } from '../../panel-session'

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

const AVATAR_TONES = [
  'bg-primary-container text-primary-container-foreground',
  'bg-info-container text-info-container-foreground',
  'bg-warning-container text-warning-container-foreground',
]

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

function roleLabel(role: TeamMember['role']): string {
  if (role === 'owner') return 'Owner'
  if (role === 'manager') return 'Manager'
  return 'Tradie'
}

export function TeamDirectory() {
  const session = usePanelSession()
  const isOwner = session.role === 'owner'
  const [tab, setTab] = useState<'table' | 'invites' | 'roles'>('table')
  const [search, setSearch] = useState('')
  const [roleFilter, setRoleFilter] = useState<'all' | 'owner' | 'manager' | 'tradie'>('all')
  const [complianceFilter, setComplianceFilter] = useState<'all' | 'ok' | 'expiring' | 'blocked' | 'none_on_file'>('all')

  const [inviteOpen, setInviteOpen] = useState(false)
  const [joinCodeOpen, setJoinCodeOpen] = useState(false)
  const [invitePhone, setInvitePhone] = useState('')
  const [inviteName, setInviteName] = useState('')
  const [inviteRole, setInviteRole] = useState<TeamAssignableRole>('tradie')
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

  const directory = teamQuery.data

  const filteredMembers = useMemo(() => {
    const members = directory?.members ?? []
    const q = search.trim().toLowerCase()
    return members.filter((m) => {
      if (roleFilter !== 'all' && m.role !== roleFilter) return false
      if (complianceFilter !== 'all' && m.licenceStatus !== complianceFilter) return false
      if (q) {
        const trade = m.tradeType ? (TRADE_LABELS[m.tradeType] ?? m.tradeType) : ''
        if (!`${m.displayName} ${m.role} ${trade}`.toLowerCase().includes(q)) return false
      }
      return true
    })
  }, [complianceFilter, directory?.members, roleFilter, search])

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

  if (!directory) return null

  const tz = directory.timezone || session.timezone || 'Australia/Brisbane'
  const blockedCount = directory.members.filter((m) => m.licenceStatus === 'blocked').length
  const expiringCount = directory.members.filter((m) => m.licenceStatus === 'expiring').length

  function handleSubmitInvite(e: React.FormEvent) {
    e.preventDefault()
    setErrorNotice('')
    setStatusNotice('')
    if (!invitePhone.trim()) {
      setErrorNotice('Enter an Australian mobile number before sending an invite.')
      return
    }
    const body = {
      phone: invitePhone.trim(),
      role: inviteRole,
      ...(inviteName.trim() ? { displayName: inviteName.trim() } : {}),
    }
    createInvite.mutate(
      { body, idempotencyKey: intentKey(body) },
      {
        onSuccess: (created) => {
          setInviteOpen(false)
          setInvitePhone('')
          setInviteName('')
          setErrorNotice('')
          setStatusNotice(
            `Invite created for ${created.displayName ?? `mobile ending ${created.phoneEnding ?? '****'}`} as ${created.role === 'manager' ? 'Manager' : 'Tradie'}. Valid for 7 days.`,
          )
        },
        onError: (err) => {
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
    <div className="flex flex-col gap-5">
      {/* Page Title + Count Chip + Inline Join Code & Invite CTA (Stitch Airy SaaS) */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl leading-8 font-semibold tracking-[-0.02em] text-foreground">
              Team &amp; Licences
            </h1>
            <span className="inline-flex items-center justify-center rounded border border-border bg-surface-container px-2 py-0.5 text-xs font-medium text-muted-foreground tabular-nums">
              {directory.activeCount}
            </span>
            {directory.seatLimit && (
              <span className="text-xs text-muted-foreground tabular-nums">
                of {directory.seatLimit} seats
              </span>
            )}
            {!isOwner && (
              <span className="inline-flex items-center rounded-full border border-border bg-surface-subtle px-2.5 py-0.5 text-xs font-medium text-muted-foreground">
                Manager view · Read only
              </span>
            )}
          </div>
          <p className="text-[13px] leading-[18px] text-muted-foreground">
            Manage crew roles, 6-character mobile join codes, multi-org busy visibility, and trade licences.
          </p>
        </div>

        {isOwner && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setJoinCodeOpen(true)}
              className="inline-flex min-h-11 items-center gap-2 rounded-md border border-border bg-surface-subtle px-3 text-sm transition-colors duration-150 outline-none hover:bg-surface-container focus-visible:ring-[3px] focus-visible:ring-ring/25"
            >
              <span className="text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                Join code
              </span>
              <span className="font-mono text-sm font-semibold tracking-wider text-primary tabular-nums">
                {revealedJoinCode ?? (directory.joinCode?.active ? 'ACTIVE' : 'OFF')}
              </span>
            </button>
            <Button
              type="button"
              className="min-h-11 gap-1.5"
              onClick={() => {
                setErrorNotice('')
                setInviteOpen(true)
              }}
            >
              <UserPlus className="size-4" aria-hidden="true" />
              <span>Invite member</span>
            </Button>
          </div>
        )}
      </div>

      {/* Live Feedback Region */}
      <div aria-live="polite" className="space-y-2 empty:hidden">
        {statusNotice && (
          <Alert className="border-primary/25 bg-primary-container/60 text-primary-container-foreground">
            <ShieldCheck className="size-4" aria-hidden="true" />
            <AlertDescription className="font-medium text-primary-container-foreground">
              {statusNotice}
            </AlertDescription>
          </Alert>
        )}
        {errorNotice && !inviteOpen && (
          <Alert variant="destructive">
            <AlertTriangle className="size-4" aria-hidden="true" />
            <AlertTitle>Action could not be completed</AlertTitle>
            <AlertDescription>{errorNotice}</AlertDescription>
          </Alert>
        )}
      </div>

      {/* 2-Tier Compact Control Bar */}
      <div className="flex flex-col gap-3">
        {/* Tier 1: Flat View Tabs (Left) + Inline Search (Right) */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-2.5">
          <div role="tablist" aria-label="Team view" className="flex flex-wrap items-center gap-1">
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'table'}
              onClick={() => setTab('table')}
              className={cn(
                'inline-flex min-h-11 items-center gap-1.5 rounded-md px-3 text-sm transition-colors duration-150 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/25',
                tab === 'table'
                  ? 'bg-surface-container font-semibold text-foreground'
                  : 'font-medium text-muted-foreground hover:bg-surface-subtle hover:text-foreground',
              )}
            >
              <Table2 className={cn('size-4', tab === 'table' && 'text-primary')} aria-hidden="true" />
              <span>Table</span>
            </button>
            {isOwner && (
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'invites'}
                onClick={() => setTab('invites')}
                className={cn(
                  'inline-flex min-h-11 items-center gap-1.5 rounded-md px-3 text-sm transition-colors duration-150 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/25',
                  tab === 'invites'
                    ? 'bg-surface-container font-semibold text-foreground'
                    : 'font-medium text-muted-foreground hover:bg-surface-subtle hover:text-foreground',
                )}
              >
                <UserPlus className={cn('size-4', tab === 'invites' && 'text-primary')} aria-hidden="true" />
                <span>Pending invites</span>
                {directory.invites.length > 0 && (
                  <span className="rounded bg-background px-1.5 py-0.5 text-xs tabular-nums text-muted-foreground border border-border">
                    {directory.invites.length}
                  </span>
                )}
              </button>
            )}
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'roles'}
              onClick={() => setTab('roles')}
              className={cn(
                'inline-flex min-h-11 items-center gap-1.5 rounded-md px-3 text-sm transition-colors duration-150 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/25',
                tab === 'roles'
                  ? 'bg-surface-container font-semibold text-foreground'
                  : 'font-medium text-muted-foreground hover:bg-surface-subtle hover:text-foreground',
              )}
            >
              <ShieldCheck className={cn('size-4', tab === 'roles' && 'text-primary')} aria-hidden="true" />
              <span>Roles &amp; access</span>
            </button>
          </div>

          {tab === 'table' && (
            <div className="relative w-full sm:w-64">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <input
                type="search"
                aria-label="Search team members"
                placeholder="Search…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="min-h-11 w-full rounded-md border border-border bg-background pr-3 pl-9 text-sm text-foreground outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/25"
              />
            </div>
          )}
        </div>

        {/* Tier 2: Compact Filter Controls (Left) + Inline Status Pill (Right) */}
        {tab === 'table' && (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <label className="inline-flex min-h-11 items-center gap-2 rounded-md border border-border bg-background px-3 text-xs font-medium text-muted-foreground">
                <span>Role</span>
                <select
                  aria-label="Filter by role"
                  value={roleFilter}
                  onChange={(e) => setRoleFilter(e.target.value as typeof roleFilter)}
                  className="bg-transparent text-xs font-medium text-foreground outline-none"
                >
                  <option value="all">All</option>
                  <option value="owner">Owner</option>
                  <option value="manager">Manager</option>
                  <option value="tradie">Tradie</option>
                </select>
              </label>

              <label className="inline-flex min-h-11 items-center gap-2 rounded-md border border-border bg-background px-3 text-xs font-medium text-muted-foreground">
                <span>Compliance</span>
                <select
                  aria-label="Filter by compliance status"
                  value={complianceFilter}
                  onChange={(e) => setComplianceFilter(e.target.value as typeof complianceFilter)}
                  className="bg-transparent text-xs font-medium text-foreground outline-none"
                >
                  <option value="all">All</option>
                  <option value="ok">Valid</option>
                  <option value="expiring">Expiring soon</option>
                  <option value="blocked">Dispatch blocked</option>
                  <option value="none_on_file">None on file</option>
                </select>
              </label>
            </div>

            {blockedCount > 0 ? (
              <div className="inline-flex items-center gap-1.5 rounded-full bg-destructive-container px-3 py-1.5 text-xs font-medium text-destructive-container-foreground">
                <AlertTriangle className="size-3.5 shrink-0" aria-hidden="true" />
                <span>
                  {blockedCount} expired {blockedCount === 1 ? 'licence blocks' : 'licences block'} dispatch
                </span>
              </div>
            ) : expiringCount > 0 ? (
              <div className="inline-flex items-center gap-1.5 rounded-full bg-warning-container px-3 py-1.5 text-xs font-medium text-warning-container-foreground">
                <AlertTriangle className="size-3.5 shrink-0" aria-hidden="true" />
                <span>
                  {expiringCount} {expiringCount === 1 ? 'licence expires' : 'licences expire'} within 60 days
                </span>
              </div>
            ) : null}
          </div>
        )}
      </div>

      {/* Main Content Area — Flat Full-Bleed Hairline Tables Directly on #FFFFFF */}
      {tab === 'table' ? (
        filteredMembers.length === 0 ? (
          <EmptyState
            title={directory.members.length === 0 ? 'No active crew profiles yet' : 'No matching team members'}
            message={
              directory.members.length === 0
                ? 'Invite your first team member or generate an on-site join code to start scheduling crew.'
                : 'Adjust your search or role/compliance filters to see all active crew members.'
            }
          />
        ) : (
          <section aria-label="Team members table" className="overflow-x-auto border-y border-border">
            <Table aria-label="Team members">
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead scope="col">
                    <span className="inline-flex items-center gap-1.5">
                      <User className="size-3.5" aria-hidden="true" />
                      <span>Full name</span>
                    </span>
                  </TableHead>
                  <TableHead scope="col">
                    <span className="inline-flex items-center gap-1.5">
                      <BadgeCheck className="size-3.5" aria-hidden="true" />
                      <span>Role</span>
                    </span>
                  </TableHead>
                  <TableHead scope="col">
                    <span className="inline-flex items-center gap-1.5">
                      <ShieldCheck className="size-3.5" aria-hidden="true" />
                      <span>Status</span>
                    </span>
                  </TableHead>
                  <TableHead scope="col">
                    <span className="inline-flex items-center gap-1.5">
                      <Calendar className="size-3.5" aria-hidden="true" />
                      <span>Licence &amp; Expiry</span>
                    </span>
                  </TableHead>
                  <TableHead scope="col" className="text-right">
                    <span className="inline-flex items-center justify-end gap-1.5">
                      <Briefcase className="size-3.5" aria-hidden="true" />
                      <span>Jobs</span>
                    </span>
                  </TableHead>
                  {isOwner && (
                    <TableHead scope="col" className="text-right">
                      Actions
                    </TableHead>
                  )}
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredMembers.map((member, index) => {
                  const exp = formatDate(member.licenceExpiresAt, tz)
                  const nextRole: TeamAssignableRole = member.role === 'manager' ? 'tradie' : 'manager'
                  const avatarTone = AVATAR_TONES[index % AVATAR_TONES.length]!
                  return (
                    <TableRow key={member.profileId}>
                      <TableCell>
                        <div className="flex items-center gap-2.5">
                          <span
                            className={cn(
                              'flex size-8 shrink-0 items-center justify-center rounded-full text-xs font-semibold',
                              avatarTone,
                            )}
                            aria-hidden="true"
                          >
                            {initials(member.displayName)}
                          </span>
                          <div className="min-w-0">
                            <p className="font-semibold text-foreground">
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
                      <TableCell className="text-foreground">{roleLabel(member.role)}</TableCell>
                      <TableCell>
                        {member.licenceStatus === 'ok' ? (
                          <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-background px-2.5 py-1 text-xs font-medium text-primary">
                            <CheckCircle2 className="size-3.5" aria-hidden="true" />
                            <span>Valid</span>
                          </span>
                        ) : member.licenceStatus === 'expiring' ? (
                          <span className="inline-flex items-center gap-1.5 rounded-full border border-warning/30 bg-warning-container/40 px-2.5 py-1 text-xs font-medium text-warning">
                            <AlertTriangle className="size-3.5" aria-hidden="true" />
                            <span>Expiring soon</span>
                          </span>
                        ) : member.licenceStatus === 'blocked' ? (
                          <span className="inline-flex items-center gap-1.5 rounded-full border border-destructive/30 bg-destructive-container/40 px-2.5 py-1 text-xs font-medium text-destructive">
                            <AlertCircle className="size-3.5" aria-hidden="true" />
                            <span>Dispatch Blocked</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface-subtle px-2.5 py-1 text-xs font-medium text-muted-foreground">
                            <span>None on file</span>
                          </span>
                        )}
                      </TableCell>
                      <TableCell className="whitespace-normal">
                        {member.licenceStatus === 'blocked' ? (
                          <div className="text-xs leading-snug text-destructive">
                            <p className="font-medium">
                              {member.expiredCount > 0 ? 'Expired licence · Update required' : 'Pending verification'}
                            </p>
                            {exp && <p className="tabular-nums">Expired {exp}</p>}
                          </div>
                        ) : member.licenceStatus === 'expiring' ? (
                          <div className="text-xs leading-snug text-warning">
                            <p className="font-medium">
                              {member.sharedDocCount} shared {member.sharedDocCount === 1 ? 'document' : 'documents'}
                            </p>
                            {exp && <p className="tabular-nums">Expires {exp}</p>}
                          </div>
                        ) : (
                          <div className="text-xs leading-snug">
                            <p className="font-medium text-foreground">
                              {member.sharedDocCount > 0
                                ? `${member.sharedDocCount} shared ${member.sharedDocCount === 1 ? 'document' : 'documents'}`
                                : 'No shared documents'}
                            </p>
                            {exp && <p className="text-muted-foreground tabular-nums">Expires {exp}</p>}
                          </div>
                        )}
                      </TableCell>
                      <TableCell className="text-right tabular-nums text-foreground">
                        <span>{member.jobsThisWeek}</span>
                        {member.inProgressJobsCount > 0 && (
                          <span className="block text-xs text-muted-foreground">
                            {member.inProgressJobsCount} active
                          </span>
                        )}
                      </TableCell>
                      {isOwner && (
                        <TableCell className="text-right">
                          {member.role !== 'owner' && !member.isSelf ? (
                            <div className="inline-flex items-center justify-end gap-1">
                              <button
                                type="button"
                                aria-label={`Change ${member.displayName} to ${nextRole === 'manager' ? 'Manager' : 'Tradie'}`}
                                onClick={() => setMemberRoleChange({ member, nextRole })}
                                className="inline-flex min-h-11 items-center rounded-md px-2.5 text-xs font-medium text-primary transition-colors hover:bg-primary-container/60 hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/25 outline-none"
                              >
                                Make {nextRole === 'manager' ? 'Manager' : 'Tradie'}
                              </button>
                              <button
                                type="button"
                                aria-label={`Remove ${member.displayName} from team`}
                                onClick={() => setMemberToRemove(member)}
                                className="inline-flex min-h-11 items-center rounded-md px-2.5 text-xs font-medium text-destructive transition-colors hover:bg-destructive-container/60 hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/25 outline-none"
                              >
                                Remove
                              </button>
                            </div>
                          ) : (
                            <span className="px-2 text-xs text-muted-foreground">Protected</span>
                          )}
                        </TableCell>
                      )}
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          </section>
        )
      ) : tab === 'invites' && isOwner ? (
        directory.invites.length === 0 ? (
          <EmptyState
            title="No pending invitations"
            message="Use Invite member to send a single-use 7-day invitation link."
            action={
              <Button type="button" size="sm" onClick={() => setInviteOpen(true)}>
                Invite member
              </Button>
            }
          />
        ) : (
          <section aria-label="Pending invitations" className="overflow-x-auto border-y border-border">
            <Table aria-label="Pending invitations">
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead scope="col">Recipient</TableHead>
                  <TableHead scope="col">Mobile</TableHead>
                  <TableHead scope="col">Role</TableHead>
                  <TableHead scope="col">Expires</TableHead>
                  <TableHead scope="col" className="text-right">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {directory.invites.map((inv) => (
                  <TableRow key={inv.id}>
                    <TableCell className="font-medium text-foreground">
                      {inv.displayName ?? 'Pending member'}
                    </TableCell>
                    <TableCell className="tabular-nums text-muted-foreground">
                      •••• {inv.phoneEnding ?? '****'}
                    </TableCell>
                    <TableCell>{inv.role === 'manager' ? 'Manager' : 'Tradie'}</TableCell>
                    <TableCell className="tabular-nums text-muted-foreground">
                      {formatDate(inv.expiresAt, tz)}
                    </TableCell>
                    <TableCell className="text-right">
                      <button
                        type="button"
                        aria-label={`Revoke invite for ${inv.displayName ?? `ending ${inv.phoneEnding ?? '****'}`}`}
                        disabled={revokeInvite.isPending}
                        onClick={() => handleRevokeInvite(inv.id)}
                        className="inline-flex min-h-11 items-center rounded-md px-2.5 text-xs font-medium text-destructive transition-colors hover:bg-destructive-container/60 hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/25 outline-none"
                      >
                        Revoke
                      </button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </section>
        )
      ) : (
        <section aria-label="Role permissions" className="overflow-x-auto border-y border-border">
          <Table className="w-full text-sm">
            <TableCaption className="sr-only">Permissions by role</TableCaption>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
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
        </section>
      )}

      {/* Invite Member Dialog */}
      <Dialog open={inviteOpen} onOpenChange={setInviteOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Invite a team member</DialogTitle>
            <DialogDescription>
              Creates a single-use invitation valid for 7 days. The recipient must verify their mobile number before joining {directory.orgName}.
            </DialogDescription>
          </DialogHeader>

          <form className="space-y-4" onSubmit={handleSubmitInvite}>
            {errorNotice && (
              <Alert variant="destructive">
                <AlertDescription>{errorNotice}</AlertDescription>
              </Alert>
            )}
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
            <DialogFooter className="gap-2 pt-2">
              <Button type="button" variant="outline" className="min-h-11" onClick={() => setInviteOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" className="min-h-11" disabled={createInvite.isPending}>
                {createInvite.isPending ? 'Creating invite…' : 'Send invite'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* On-Site 24-Hour Join Code Dialog */}
      <Dialog open={joinCodeOpen} onOpenChange={setJoinCodeOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <KeyRound className="size-4 text-primary" aria-hidden="true" />
              On-site 24-hour join code
            </DialogTitle>
            <DialogDescription>
              For adding crew face-to-face. Anyone entering this code submits a request that still requires your approval.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            {revealedJoinCode ? (
              <div className="rounded-md border border-primary/25 bg-primary-container p-4">
                <p className="text-xs font-medium tracking-wider text-primary-container-foreground uppercase">
                  One-time join code (shown once)
                </p>
                <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
                  <span className="font-mono text-2xl font-bold tracking-widest text-foreground tabular-nums">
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
              <div className="rounded-md border border-border bg-surface-subtle p-4 text-sm text-muted-foreground">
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

            <p className="text-xs text-muted-foreground">
              Join codes are hashed on the server, expire automatically after 24 hours, and can never be used as a sign-in factor.
            </p>
          </div>

          <DialogFooter className="gap-2 pt-2">
            {directory.joinCode?.active && (
              <Button
                type="button"
                variant="ghost"
                className="min-h-11 text-destructive hover:bg-destructive-container/60 hover:text-destructive"
                disabled={changeJoinCode.isPending}
                onClick={() => handleJoinCodeAction('revoke')}
              >
                Disable code
              </Button>
            )}
            <Button
              type="button"
              className="min-h-11"
              disabled={changeJoinCode.isPending}
              onClick={() => handleJoinCodeAction('rotate')}
            >
              <RefreshCw className="size-4" aria-hidden="true" />
              {directory.joinCode?.active ? 'Rotate join code' : 'Generate 24-hour code'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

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
