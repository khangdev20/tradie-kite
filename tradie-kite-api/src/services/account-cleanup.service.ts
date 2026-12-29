import { DeleteObjectCommand, ListObjectsV2Command } from '@aws-sdk/client-s3'
import { sql } from 'drizzle-orm'
import { getR2Client, R2_BUCKET } from '../config/r2'
import { db } from '../config/db'

// Wait out issued five-minute upload URLs. Only ADR-0097 requests get a due date.
// A lease expires on worker failure. Re-list after deletion to verify the prefix is empty.
export async function sweepDeletedAccounts() {
  const accounts = await db.execute<{ id: string }>(sql`update tradies set document_cleanup_due_at=now()+interval '10 minutes'
    where id in (select id from tradies where deleted_at is not null and not is_active
      and document_cleanup_due_at <= now() order by document_cleanup_due_at limit 10 for update skip locked)
    returning id`)
  let completed = 0
  for (const { id } of accounts) {
    try {
      const client = getR2Client()
      if (!client) throw new Error('Storage unavailable')
      const prefix = `documents/${id}/`
      const list = () => client.send(new ListObjectsV2Command({ Bucket: R2_BUCKET, Prefix: prefix, MaxKeys: 100 }))
      const page = await list()
      for (const { Key } of page.Contents ?? []) {
        if (!Key?.startsWith(prefix) || Key.split('/').some(part => part === '..' || part === '.')) {
          throw new Error('Unexpected document key')
        }
        await client.send(new DeleteObjectCommand({ Bucket: R2_BUCKET, Key }))
      }
      const verified = await list()
      if (verified.IsTruncated || verified.KeyCount !== 0 || verified.Contents?.length) continue
      await db.execute(sql`update tradies set document_cleanup_due_at=null
        where id=${id} and deleted_at is not null and not is_active`)
      completed++
    } catch {
      console.warn('[Account cleanup] Document cleanup pending, retry scheduled')
    }
  }
  return { pending: accounts.length - completed, completed }
}
