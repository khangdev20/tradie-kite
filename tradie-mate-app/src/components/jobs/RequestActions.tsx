import React, { useRef, useState } from 'react'
import { Alert, StyleSheet, View } from 'react-native'
import { Button } from '@tradiemate/ui-native'
import api from '../../services/apiService'

type Decision = 'ACCEPTED' | 'DECLINED'
type Props = {
  contextLabel?: string
  jobId: string
  onRefresh: () => Promise<void>
}

export function RequestActions({ jobId, onRefresh, contextLabel }: Props) {
  const sending = useRef(false)
  const [pending, setPending] = useState<Decision | null>(null)

  async function respond(decision: Decision) {
    if (sending.current) return
    sending.current = true
    setPending(decision)
    try {
      const response = await api.patch(`/jobs/${jobId}/request-decision`, { decision })
      if (response.data?.decision !== decision) throw new Error('Could not confirm this decision.')
    } catch (error) {
      const conflict = (error as { code?: string }).code === 'REQUEST_DECIDED'
      Alert.alert(
        conflict ? 'Already answered' : 'Could not confirm your response',
        conflict ? 'Another device already responded to this request.' : 'Check the latest status before trying again.',
      )
    } finally {
      await onRefresh()
      sending.current = false
      setPending(null)
    }
  }

  return (
    <View style={styles.actions}>
      <Button
        label="Accept"
        wrapLabel={!!contextLabel}
        accessibilityLabel={contextLabel ? `Accept job request, ${contextLabel}` : 'Accept job request'}
        fullWidth={false}
        disabled={!!pending}
        loading={pending === 'ACCEPTED'}
        onPress={() => respond('ACCEPTED')}
      />
      <Button
        label="Decline"
        variant="secondary"
        wrapLabel={!!contextLabel}
        accessibilityLabel={contextLabel ? `Decline job request, ${contextLabel}` : 'Decline job request'}
        fullWidth={false}
        disabled={!!pending}
        loading={pending === 'DECLINED'}
        onPress={() => respond('DECLINED')}
      />
    </View>
  )
}

const styles = StyleSheet.create({
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
})
