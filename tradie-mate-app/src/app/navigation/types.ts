// src/app/navigation/types.ts
import type { NavigatorScreenParams } from '@react-navigation/native'
import type { InvoiceSummary } from '../../screens/invoices/InvoiceDetailScreen'

export type RootStackParamList = {
  Auth: NavigatorScreenParams<AuthStackParamList> | undefined
  App: NavigatorScreenParams<AppTabParamList> | undefined
}

export type AuthStackParamList = {
  /** `tab` opens a sign-in tab, e.g. from Forgot password or after a reset */
  Login: { tab?: 'mobile' | 'email' } | undefined
  OTP: { phone: string; mode?: 'signIn' | 'attachPhone' }
  TradeType: undefined
  Register: undefined
  /** Resume email sign-up when onboarding is still PHONE_PENDING */
  VerifyMobile: undefined
  ForgotPassword: undefined
  /** `token` comes from the reset link and is cleared from the route once read */
  ResetPassword: { token: string }
  ABN: undefined
  DocumentUpload: undefined
}

export type AppTabParamList = {
  Today: NavigatorScreenParams<TodayStackParamList> | undefined
  Jobs: NavigatorScreenParams<JobsStackParamList> | undefined
  Invoices: NavigatorScreenParams<InvoicesStackParamList> | undefined
  Profile: NavigatorScreenParams<ProfileStackParamList> | undefined
}

export type TodayStackParamList = {
  Dashboard: undefined
  Notifications: undefined
  Calendar: undefined
}

export type SignatureParams = {
  invoiceId: string
  amountCents: number
  gstCents?: number
  customerName?: string
  jobTitle?: string
  items?: { description: string; quantity?: number; amountCents: number }[]
}

export type JobsStackParamList = {
  JobList: undefined
  JobDetail: { jobId: string }
  NewJob: { customer?: { id?: string; name?: string; phone?: string; address?: string } } | undefined
  QuickJob: undefined
  Invoice: { jobId: string }
  Signature: SignatureParams
  Payment: { invoiceId: string; amountCents: number; gstCents?: number }
  Knockoff: undefined
  Deadlines: undefined
}

export type InvoicesStackParamList = {
  InvoiceList: undefined
  InvoiceDetail: { invoice: InvoiceSummary }
  InvoiceBuilder: { jobId: string; draftFromNotes?: { profileId: string; hasNotes: boolean } }
  AIInvoice: undefined
  AIInvoiceSample: undefined
  Signature: SignatureParams
  Payment: { invoiceId: string; amountCents: number; gstCents?: number }
  Quote: { quoteId: string; edit?: boolean } | { create: true; gstRegistered: boolean } | undefined
  SnapDocket: undefined
}

export type ProfileStackParamList = {
  ProfileMain: undefined
  BillingPlan: undefined
  SyncHealth: undefined
  Earnings: undefined
  Team: undefined
  Documents: undefined
  Customers: undefined
  CustomerDetail: { customerId?: string }
  Reviews: undefined
  Supplies: undefined
  Integrations: undefined
  VoiceAgent: undefined
  Language: undefined
  Expenses: undefined
  AddExpense: { receipt: 'telstra' } | undefined
  TaxReport: undefined
  PayoutSetup: undefined
  Readiness: undefined
  Invite: undefined
  Account: undefined
  Settings: undefined
  SettingsInfo: { page: 'help' | 'terms' | 'privacy' | 'community' }
  Appearance: undefined
  PublicProfile: undefined
  Website: undefined
  /** Dev-only design system catalogue */
  DesignCatalog: undefined
  /** Dev-only offline dashboard preview */
  Offline: undefined
}
