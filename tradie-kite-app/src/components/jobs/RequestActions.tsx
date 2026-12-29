import React, { useCallback, useRef, useState } from 'react'
import { Alert, StyleSheet, View } from 'react-native'
import { Button } from '@tradiemate/ui-native'
import api from '../../services/apiService'

type Decision = 'ACCEPTED' | 'DECLINED'
type Props = {
  contextLabel?: string
  jobId: string
  onRefresh: () => Promise<void>
}

/** Keep pending decisions with the owning screen, even when a list row is unmounted. */
export function useRequestDecisions(onRefresh: Props['onRefresh']) {
  const sending = useRef(new Set<string>())
  const [pending, setPending] = useState(() => new Map<string, Decision>())

  const respond = useCallback(async (jobId: string, decision: Decision) => {
    if (sending.current.has(jobId)) return
    sending.current.add(jobId)
    setPending(previous => new Map(previous).set(jobId, decision))
    try {
      const response = await api.patch(`/jobs/${jobId}/request-decision`, { decision })
      if (response.data?.decision !== decision) throw new Error('Could not confirm this decision.')
    } catch (error) {
      const conflict = (error as { code?: string }).code === 'REQUEST_DECIDED'
      Alert.alert(
        conflict ? 'Already answered' : 'Could not confirm your response',
        conflict ? 'Another device already responded to this request.' : 'Check the latest status before trying again.',
      )
    }
    try {
      await onRefresh()
    } finally {
      sending.current.delete(jobId)
      setPending(previous => {
        const next = new Map(previous)
        next.delete(jobId)
        return next
      })
    }
  }, [onRefresh])

  return { pending, respond }
}

export function RequestActions({ jobId, onRefresh, contextLabel }: Props) {
  const { pending, respond } = useRequestDecisions(onRefresh)
  return (
    <RequestButtons jobId={jobId} contextLabel={contextLabel} pending={pending.get(jobId)} respond={respond} />
  )
}

export function RequestButtons({ jobId, contextLabel, pending, respond }: {
  jobId: string
  contextLabel?: string
  pending?: Decision
  respond: (jobId: string, decision: Decision) => Promise<void>
}) {
  return (
    <View style={styles.actions}>
      <Button
        label="Accept"
        wrapLabel={!!contextLabel}
        accessibilityLabel={contextLabel ? `Accept job request, ${contextLabel}` : 'Accept job request'}
        fullWidth={false}
        disabled={!!pending}
        loading={pending === 'ACCEPTED'}
        onPress={() => respond(jobId, 'ACCEPTED')}
      />
      <Button
        label="Decline"
        variant="secondary"
        wrapLabel={!!contextLabel}
        accessibilityLabel={contextLabel ? `Decline job request, ${contextLabel}` : 'Decline job request'}
        fullWidth={false}
        disabled={!!pending}
        loading={pending === 'DECLINED'}
        onPress={() => respond(jobId, 'DECLINED')}
      />
    </View>
  )
}

const styles = StyleSheet.create({
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
})
