import React from 'react'
import { useStackOptions } from '../../app/navigation/useStackOptions'
import { createNativeStackNavigator } from '@react-navigation/native-stack'
import { InvoiceListScreen } from './InvoiceListScreen'
import { InvoiceScreen } from './InvoiceScreen'
import { SignatureScreen } from './SignatureScreen'
import { PaymentScreen } from './PaymentScreen'
import { QuoteScreen } from './QuoteScreen'
import { SnapDocketScreen } from './SnapDocketScreen'
import type { InvoicesStackParamList } from '../../app/navigation/types'
import { InvoiceDetailScreen } from './InvoiceDetailScreen'
import { JobDetailScreen } from '../jobs/JobDetailScreen'

const Stack = createNativeStackNavigator<InvoicesStackParamList>()

export function InvoicesNavigator() {
  const screenOptions = useStackOptions()
  return (
    <Stack.Navigator screenOptions={screenOptions}>
      <Stack.Screen name="InvoiceList" component={InvoiceListScreen} />
      <Stack.Screen name="InvoiceDetail" getComponent={() => InvoiceDetailScreen} />
      <Stack.Screen name="JobDetail" getComponent={() => JobDetailScreen} getId={({ params }) => params.jobId} />
      <Stack.Screen name="Invoice" getComponent={() => InvoiceScreen} />
      <Stack.Screen name="InvoiceBuilder" getComponent={() => InvoiceScreen} />
      {__DEV__ && (
        <Stack.Group>
          <Stack.Screen name="AIInvoice" getComponent={() => require('./debug/AIInvoiceScreen').AIInvoiceScreen} />
          <Stack.Screen name="AIInvoiceSample" getComponent={() => require('./debug/InvoiceSampleScreen').InvoiceSampleScreen} />
        </Stack.Group>
      )}
      <Stack.Screen name="Signature" getComponent={() => SignatureScreen} />
      <Stack.Screen name="Payment" getComponent={() => PaymentScreen} />
      <Stack.Screen name="Quote" getComponent={() => QuoteScreen} />
      <Stack.Screen name="SnapDocket" getComponent={() => SnapDocketScreen} />
    </Stack.Navigator>
  )
}
