import { createHash } from 'node:crypto'
import { and, eq, isNull } from 'drizzle-orm'
import { z } from 'zod'
import { db } from '../config/db'
import { getR2Client } from '../config/r2'
import { expenses } from '../db/schema/org-payments'
import { AppError } from '../utils/errors'
import { InternalAuditService } from './internal-audit.service'
import { getSignedS3Url, uploadToS3 } from './s3.service'

type Scope = { orgId: string; expenseId: string }
const prefix = ({ orgId, expenseId }: Scope) => `expenses/${orgId}/${expenseId}/`

async function receipt(scope: Scope) {
  const { expenseId, orgId } = scope
  if (!z.string().uuid().safeParse(expenseId).success) throw new AppError('Expense not found.', 404, 'EXPENSE_NOT_FOUND')
  const [entry] = await db.select({ file: expenses.receiptFile }).from(expenses)
    .where(and(eq(expenses.orgId, orgId), eq(expenses.id, expenseId), isNull(expenses.deletedAt))).limit(1)
  if (!entry) throw new AppError('Expense not found.', 404, 'EXPENSE_NOT_FOUND')
  return entry.file
}

export async function readReceipt(scope: Scope) {
  const file = await receipt(scope)
  if (!file?.startsWith(prefix(scope))) throw new AppError('Receipt not found.', 404, 'RECEIPT_NOT_FOUND')
  return { url: await getSignedS3Url(file, 60, { responseContentDisposition: 'inline' }) }
}

function fileType(data: unknown) {
  if (Buffer.isBuffer(data)) {
    if (data.subarray(0, 3).equals(Buffer.from('ffd8ff', 'hex'))) return { ext: 'jpg', mime: 'image/jpeg' }
    if (data.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex'))) return { ext: 'png', mime: 'image/png' }
    if (data.subarray(0, 5).equals(Buffer.from('%PDF-'))) return { ext: 'pdf', mime: 'application/pdf' }
  }
  throw new AppError('Choose a JPEG, PNG or PDF receipt.', 422, 'INVALID_RECEIPT')
}

export async function attachReceipt(
  scope: Scope & { accountId: string; profileId: string; requestId: string },
  data: Buffer,
) {
  const existing = await receipt(scope)
  const { ext, mime } = fileType(data)
  const key = `${prefix(scope)}${createHash('sha256').update(data).digest('hex')}.${ext}`
  if (existing === key) return
  if (existing) throw new AppError('This expense already has a receipt.', 409, 'RECEIPT_EXISTS')
  if (!getR2Client()) throw new AppError('Receipt storage is unavailable.', 503, 'STORAGE_UNAVAILABLE')
  await uploadToS3(key, data, mime)
  await db.transaction(async tx => {
    const [linked] = await tx.update(expenses).set({ receiptFile: key, updatedAt: new Date() })
      .where(and(eq(expenses.id, scope.expenseId), eq(expenses.orgId, scope.orgId),
        isNull(expenses.deletedAt), isNull(expenses.receiptFile))).returning({ id: expenses.id })
    if (!linked) {
      if (await receipt(scope) === key) return
      throw new AppError('This expense already has a receipt.', 409, 'RECEIPT_EXISTS')
    }
    const { accountId, orgId, profileId, requestId } = scope
    await InternalAuditService.write({
      accountId, profileId, orgId, requestId, source: 'app', action: 'expense.receipt',
      entity: 'expense', entityId: linked.id, changes: { mime, bytes: data.length },
    }, tx)
  })
}
