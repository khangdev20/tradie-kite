import { and, eq } from 'drizzle-orm'
import { db } from '../config/db'
import { organisations } from '../db/schema/teams'
import { tradies } from '../db/schema/tradies'
import { AppError } from '../utils/errors'

export async function personalOrgForAccount(accountId: string) {
  const [org] = await db.select({ id: organisations.id }).from(organisations)
    .innerJoin(tradies, eq(organisations.ownerId, tradies.id))
    .where(and(eq(organisations.ownerId, accountId), eq(organisations.kind, 'personal'),
      eq(organisations.isActive, true), eq(tradies.isActive, true))).limit(1)
  if (!org) throw new AppError('Active personal workspace not found.', 404, 'WORKSPACE_UNAVAILABLE')
  return org.id
}
