import React from 'react'
import ReactTestRenderer, { act } from 'react-test-renderer'
import { CommonActions, StackActions, StackRouter, TabRouter } from '@react-navigation/routers'
import { AppNavigator } from '../../src/app/navigation/AppNavigator'
import { AuthNavigator } from '../../src/app/navigation/AuthNavigator'
import { RootNavigator } from '../../src/app/navigation/RootNavigator'
import { useAuthStore } from '../../src/store/auth.store'
import { TodayNavigator } from '../../src/screens/dashboard/TodayNavigator'
import { JobsNavigator } from '../../src/screens/jobs/JobsNavigator'
import { JobDetailScreen } from '../../src/screens/jobs/JobDetailScreen'
import { InvoicesNavigator } from '../../src/screens/invoices/InvoicesNavigator'
import { ProfileNavigator } from '../../src/screens/profile/ProfileNavigator'

// Record the route declarations without mounting the destination screens.
jest.mock('@react-navigation/native-stack', () => ({
  createNativeStackNavigator: () => ({
    Navigator: ({ children }: React.PropsWithChildren) => children,
    Group: ({ children }: React.PropsWithChildren) => children,
    Screen: () => null,
  }),
}))
jest.mock('@react-navigation/bottom-tabs', () => ({
  createBottomTabNavigator: require('@react-navigation/native-stack').createNativeStackNavigator,
}))
jest.mock('@react-navigation/native', () => ({
  ...jest.requireActual('@react-navigation/native'),
  NavigationContainer: ({ children }: React.PropsWithChildren) => children,
  useNavigation: () => ({}),
}))
jest.mock('../../src/app/navigation/useStackOptions', () => ({ useStackOptions: () => ({}) }))
jest.mock('../../src/services/notifications', () => ({ listenForJobRequests: () => () => {} }))

function initialScreen(tree: ReactTestRenderer.ReactTestRenderer, tabs = false) {
  const { initialRouteName } = tree.root.find(node => node.props.screenOptions !== undefined).props
  const routeNames = tree.root.findAll(node => !!node.props.name).map(node => node.props.name)
  const router = tabs ? TabRouter({ initialRouteName }) : StackRouter({ initialRouteName })
  const state = router.getInitialState({ routeNames, routeParamList: {}, routeGetIdList: {} })
  return state.routes[state.index].name
}

it.each([
  ['Today', AppNavigator],
  ['Dashboard', TodayNavigator],
  ['JobList', JobsNavigator],
  ['InvoiceList', InvoicesNavigator],
  ['ProfileMain', ProfileNavigator],
  ['Login', AuthNavigator],
] as const)('opens %s first and resolves other destinations only on demand', (first, Navigator) => {
  let tree!: ReactTestRenderer.ReactTestRenderer
  act(() => { tree = ReactTestRenderer.create(<Navigator />) })
  const routes = tree.root.findAll(node => !!node.props.name)
  expect(initialScreen(tree, Navigator === AppNavigator)).toBe(first)
  expect(routes.length).toBeGreaterThan(1)
  if (Navigator !== AuthNavigator && Navigator !== AppNavigator) {
    expect(tree.root.findByProps({ name: 'JobDetail' }).props.getComponent()).toBe(JobDetailScreen)
  }
  for (const { props } of routes.filter(route => route.props.name !== first)) {
    expect(props.component).toBeUndefined()
    const destination = props.getComponent()
    expect(destination).toBeDefined()
    expect(props.getComponent()).toBe(destination)
  }
  act(() => tree.unmount())
})

it.each([
  ['verify', 'VerifyMobile'],
  ['business', 'ABN'],
  ['tracking', 'DocumentUpload'],
  [null, 'TradeType'],
] as const)('resumes onboarding step %s at %s', (resumeStep, expected) => {
  const initial = useAuthStore.getState()
  let tree!: ReactTestRenderer.ReactTestRenderer
  try {
    useAuthStore.setState({ isAuthenticated: true, resumeStep })
    act(() => { tree = ReactTestRenderer.create(<AuthNavigator />) })
    expect(initialScreen(tree)).toBe(expected)
  } finally {
    act(() => tree?.unmount())
    useAuthStore.setState(initial, true)
  }
})

it('keeps root navigation stable during a profile refresh but switches routes on loss of access', async () => {
  const initial = useAuthStore.getState()
  useAuthStore.setState({
    restoreSession: async () => {},
    isAuthenticated: true, tradieId: 'a', isOnboarded: true,
  })
  let tree!: ReactTestRenderer.ReactTestRenderer
  await act(async () => { tree = ReactTestRenderer.create(<RootNavigator />) })
  const rootProps = tree.root.findByProps({ name: 'App' }).props
  act(() => {
    useAuthStore.setState({ profileContextCurrent: true })
    tree.update(<RootNavigator />)
  })
  expect(tree.root.findByProps({ name: 'App' }).props).toBe(rootProps)
  act(() => useAuthStore.setState({ isAuthenticated: false }))
  expect(tree.root.findByProps({ name: 'Auth' }).props.component).toBe(AuthNavigator)
  act(() => tree.unmount())
  useAuthStore.setState(initial, true)
})

it.each([
  ['Dashboard', TodayNavigator],
  ['Calendar', TodayNavigator],
  ['Notifications', TodayNavigator],
  ['InvoiceDetail', TodayNavigator],
  ['JobList', JobsNavigator],
  ['InvoiceDetail', InvoicesNavigator],
  ['Quote', InvoicesNavigator],
  ['CustomerDetail', ProfileNavigator],
  ['SyncHealth', ProfileNavigator],
] as const)('returns JobDetail to the same %s route on Back and native pop', (origin, Navigator) => {
  let tree!: ReactTestRenderer.ReactTestRenderer
  act(() => { tree = ReactTestRenderer.create(<Navigator />) })
  const screens = tree.root.findAll(node => !!node.props.name)
  const options = {
    routeNames: screens.map(screen => screen.props.name),
    routeParamList: {},
    routeGetIdList: Object.fromEntries(screens.map(({ props }) => [props.name, props.getId])),
  }
  const router = StackRouter({})
  const root = router.getInitialState(options)
  const navigate = (from: typeof root, name: string, params?: object) => {
    const next = router.getStateForAction(from, CommonActions.navigate(name, params), options)
    if (next?.stale !== false) throw new Error(`Unable to open ${name} from ${origin}`)
    return next
  }
  const before = root.routes[0].name === origin ? root : navigate(root, origin)
  const detail = navigate(before, 'JobDetail', { jobId: 'job-1' })
  expect(detail.routes[detail.index]).toMatchObject({ name: 'JobDetail', params: { jobId: 'job-1' } })
  for (const action of [CommonActions.goBack(), StackActions.pop(1)]) {
    expect(router.getStateForAction(detail, action, options)?.routes).toEqual(before.routes)
  }

  let flow = detail
  for (const screen of ['Invoice', 'Signature', 'Payment']) {
    flow = navigate(flow, screen, { jobId: 'job-1' })
    expect(flow.routes[flow.index].name).toBe(screen)
  }
  expect(router.getStateForAction(flow, StackActions.pop(3), options)?.routes).toEqual(detail.routes)
  act(() => tree.unmount())
})
