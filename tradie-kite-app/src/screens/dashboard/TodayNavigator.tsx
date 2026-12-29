import React from 'react'
import { useStackOptions } from '../../app/navigation/useStackOptions'
import { createNativeStackNavigator } from '@react-navigation/native-stack'
import { DashboardScreen } from './DashboardScreen'
import { NotificationsScreen } from '../notifications/NotificationsScreen'
import { CalendarScreen } from '../calendar/CalendarScreen'
import { TodayStackParamList } from '../../app/navigation/types'

const Stack = createNativeStackNavigator<TodayStackParamList>()

export function TodayNavigator() {
  const screenOptions = useStackOptions()
  return (
    <Stack.Navigator screenOptions={screenOptions}>
      <Stack.Screen name="Dashboard" component={DashboardScreen} />
      <Stack.Screen name="Notifications" component={NotificationsScreen} />
      <Stack.Screen name="Calendar" component={CalendarScreen} />
    </Stack.Navigator>
  )
}