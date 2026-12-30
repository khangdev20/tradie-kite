import React from 'react'
import { useStackOptions } from '../../app/navigation/useStackOptions'
import { createNativeStackNavigator } from '@react-navigation/native-stack'
import { DashboardScreen } from './DashboardScreen'
import { NotificationsScreen } from '../notifications/NotificationsScreen'
import { CalendarScreen } from '../calendar/CalendarScreen'
import { InvoiceDetailScreen } from '../invoices/InvoiceDetailScreen'
import { PaymentScreen } from '../invoices/PaymentScreen'
import { SignatureScreen } from '../invoices/SignatureScreen'
import { JobDetailScreen } from '../jobs/JobDetailScreen'
import { InvoiceScreen } from '../invoices/InvoiceScreen'
import { useProfileScopeKey } from '../../app/navigation/useProfileScopeKey'
import { TodayStackParamList } from '../../app/navigation/types'

const Stack = createNativeStackNavigator<TodayStackParamList>()

export function TodayNavigator() {
  const screenOptions = useStackOptions()
  const scope = useProfileScopeKey()
  return (
    <Stack.Navigator screenOptions={screenOptions}>
      <Stack.Screen name="Dashboard" component={DashboardScreen} />
      <Stack.Screen name="Notifications" getComponent={() => NotificationsScreen} />
      <Stack.Screen name="Calendar" getComponent={() => CalendarScreen} />
      {/* Preserve the exact Dashboard, Calendar or Notifications route underneath. */}
      <Stack.Group navigationKey={scope}>
        <Stack.Screen name="JobDetail" getComponent={() => JobDetailScreen} getId={({ params }) => params.jobId} />
        <Stack.Screen name="Invoice" getComponent={() => InvoiceScreen} />
        <Stack.Screen name="InvoiceDetail" getComponent={() => InvoiceDetailScreen} />
        <Stack.Screen name="Payment" getComponent={() => PaymentScreen} />
        <Stack.Screen name="Signature" getComponent={() => SignatureScreen} />
      </Stack.Group>
    </Stack.Navigator>
  )
}
