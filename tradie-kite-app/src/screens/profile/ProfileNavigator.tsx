import { PublicProfileScreen } from './PublicProfileScreen'
import React from 'react'
import { useStackOptions } from '../../app/navigation/useStackOptions'
import { createNativeStackNavigator } from '@react-navigation/native-stack'
import { ProfileStackParamList } from '../../app/navigation/types'
import { ProfileScreen } from '../profile/ProfileScreen'
import { SyncHealthScreen } from '../settings/SyncHealthScreen'
import { EarningsScreen } from '../earnings/EarningsScreen'
import { TeamScreen } from '../team/TeamScreen'
import { DocumentsScreen } from '../documents/DocumentsScreen'
import { CustomersScreen } from '../customers/CustomersScreen'
import { CustomerDetailScreen } from '../customers/CustomerDetailScreen'
import { ReviewsScreen } from '../reviews/ReviewsScreen'
import { SuppliesScreen } from '../supplies/SuppliesScreen'
import { IntegrationsScreen } from '../integrations/IntegrationsScreen'
import { VoiceAgentScreen } from '../voice-agent/VoiceAgentScreen'
import { LanguageScreen } from '../settings/LanguageScreen'
import { DesignCatalogScreen } from '../dev/DesignCatalogScreen'
import { OfflineScreen } from '../dev/OfflineScreen'
import { ExpensesScreen } from '../expenses/ExpensesScreen'
import { AddExpenseScreen } from '../expenses/AddExpenseScreen'
import { TaxReportScreen } from '../expenses/TaxReportScreen'
import { PayoutSetupScreen } from './PayoutSetupScreen'
import { ReadinessScreen } from './ReadinessScreen'
import { InviteScreen } from './InviteScreen'
import { AccountScreen } from './AccountScreen'
import { WebsiteScreen } from './WebsiteScreen'
import { SettingsInfoScreen } from '../settings/SettingsInfoScreen'
import { SettingsScreen } from '../settings/SettingsScreen'
import { AppearanceScreen } from '../settings/AppearanceScreen'
import { JobDetailScreen } from '../jobs/JobDetailScreen'
import { InvoiceScreen } from '../invoices/InvoiceScreen'
import { SignatureScreen } from '../invoices/SignatureScreen'
import { PaymentScreen } from '../invoices/PaymentScreen'
import { useProfileScopeKey } from '../../app/navigation/useProfileScopeKey'

const Stack = createNativeStackNavigator<ProfileStackParamList>()

export function ProfileNavigator() {
  const screenOptions = useStackOptions()
  const scope = useProfileScopeKey()
  return (
    <Stack.Navigator screenOptions={screenOptions}>
      <Stack.Screen name="ProfileMain" component={AccountScreen} />
      <Stack.Screen name="BillingPlan" getComponent={() => ProfileScreen} />
      <Stack.Screen name="SyncHealth" getComponent={() => SyncHealthScreen} />
      <Stack.Screen name="Earnings" getComponent={() => EarningsScreen} />
      <Stack.Screen name="Team" getComponent={() => TeamScreen} />
      <Stack.Screen name="Documents" getComponent={() => DocumentsScreen} />
      <Stack.Screen name="Customers" getComponent={() => CustomersScreen} />
      <Stack.Screen name="CustomerDetail" getComponent={() => CustomerDetailScreen} />
      <Stack.Group navigationKey={scope}>
        <Stack.Screen name="JobDetail" getComponent={() => JobDetailScreen} getId={({ params }) => params.jobId} />
        <Stack.Screen name="Invoice" getComponent={() => InvoiceScreen} />
        <Stack.Screen name="Signature" getComponent={() => SignatureScreen} />
        <Stack.Screen name="Payment" getComponent={() => PaymentScreen} />
      </Stack.Group>
      <Stack.Screen name="Reviews" getComponent={() => ReviewsScreen} />
      <Stack.Screen name="Supplies" getComponent={() => SuppliesScreen} />
      <Stack.Screen name="Integrations" getComponent={() => IntegrationsScreen} />
      <Stack.Screen name="VoiceAgent" getComponent={() => VoiceAgentScreen} />
      <Stack.Screen name="Language" getComponent={() => LanguageScreen} />
      <Stack.Screen name="Expenses" getComponent={() => ExpensesScreen} />
      <Stack.Screen name="AddExpense" getComponent={() => AddExpenseScreen} />
      <Stack.Screen name="TaxReport" getComponent={() => TaxReportScreen} />
      <Stack.Screen name="PayoutSetup" getComponent={() => PayoutSetupScreen} />
      <Stack.Screen name="Readiness" getComponent={() => ReadinessScreen} />
      <Stack.Screen name="Invite" getComponent={() => InviteScreen} />
      <Stack.Screen name="Account" getComponent={() => AccountScreen} />
      <Stack.Screen name="Settings" getComponent={() => SettingsScreen} />
      <Stack.Screen name="SettingsInfo" getComponent={() => SettingsInfoScreen} />
      <Stack.Screen name="Appearance" getComponent={() => AppearanceScreen} />
      <Stack.Screen name="PublicProfile" getComponent={() => PublicProfileScreen} />
      <Stack.Screen name="Website" getComponent={() => WebsiteScreen} />
      {__DEV__ ? <Stack.Screen name="DesignCatalog" getComponent={() => DesignCatalogScreen} /> : null}
      {__DEV__ ? <Stack.Screen name="Offline" getComponent={() => OfflineScreen} /> : null}
    </Stack.Navigator>
  )
}
