import { and, eq } from 'drizzle-orm'
import { db, type DbTransaction } from '../config/db'
import { paymentProviderAccounts } from '../db/schema/org-payments'
import { organisations } from '../db/schema/teams'
import { AppError } from '../utils/errors'
import { ABNService } from './abn.service'

export async function depositsAvailable(exec: typeof db | DbTransaction, orgId: string) {
  const query = exec.select({ abn: organisations.abn, capabilities: paymentProviderAccounts.capabilities })
    .from(paymentProviderAccounts).innerJoin(organisations, eq(organisations.id, paymentProviderAccounts.orgId))
    .where(and(eq(organisations.id, orgId), eq(paymentProviderAccounts.provider, 'stripe'),
      eq(paymentProviderAccounts.isDefault, true), eq(paymentProviderAccounts.status, 'active')))
  const [account] = await (exec === db ? query : query.for('share'))
  return !!account?.abn && ABNService.validateLuhn(account.abn) && account.capabilities.includes('card_payments')
}

export async function requireDeposits(tx: DbTransaction, orgId: string) {
  if (!await depositsAvailable(tx, orgId)) {
    throw new AppError('Verify your ABN and enable Stripe card payments before requesting a deposit.', 409, 'DEPOSIT_UNAVAILABLE')
  }
}
