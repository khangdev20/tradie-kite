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

export type TodayStackParamList = JobDetailRoutes & {
  Dashboard: undefined
  Notifications: undefined
  Calendar: undefined
  InvoiceDetail: InvoicesStackParamList['InvoiceDetail']
}

export type InvoiceJob = {
  jobId: string
  customerName?: string
  jobTitle?: string
  profileId?: string
}

export type PaymentParams = Partial<InvoiceJob> & {
  invoiceNumber?: string
  status?: InvoiceSummary['status']
  invoiceId: string
  amountCents: number
  gstCents?: number
  paidCents?: number
}

export type SignatureParams = PaymentParams & {
  items?: { description: string; quantity?: number; amountCents: number }[]
}

export type ListShortcut<T extends string> = { shortcut: T; owner: string }

// Keep the job and its completion flow in the stack that opened it.
type JobDetailRoutes = {
  JobDetail: { jobId: string }
  Invoice: InvoiceJob
  Signature: SignatureParams
  Payment: PaymentParams
}

export type JobsStackParamList = JobDetailRoutes & {
  JobList: ListShortcut<'today' | 'completed'> | undefined
  NewJob: { selectedDay?: string; customer?: { id?: string; name?: string; phone?: string; address?: string } } | undefined
  QuickJob: undefined
  Knockoff: undefined
  Deadlines: undefined
}

export type InvoicesStackParamList = JobDetailRoutes & {
  InvoiceList: ListShortcut<'outstanding' | 'review'> | undefined
  InvoiceDetail: { invoice: InvoiceSummary; checkCash?: boolean }
  InvoiceBuilder: InvoiceJob & { draftFromNotes?: { profileId: string; hasNotes: boolean } }
  AIInvoice: undefined
  AIInvoiceSample: undefined
  Quote: { quoteId: string; edit?: boolean } | { create: true; gstRegistered: boolean } | undefined
  SnapDocket: undefined
}

export type ProfileStackParamList = JobDetailRoutes & {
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
