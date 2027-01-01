'use client'

import type { EnquiryQuoteBody } from '@tradiemate/contracts/panel'
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  acceptEnquiry,
  closeEnquiry,
  createEnquiry,
  fetchEnquiries,
  fetchEnquiry,
  fetchIntakeLink,
  fetchTemplates,
  fetchTraffic,
  quoteEnquiry,
  replyEnquiry,
  revokeIntakeLink,
  rotateIntakeLink,
  type CreateEnquiryBody,
  type EnquiryAcceptBody,
  type EnquiryListItem,
} from '../api/website'
import { usePanelSession } from '../../app/panel-session'
import { scopedKey } from './keys'

/** Enquiries list with "Load more" (ADR-0042 B3 / ADR-0173). `status` filters server-side. */
export function useEnquiries(status?: string) {
  const { orgId, profileId } = usePanelSession()
  const query = useInfiniteQuery({
    queryKey: scopedKey(orgId, profileId, 'enquiries', status ?? 'all'),
    queryFn: ({ pageParam }) => fetchEnquiries(pageParam, status),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  })
  const items: EnquiryListItem[] = query.data?.pages.flatMap((page) => page.items) ?? []
  return { ...query, items }
}

export function useEnquiry(id: string | undefined) {
  const { orgId, profileId } = usePanelSession()
  return useQuery({
    queryKey: scopedKey(orgId, profileId, 'enquiry', id ?? 'none'),
    queryFn: () => fetchEnquiry(id as string),
    enabled: !!id,
  })
}

export function useCreateEnquiry() {
  const { orgId, profileId } = usePanelSession()
  const client = useQueryClient()
  return useMutation({
    mutationFn: (input: { body: CreateEnquiryBody; key: string }) => createEnquiry(input.body, profileId, input.key),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: scopedKey(orgId, profileId, 'enquiries') })
      void client.invalidateQueries({ queryKey: scopedKey(orgId, profileId, 'overview') })
    },
  })
}

export function useReplyEnquiry() {
  const { orgId, profileId } = usePanelSession()
  const client = useQueryClient()
  return useMutation({
    mutationFn: (input: { id: string; text: string; key: string }) =>
      replyEnquiry(input.id, input.text, profileId, input.key),
    onSuccess: (_data, { id }) => {
      void client.invalidateQueries({ queryKey: scopedKey(orgId, profileId, 'enquiry', id) })
      void client.invalidateQueries({ queryKey: scopedKey(orgId, profileId, 'enquiries') })
      void client.invalidateQueries({ queryKey: scopedKey(orgId, profileId, 'overview') })
    },
  })
}

export function useAcceptEnquiry() {
  const { orgId, profileId } = usePanelSession()
  const client = useQueryClient()
  return useMutation({
    mutationFn: (input: { id: string; key: string; opts?: EnquiryAcceptBody }) =>
      acceptEnquiry(input.id, profileId, input.key, input.opts),
    onSuccess: ({ customerId }, { id }) => {
      void client.invalidateQueries({ queryKey: scopedKey(orgId, profileId, 'customers') })
      void client.invalidateQueries({ queryKey: scopedKey(orgId, profileId, 'customer', customerId) })
      void client.invalidateQueries({ queryKey: scopedKey(orgId, profileId, 'customer-jobs', customerId) })
      void client.invalidateQueries({ queryKey: scopedKey(orgId, profileId, 'overview') })
      void client.invalidateQueries({ queryKey: scopedKey(orgId, profileId, 'enquiry', id) })
      void client.invalidateQueries({ queryKey: scopedKey(orgId, profileId, 'enquiries') })
      for (const resource of ['schedule', 'quotes', 'quote']) {
        void client.invalidateQueries({ queryKey: scopedKey(orgId, profileId, resource) })
      }
    },
  })
}

export function useQuoteEnquiry() {
  const { orgId, profileId } = usePanelSession()
  const client = useQueryClient()
  return useMutation({
    mutationFn: (input: { id: string; key: string; body: EnquiryQuoteBody }) => quoteEnquiry(input.id, profileId, input.key, input.body),
    onSuccess: (_data, { id }) => {
      void client.invalidateQueries({ queryKey: scopedKey(orgId, profileId, 'enquiry', id) })
      void client.invalidateQueries({ queryKey: scopedKey(orgId, profileId, 'enquiries') })
      void client.invalidateQueries({ queryKey: scopedKey(orgId, profileId, 'customers') })
      void client.invalidateQueries({ queryKey: scopedKey(orgId, profileId, 'quotes') })
      void client.invalidateQueries({ queryKey: scopedKey(orgId, profileId, 'overview') })
    },
  })
}

export function useCloseEnquiry() {
  const { orgId, profileId } = usePanelSession()
  const client = useQueryClient()
  return useMutation({
    mutationFn: (input: { id: string; reason: 'no_reply' | 'spam' | 'lost' | 'not_interested' | 'duplicate' | 'other' }) =>
      closeEnquiry(input.id, input.reason, profileId),
    onSuccess: (_data, { id }) => {
      void client.invalidateQueries({ queryKey: scopedKey(orgId, profileId, 'enquiry', id) })
      void client.invalidateQueries({ queryKey: scopedKey(orgId, profileId, 'enquiries') })
      void client.invalidateQueries({ queryKey: scopedKey(orgId, profileId, 'overview') })
    },
  })
}

export function useIntakeLink(enabled: boolean) {
  const { orgId, profileId } = usePanelSession()
  return useQuery({
    queryKey: scopedKey(orgId, profileId, 'intake-link'),
    queryFn: () => fetchIntakeLink(),
    enabled,
  })
}

export function useRotateIntakeLink() {
  const { orgId, profileId } = usePanelSession()
  const client = useQueryClient()
  return useMutation({
    mutationFn: (key: string) => rotateIntakeLink(profileId, key),
    onSuccess: (data) => {
      client.setQueryData(scopedKey(orgId, profileId, 'intake-link'), data)
    },
  })
}

export function useRevokeIntakeLink() {
  const { orgId, profileId } = usePanelSession()
  const client = useQueryClient()
  return useMutation({
    mutationFn: (key: string) => revokeIntakeLink(profileId, key),
    onSuccess: (data) => {
      client.setQueryData(scopedKey(orgId, profileId, 'intake-link'), data)
    },
  })
}

export function useTraffic(range: '7d' | '30d' | '12m') {
  const { orgId, profileId } = usePanelSession()
  return useQuery({ queryKey: scopedKey(orgId, profileId, 'traffic', range), queryFn: () => fetchTraffic(range) })
}

export function useTemplates() {
  const { orgId, profileId } = usePanelSession()
  return useQuery({ queryKey: scopedKey(orgId, profileId, 'templates'), queryFn: fetchTemplates })
}
