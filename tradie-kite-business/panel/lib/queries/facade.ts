'use client'

import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useCallback } from 'react'
import type { ScheduleJobBody, PanelCustomerCreateBody, PanelInvoicePreviewBody, PanelJobCreateBody } from '@tradiemate/contracts/panel'
import {
  fetchPriceBook, changePriceBook, type PriceBookChange,
  createCustomer, createJob,
  createInvoice, fetchInvoiceJobs, fetchInvoiceJob, fetchInvoice, issueInvoice, previewInvoice, shareInvoice,
  type InvoiceActionInput, type CreateInvoiceInput,
  fetchCustomer, fetchCustomerJobs, fetchCustomers, fetchInvoices, fetchPaymentsSummary, remindInvoice, saveCustomerNotes,
} from '../api/facade'
import { usePanelSession } from '../../app/panel-session'
import { PanelApiError } from '../api'
import { scopedKey } from './keys'

// Offline writes must surface an error, never resume silently on reconnect.
const directWrite = { retry: false, networkMode: 'always' } as const

/**
 * Cursor list with "Load more" (ADR-0039, ADR-0042 D14). `items` is every loaded row.
 * Keys stay scoped by org + profile.
 */
function useCursorList<T>(
  key: readonly unknown[],
  fetchPage: (cursor?: string) => Promise<{ items: T[]; nextCursor: string | null }>,
  enabled = true,
) {
  const query = useInfiniteQuery({
    enabled,
    queryKey: key,
    queryFn: ({ pageParam }) => fetchPage(pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  })
  const items = query.data?.pages.flatMap((page) => page.items) ?? []
  return { ...query, items }
}

/** `owing` adds the server-side "Owing" filter (ADR-0042 B2); it is part of the query key so paging stays correct. */
export function useCustomers(owing = false, q = '') {
  const { orgId, profileId } = usePanelSession()
  const search = q.trim()
  return useCursorList(
    scopedKey(orgId, profileId, 'customers', owing ? 'owing' : 'all', search),
    (cursor) => fetchCustomers(profileId, cursor, owing, search),
  )
}

/** A customer's job + invoice history (ADR-0042 B1). */
export function useCustomerJobs(id: string | undefined) {
  const { orgId, profileId } = usePanelSession()
  return useCursorList(
    scopedKey(orgId, profileId, 'customer-jobs', id ?? 'none'),
    (cursor) => fetchCustomerJobs(profileId, id as string, cursor),
    !!id,
  )
}

export function useCustomer(id: string | undefined) {
  const { orgId, profileId } = usePanelSession()
  return useQuery({
    queryKey: scopedKey(orgId, profileId, 'customer', id ?? 'none'),
    queryFn: () => fetchCustomer(profileId, id as string),
    enabled: !!id,
  })
}

// Refetch active views on success and after an uncertain response. Only the
// user can decide to submit the same intent again with its original key.
export function useCreateCustomer() {
  const qc = useQueryClient()
  const { orgId, profileId } = usePanelSession()
  return useMutation({
    ...directWrite,
    mutationFn: ({ body, idempotencyKey }: { body: PanelCustomerCreateBody; idempotencyKey: string }) =>
      createCustomer(body, profileId, idempotencyKey),
    onSettled: () => qc.invalidateQueries({ queryKey: scopedKey(orgId, profileId, 'customers') }),
  })
}

export function useCreateJob() {
  const qc = useQueryClient()
  const { orgId, profileId } = usePanelSession()
  return useMutation({
    ...directWrite,
    mutationFn: ({ body, idempotencyKey }: { body: PanelJobCreateBody; idempotencyKey: string }) =>
      createJob(body, profileId, idempotencyKey),
    onSettled: (result, _error, vars) => {
      const id = result?.customerId ?? vars.body.customerId
      const refresh = (resource: string, ...parts: string[]) =>
        qc.invalidateQueries({ queryKey: scopedKey(orgId, profileId, resource, ...parts) })
      return Promise.all([
        refresh('customers'), refresh('overview'), refresh('schedule'),
        ...(id ? [refresh('customer', id), refresh('customer-jobs', id)] : []),
      ])
    },
  })
}

export function usePaymentsSummary() {
  const { orgId, profileId, role } = usePanelSession()
  return useQuery({
    queryKey: scopedKey(orgId, profileId, 'payments-summary'),
    queryFn: () => fetchPaymentsSummary(profileId), enabled: role === 'owner',
  })
}

export function useInvoices() {
  const { orgId, profileId, role } = usePanelSession()
  return useCursorList(scopedKey(orgId, profileId, 'invoices'), cursor => fetchInvoices(profileId, cursor), role === 'owner')
}

export function useInvoiceJobs(q = '') {
  const { orgId, profileId, role } = usePanelSession()
  const search = q.trim()
  return useCursorList(scopedKey(orgId, profileId, 'invoice-jobs', search),
    cursor => fetchInvoiceJobs(profileId, cursor, search), role === 'owner')
}

export function useInvoiceJob(id: string | undefined) {
  const { orgId, profileId, role } = usePanelSession()
  return useQuery({
    queryKey: scopedKey(orgId, profileId, 'invoice-job', id ?? 'none'),
    queryFn: () => fetchInvoiceJob(profileId, id as string),
    enabled: role === 'owner' && !!id, staleTime: 0,
  })
}

export function useInvoice(id: string | undefined) {
  const { orgId, profileId, role } = usePanelSession()
  return useQuery({
    queryKey: scopedKey(orgId, profileId, 'invoice', id ?? 'none'),
    queryFn: () => fetchInvoice(profileId, id as string),
    enabled: role === 'owner' && !!id, staleTime: 0,
  })
}

function useRefreshInvoices() {
  const qc = useQueryClient()
  const { orgId, profileId } = usePanelSession()
  return useCallback(() => Promise.all([
    'invoices', 'invoice', 'invoice-jobs', 'invoice-job', 'payments-summary', 'receivables',
    'overview', 'reports', 'customer', 'customers', 'customer-jobs',
  ].map(resource => qc.invalidateQueries({ queryKey: scopedKey(orgId, profileId, resource) }))), [qc, orgId, profileId])
}

export function usePreviewInvoice() {
  const { profileId } = usePanelSession()
  const refresh = useRefreshInvoices()
  return useMutation({
    ...directWrite,
    mutationFn: (body: PanelInvoicePreviewBody) => previewInvoice(profileId, body),
    onError: error => error instanceof PanelApiError && error.status === 409 ? refresh() : undefined,
  })
}

export function useCreateInvoice() {
  const { profileId } = usePanelSession()
  const refresh = useRefreshInvoices()
  return useMutation({
    ...directWrite,
    mutationFn: (input: CreateInvoiceInput) => createInvoice(profileId, input),
    onSettled: refresh,
  })
}

export function useIssueInvoice() {
  const { profileId } = usePanelSession()
  const refresh = useRefreshInvoices()
  return useMutation({
    ...directWrite,
    mutationFn: (input: InvoiceActionInput) => issueInvoice(profileId, input),
    onSettled: refresh,
  })
}

// A private link belongs only to the calling dialog, outside the mutation cache.
export function useShareInvoice() {
  const { profileId } = usePanelSession()
  const refresh = useRefreshInvoices()
  return useCallback(async (input: InvoiceActionInput) => {
    try {
      return await shareInvoice(profileId, input)
    } finally {
      await refresh()
    }
  }, [profileId, refresh])
}

export function useSaveCustomerNotes() {
  const qc = useQueryClient()
  const { orgId, profileId } = usePanelSession()
  return useMutation({
    ...directWrite,
    mutationFn: (vars: { id: string; notes: string; idempotencyKey: string }) =>
      saveCustomerNotes(vars.id, vars.notes, profileId, vars.idempotencyKey),
    onSuccess: (_d, vars) => {
      qc.invalidateQueries({ queryKey: scopedKey(orgId, profileId, 'customer', vars.id) })
      qc.invalidateQueries({ queryKey: scopedKey(orgId, profileId, 'customers') })
    },
  })
}

export function useRemindInvoice() {
  const { profileId } = usePanelSession()
  const refresh = useRefreshInvoices()
  return useMutation({
    ...directWrite,
    mutationFn: (input: InvoiceActionInput) => remindInvoice(profileId, input),
    onSettled: refresh,
  })
}
// —— Wave 2/3 ——
import {
  fetchOverview, fetchReports, fetchInsightsProfitability, fetchInsightsSuburbs, fetchLatestDigest,
  fetchOrgSettings, updateOrgSettings, fetchOrgActivity,
  fetchTeamDirectory, createTeamInvite, revokeTeamInvite, changeTeamJoinCode, changeTeamMemberRole, removeTeamMember,
  fetchQuotes, fetchQuotesSummary, fetchReviews, fetchReviewsSummary,
  fetchQuote, saveQuote, shareQuote, markQuoteSent, type SaveQuoteInput, type ShareQuoteInput,
  fetchSchedule, scheduleJob, nudgeQuotes, replyToReview, assignJob, type InsightsPeriod, type OrgSettingsUpdate,
  type TeamAssignableRole, type TeamCreateInviteBody, type TeamJoinCodeActionBody,
} from '../api/facade'

export function useOverview() {
  const { orgId, profileId } = usePanelSession()
  return useQuery({ queryKey: scopedKey(orgId, profileId, 'overview'), queryFn: () => fetchOverview(profileId) })
}
export function useReports(period: string) {
  const { orgId, profileId, role } = usePanelSession()
  return useQuery({
    queryKey: scopedKey(orgId, profileId, 'reports', period),
    queryFn: () => fetchReports(profileId, period), enabled: role === 'owner',
  })
}
export function useInsightsProfitability(period: InsightsPeriod) {
  const { orgId, profileId, role } = usePanelSession()
  return useQuery({
    queryKey: scopedKey(orgId, profileId, 'insights-profitability', period),
    queryFn: () => fetchInsightsProfitability(profileId, period),
    enabled: role === 'owner',
  })
}
export function useInsightsSuburbs(period: InsightsPeriod) {
  const { orgId, profileId, role } = usePanelSession()
  return useQuery({
    queryKey: scopedKey(orgId, profileId, 'insights-suburbs', period),
    queryFn: () => fetchInsightsSuburbs(profileId, period),
    enabled: role === 'owner',
  })
}
export function useLatestDigest() {
  const { orgId, profileId, role } = usePanelSession()
  return useQuery({
    queryKey: scopedKey(orgId, profileId, 'digest-latest'),
    queryFn: () => fetchLatestDigest(profileId),
    enabled: role === 'owner',
  })
}
export function useOrgSettings() {
  const { orgId, profileId, role } = usePanelSession()
  return useQuery({
    queryKey: scopedKey(orgId, profileId, 'org-settings'),
    queryFn: () => fetchOrgSettings(profileId),
    enabled: role === 'owner',
  })
}
export function useUpdateOrgSettings() {
  const qc = useQueryClient()
  const { orgId, profileId } = usePanelSession()
  return useMutation({
    ...directWrite,
    mutationFn: (vars: { body: OrgSettingsUpdate; idempotencyKey: string }) =>
      updateOrgSettings(profileId, vars.body, vars.idempotencyKey),
    onSuccess: (updated) => {
      qc.setQueryData(scopedKey(orgId, profileId, 'org-settings'), updated)
      void qc.invalidateQueries({ queryKey: scopedKey(orgId, profileId, 'org-activity') })
    },
  })
}
export function useOrgActivity() {
  const { orgId, profileId, role } = usePanelSession()
  const query = useInfiniteQuery({
    queryKey: scopedKey(orgId, profileId, 'org-activity'),
    queryFn: ({ pageParam }) => fetchOrgActivity(profileId, pageParam, 25),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
    enabled: role === 'owner',
  })
  return {
    ...query,
    items: query.data?.pages.flatMap((page) => page.items) ?? [],
    retentionMonths: query.data?.pages[0]?.retentionMonths ?? 12,
    timezone: query.data?.pages[0]?.timezone ?? null,
    windowFrom: query.data?.pages[0]?.windowFrom ?? null,
  }
}
export function useTeamDirectory() {
  const { orgId, profileId } = usePanelSession()
  return useQuery({
    queryKey: scopedKey(orgId, profileId, 'team'),
    queryFn: () => fetchTeamDirectory(profileId),
  })
}
function useRefreshTeam() {
  const qc = useQueryClient()
  const { orgId, profileId } = usePanelSession()
  return () => Promise.all([
    qc.invalidateQueries({ queryKey: scopedKey(orgId, profileId, 'team') }),
    qc.invalidateQueries({ queryKey: scopedKey(orgId, profileId, 'schedule') }),
    qc.invalidateQueries({ queryKey: scopedKey(orgId, profileId, 'org-activity') }),
  ])
}
export function useCreateTeamInvite() {
  const { profileId } = usePanelSession()
  const refresh = useRefreshTeam()
  return useMutation({
    ...directWrite,
    mutationFn: (vars: { body: TeamCreateInviteBody; idempotencyKey: string }) =>
      createTeamInvite(profileId, vars.body, vars.idempotencyKey),
    onSettled: refresh,
  })
}
export function useRevokeTeamInvite() {
  const { profileId } = usePanelSession()
  const refresh = useRefreshTeam()
  return useMutation({
    ...directWrite,
    mutationFn: (vars: { inviteId: string; idempotencyKey: string }) =>
      revokeTeamInvite(profileId, vars.inviteId, vars.idempotencyKey),
    onSettled: refresh,
  })
}
export function useChangeTeamJoinCode() {
  const { profileId } = usePanelSession()
  const refresh = useRefreshTeam()
  return useMutation({
    ...directWrite,
    mutationFn: (vars: { body: TeamJoinCodeActionBody; idempotencyKey: string }) =>
      changeTeamJoinCode(profileId, vars.body, vars.idempotencyKey),
    onSettled: refresh,
  })
}
export function useChangeTeamMemberRole() {
  const { profileId } = usePanelSession()
  const refresh = useRefreshTeam()
  return useMutation({
    ...directWrite,
    mutationFn: (vars: { memberProfileId: string; role: TeamAssignableRole; idempotencyKey: string }) =>
      changeTeamMemberRole(profileId, vars.memberProfileId, vars.role, vars.idempotencyKey),
    onSettled: refresh,
  })
}
export function useRemoveTeamMember() {
  const { profileId } = usePanelSession()
  const refresh = useRefreshTeam()
  return useMutation({
    ...directWrite,
    mutationFn: (vars: { memberProfileId: string; idempotencyKey: string }) =>
      removeTeamMember(profileId, vars.memberProfileId, vars.idempotencyKey),
    onSettled: refresh,
  })
}
export function usePriceBook(search: string) {
  const { orgId, profileId } = usePanelSession()
  const query = useInfiniteQuery({
    queryKey: scopedKey(orgId, profileId, 'price-book', search),
    queryFn: ({ pageParam }) => fetchPriceBook(profileId, search, pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: last => last.nextCursor ?? undefined,
    staleTime: 0,
  })
  return { ...query, items: query.data?.pages.flatMap(page => page.items) ?? [],
    gstRegistered: query.data?.pages[0].gstRegistered }
}

export function useChangePriceBook() {
  const { orgId, profileId } = usePanelSession()
  const qc = useQueryClient()
  return useMutation({
    ...directWrite,
    mutationFn: ({ change, key }: { change: PriceBookChange; key: string }) => changePriceBook(profileId, change, key),
    onSettled: () => qc.invalidateQueries({ queryKey: scopedKey(orgId, profileId, 'price-book') }),
  })
}

export function useQuotesSummary() {
  const { orgId, profileId } = usePanelSession()
  return useQuery({ queryKey: scopedKey(orgId, profileId, 'quotes-summary'), queryFn: () => fetchQuotesSummary(profileId) })
}
export function useQuotes(state?: 'draft') {
  const { orgId, profileId } = usePanelSession()
  return useCursorList(scopedKey(orgId, profileId, 'quotes', state ?? 'board'),
    cursor => fetchQuotes(profileId, cursor, state))
}
export function useQuote(id: string | undefined) {
  const { orgId, profileId } = usePanelSession()
  return useQuery({
    queryKey: scopedKey(orgId, profileId, 'quote', id ?? 'none'),
    queryFn: () => fetchQuote(profileId, id as string),
    enabled: !!id,
    staleTime: 0,
  })
}
function useRefreshQuotes() {
  const qc = useQueryClient()
  const { orgId, profileId } = usePanelSession()
  return useCallback((id?: string) => {
    const refresh = (resource: string, ...parts: string[]) =>
      qc.invalidateQueries({ queryKey: scopedKey(orgId, profileId, resource, ...parts) })
    return Promise.all([
      refresh('quotes'), refresh('quotes-summary'), refresh('overview'), refresh('enquiries'), refresh('enquiry'), ...(id ? [refresh('quote', id)] : []),
    ])
  }, [qc, orgId, profileId])
}
export function useSaveQuote() {
  const { profileId } = usePanelSession()
  const refresh = useRefreshQuotes()
  return useMutation({
    ...directWrite,
    mutationFn: (input: SaveQuoteInput) => saveQuote(profileId, input),
    // A conflicting edit stays on screen until the user explicitly reloads.
    onSettled: (saved, error, input) =>
      error instanceof PanelApiError && error.status === 409 ? undefined : refresh(saved?.id ?? input.id),
  })
}
// No React Query mutation for this one-shot response. The link only lives in
// the calling dialog, never in cached mutation data or the quote details.
export function useShareQuote() {
  const { profileId } = usePanelSession()
  const refresh = useRefreshQuotes()
  return useCallback(async (input: ShareQuoteInput) => {
    try {
      return await shareQuote(profileId, input)
    } finally {
      await refresh(input.id)
    }
  }, [profileId, refresh])
}
export function useMarkQuoteSent() {
  const { profileId } = usePanelSession()
  const refresh = useRefreshQuotes()
  return useMutation({
    ...directWrite,
    mutationFn: (input: ShareQuoteInput & { autoNudgeEnabled?: boolean }) => markQuoteSent(profileId, input),
    onSettled: (_, __, input) => refresh(input.id),
  })
}
export function useReviewsSummary() {
  const { orgId, profileId } = usePanelSession()
  return useQuery({ queryKey: scopedKey(orgId, profileId, 'reviews-summary'), queryFn: () => fetchReviewsSummary(profileId) })
}
/** `profileId` filters reviews to one tradie server-side (ADR-0042 B1); it is part of the query key. */
export function useReviews(profileId?: string) {
  const { orgId, profileId: pid } = usePanelSession()
  return useCursorList(scopedKey(orgId, pid, 'reviews', profileId ?? 'all'), (cursor) => fetchReviews(pid, cursor, profileId))
}
export function useSchedule(from: string, to: string) {
  const { orgId, profileId } = usePanelSession()
  return useQuery({ queryKey: scopedKey(orgId, profileId, 'schedule', from, to), queryFn: () => fetchSchedule(profileId, from, to) })
}
export function useNudgeQuotes() {
  const { profileId } = usePanelSession()
  const refresh = useRefreshQuotes()
  return useMutation({
    ...directWrite,
    mutationFn: (vars: { nudgeRevision: string; quoteIds: string[]; idempotencyKey: string }) =>
      nudgeQuotes(profileId, vars.nudgeRevision, vars.quoteIds, vars.idempotencyKey),
    onSettled: () => refresh(),
  })
}
export function useReplyToReview() {
  const qc = useQueryClient()
  const { orgId, profileId } = usePanelSession()
  return useMutation({
    ...directWrite,
    mutationFn: (vars: { id: string; reply: string; idempotencyKey: string }) => replyToReview(vars.id, vars.reply, profileId, vars.idempotencyKey),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: scopedKey(orgId, profileId, 'reviews') })
      qc.invalidateQueries({ queryKey: scopedKey(orgId, profileId, 'reviews-summary') })
    },
  })
}
function useRefreshSchedule() {
  const qc = useQueryClient()
  const { orgId, profileId } = usePanelSession()
  return () => Promise.all(['schedule', 'overview', 'customer-jobs', 'enquiry', 'enquiries', 'quote'].map(resource =>
    qc.invalidateQueries({ queryKey: scopedKey(orgId, profileId, resource) })))
}

export function useScheduleJob() {
  const refresh = useRefreshSchedule()
  const { profileId } = usePanelSession()
  return useMutation({
    ...directWrite,
    mutationFn: (vars: { jobId: string; body: ScheduleJobBody; idempotencyKey: string }) =>
      scheduleJob(vars.jobId, vars.body, profileId, vars.idempotencyKey),
    onSettled: refresh,
  })
}

export function useAssignJob() {
  const refresh = useRefreshSchedule()
  const { profileId } = usePanelSession()
  return useMutation({
    ...directWrite,
    mutationFn: (vars: { jobId: string; body: Parameters<typeof assignJob>[1]; idempotencyKey: string }) =>
      assignJob(vars.jobId, vars.body, profileId, vars.idempotencyKey),
    onSettled: refresh,
  })
}
