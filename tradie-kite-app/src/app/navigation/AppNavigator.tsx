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
      <Tab.Screen name="Today" component={TodayNavigator} />
      <Tab.Screen name="Jobs" component={JobsNavigator} />
      <Tab.Screen name="Invoices" component={InvoicesNavigator} />
      <Tab.Screen name="Profile" component={ProfileNavigator} />
    </Tab.Navigator>
  )
}