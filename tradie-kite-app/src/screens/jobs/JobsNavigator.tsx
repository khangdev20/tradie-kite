import React from 'react'
import { useStackOptions } from '../../app/navigation/useStackOptions'
import { createNativeStackNavigator } from '@react-navigation/native-stack'
import { JobListScreen } from './JobListScreen'
import { JobDetailScreen } from './JobDetailScreen'
import { NewJobScreen } from './NewJobScreen'
import { QuickJobScreen } from './QuickJobScreen'
import { KnockoffScreen } from './KnockoffScreen'
import { DeadlinesScreen } from './DeadlinesScreen'
import { InvoiceScreen } from '../invoices/InvoiceScreen'
import { SignatureScreen } from '../invoices/SignatureScreen'
import { PaymentScreen } from '../invoices/PaymentScreen'
import { JobsStackParamList } from '../../app/navigation/types'

const Stack = createNativeStackNavigator<JobsStackParamList>()

export function JobsNavigator() {
  const screenOptions = useStackOptions()
  return (
    <Stack.Navigator screenOptions={screenOptions}>
      <Stack.Screen name="JobList" component={JobListScreen} />
      <Stack.Screen name="JobDetail" getComponent={() => JobDetailScreen} getId={({ params }) => params.jobId} />
      <Stack.Screen name="NewJob" getComponent={() => NewJobScreen} />
      <Stack.Screen name="QuickJob" getComponent={() => QuickJobScreen} />
      <Stack.Screen name="Invoice" getComponent={() => InvoiceScreen} />
      <Stack.Screen name="Signature" getComponent={() => SignatureScreen} />
      <Stack.Screen name="Payment" getComponent={() => PaymentScreen} />
      <Stack.Screen name="Knockoff" getComponent={() => KnockoffScreen} />
      <Stack.Screen name="Deadlines" getComponent={() => DeadlinesScreen} />
    </Stack.Navigator>
  )
}
