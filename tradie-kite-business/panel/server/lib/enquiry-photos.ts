import { randomUUID } from 'node:crypto'
import type { BusinessTransaction } from '@tradiemate/business-db'
import { enquiryPhotos } from '@tradiemate/business-db/schema'
import { validation } from '../errors'

export type IncomingPhoto = { type: string; data: string }
export type EnquiryPhotoStore = {
  upload(key: string, photo: IncomingPhoto): Promise<number>
  remove(key: string): Promise<void>
  read(key: string): Promise<Buffer>
  token(org: string, path: string, until: number): string
}

export function photoBatch(store: EnquiryPhotoStore | undefined, images: IncomingPhoto[] = []) {
  if (images.length > 4 || (images.length && !store)) throw validation('Remove attachments and send your request again.')
  const written: string[] = []
  return {
    async insert(tx: BusinessTransaction, orgId: string, enquiryId: string) {
      if (!store) return
      for (const image of images) {
        const key = `enquiries/${orgId}/${enquiryId}/${randomUUID()}.webp`
        written.push(key)
        const bytes = await store.upload(key, image)
        await tx.insert(enquiryPhotos).values({ orgId, enquiryId, r2Key: key, bytes: BigInt(bytes) })
      }
    },
    async rollback(error: unknown): Promise<never> {
      if (store) await Promise.allSettled(written.map(key => store.remove(key)))
      throw error
    },
  }
}
