import React from 'react'
import { ScrollView } from 'react-native'
import ReactTestRenderer, { act } from 'react-test-renderer'
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context'
import { Button } from '@tradiemate/ui-native'
import App from '../../src/app/App'
import { RootNavigator } from '../../src/app/navigation/RootNavigator'
import { useOfflineQueueStore } from '../../src/hooks/useOfflineQueue'
import { AuthMessage } from '../../src/screens/auth/AuthMessage'
import { useAuthStore } from '../../src/store/auth.store'

jest.mock('@sentry/react-native', () => ({ wrap: (app: React.ComponentType) => app }))
jest.mock('../../src/app/navigation/RootNavigator', () => ({ RootNavigator: () => null }))

const initialAuth = useAuthStore.getState()
const initialQueue = useOfflineQueueStore.getState()
const profile = { id: 'crew', orgId: 'org', orgName: 'Brisbane Plumbing & Gas Crew', role: 'owner' as const }
const account = { id: 'member', firstName: 'Mia', lastName: 'Carter' }
let tree: ReactTestRenderer.ReactTestRenderer

beforeEach(async () => {
  useAuthStore.setState({
    tradieId: account.id,
    profileContext: { account, activeProfile: profile, profiles: [profile] },
    profileContextCurrent: true,
  })
  await act(async () => { tree = ReactTestRenderer.create(<App />) })
})

afterEach(() => {
  act(() => tree.unmount())
  useAuthStore.setState(initialAuth, true)
  useOfflineQueueStore.setState(initialQueue, true)
})

it('keeps the switch confirmation below the status bar and measures the remaining screen separately', async () => {
  const navigator = tree.root.findByType(RootNavigator)
  act(() => useAuthStore.setState({ profileNotice: 'changed' }))

  const notice = tree.root.findByType(SafeAreaView)
  expect(notice.props.edges).toEqual(expect.arrayContaining(['top', 'left', 'right']))
  expect(notice.props.edges).not.toContain('bottom')
  expect(notice.findByType(AuthMessage).props.message).toContain(profile.orgName)
  expect(notice.findByType(Button).props.label).toBe('Got it')
  expect(navigator.parent?.type).toBe(SafeAreaProvider)
  expect(navigator.parent?.findAllByType(SafeAreaView)).toHaveLength(0)

  await act(async () => { await notice.findByType(Button).props.onPress() })
  expect(tree.root.findAllByType(SafeAreaView)).toHaveLength(0)
  expect(tree.root.findByType(RootNavigator)).toBe(navigator)
})

it('lets a long warning scroll while keeping retry and resume sync reachable', async () => {
  const refreshProfileContext = jest.fn(async () => useAuthStore.setState({ profileContextCurrent: true }))
  act(() => {
    useOfflineQueueStore.setState({
      queue: [{
        id: 'job', idempotencyKey: 'key', tradieId: account.id,
        action: 'CREATE_JOB', payload: {}, timestamp: '2026-12-30',
      }],
    })
    useAuthStore.setState({ profileNotice: 'writePaused', profileContextCurrent: false, refreshProfileContext })
  })

  const notice = tree.root.findByType(SafeAreaView)
  const message = notice.findByType(ScrollView)
  expect(message.findAllByType(Button)).toHaveLength(0)
  expect(notice.findByType(Button).props.label).toBe('Try again')
  await act(async () => { await notice.findByType(Button).props.onPress() })
  expect(refreshProfileContext).toHaveBeenCalledTimes(1)
  expect(message.findByType(AuthMessage).props.tone).toBe('danger')
  expect(notice.findByType(Button).props).toMatchObject({ label: 'Resume sync', wrapLabel: true })
  await act(async () => { await notice.findByType(Button).props.onPress() })
  expect(useAuthStore.getState().profileNotice).toBeNull()
  expect(useOfflineQueueStore.getState().queue).toHaveLength(1)
})
