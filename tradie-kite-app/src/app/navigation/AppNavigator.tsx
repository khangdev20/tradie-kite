import React from 'react'
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs'
import { useNavigation, type NavigationProp } from '@react-navigation/native'
import type { AppTabParamList, RootStackParamList } from './types'
import { listenForJobRequests } from '../../services/notifications'
import { useAuthStore } from '../../store/auth.store'
import { TodayNavigator } from '../../screens/dashboard/TodayNavigator'
import { JobsNavigator } from '../../screens/jobs/JobsNavigator'
import { InvoicesNavigator } from '../../screens/invoices/InvoicesNavigator'
import { ProfileNavigator } from '../../screens/profile/ProfileNavigator'
import { renderTabBar } from './AppTabBar'

const Tab = createBottomTabNavigator<AppTabParamList>()

export function AppNavigator() {
  // Drop form contents, queued navigation and document identities with their original profile.
  const scope = useAuthStore(state => JSON.stringify([state.tradieId, state.profileContext?.activeProfile.id]))
  const navigation = useNavigation<NavigationProp<RootStackParamList>>()
  React.useEffect(() => listenForJobRequests((jobId, orgId) => {
    const current = useAuthStore.getState().profileContext?.activeProfile.orgId
    if (current !== orgId) {
      navigation.navigate('App', { screen: 'Today', params: { screen: 'Notifications', initial: false } })
      return
    }
    navigation.navigate('App', {
      screen: 'Jobs',
      params: { screen: 'JobDetail', initial: false, params: { jobId } },
    })
  }), [navigation])

  return (
    <Tab.Navigator tabBar={renderTabBar} screenOptions={{ headerShown: false }}>
      {/* Metro inlines imports. Resolve inactive tabs and their screens only when opened. */}
      <Tab.Screen name="Today" component={TodayNavigator} />
      <Tab.Screen navigationKey={scope} name="Jobs" getComponent={() => JobsNavigator} />
      <Tab.Screen navigationKey={scope} name="Invoices" getComponent={() => InvoicesNavigator} />
      <Tab.Screen name="Profile" getComponent={() => ProfileNavigator} />
    </Tab.Navigator>
  )
}
