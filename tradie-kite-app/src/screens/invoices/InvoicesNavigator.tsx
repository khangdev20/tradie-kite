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

const Stack = createNativeStackNavigator<InvoicesStackParamList>()

export function InvoicesNavigator() {
  const screenOptions = useStackOptions()
  return (
    <Stack.Navigator screenOptions={screenOptions}>
      <Stack.Screen name="InvoiceList" component={InvoiceListScreen} />
      <Stack.Screen name="InvoiceDetail" component={InvoiceDetailScreen} />
      <Stack.Screen name="InvoiceBuilder" component={InvoiceScreen} />
      {__DEV__ && (
        <Stack.Group>
          <Stack.Screen name="AIInvoice" getComponent={() => require('./debug/AIInvoiceScreen').AIInvoiceScreen} />
          <Stack.Screen name="AIInvoiceSample" getComponent={() => require('./debug/InvoiceSampleScreen').InvoiceSampleScreen} />
        </Stack.Group>
      )}
      <Stack.Screen name="Signature" component={SignatureScreen} />
      <Stack.Screen name="Payment" component={PaymentScreen} />
      <Stack.Screen name="Quote" component={QuoteScreen} />
      <Stack.Screen name="SnapDocket" component={SnapDocketScreen} />
    </Stack.Navigator>
  )
}
