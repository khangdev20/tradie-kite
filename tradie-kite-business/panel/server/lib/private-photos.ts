import { createHmac } from 'node:crypto'
import { DeleteObjectCommand, GetObjectCommand, PutObjectCommand, type S3Client } from '@aws-sdk/client-s3'
import sharp from 'sharp'
import { validation } from '../errors'
import type { EnquiryPhotoStore, IncomingPhoto } from './enquiry-photos'

const maxBytes = 5 * 1024 * 1024

export async function cleanPhoto({ type, data }: IncomingPhoto) {
  const source = Buffer.from(data, 'base64')
  if (!source.length || source.length > maxBytes || source.toString('base64') !== data) {
    throw validation('Choose a photo up to 5 MB.')
  }
  try {
    const image = sharp(source, { limitInputPixels: 32_000_000, failOn: 'warning' })
    const meta = await image.metadata()
    if (!['jpeg', 'png', 'webp'].includes(meta.format) || type !== 'image/' + meta.format || (meta.pages ?? 1) !== 1) {
      throw new Error('Unsupported image')
    }
    // Full decode, auto-rotate and re-encode without EXIF, location, or trailing payloads.
    const clean = await image.rotate().resize(2400, 2400, { fit: 'inside', withoutEnlargement: true }).webp().toBuffer()
    if (clean.byteLength > maxBytes) throw new Error('Image too large')
    return clean
  } catch {
    throw validation('Choose a valid still JPEG, PNG or WebP up to 32 megapixels.')
  }
}

export function privatePhotos(client: S3Client, Bucket: string, secret: string): EnquiryPhotoStore {
  const options = () => ({ abortSignal: AbortSignal.timeout(5000) })
  return {
    async upload(Key, photo) {
      const Body = await cleanPhoto(photo)
      await client.send(new PutObjectCommand({ Bucket, Key, Body, ContentType: 'image/webp', CacheControl: 'private, no-store' }), options())
      return Body.length
    },
    async remove(Key) {
      await client.send(new DeleteObjectCommand({ Bucket, Key }), options())
    },
    async read(Key) {
      const { Body, ContentLength } = await client.send(new GetObjectCommand({ Bucket, Key }), options())
      if (!Body || !ContentLength || ContentLength > maxBytes) throw new Error('Photo unavailable')
      return Buffer.from(await Body.transformToByteArray())
    },
    token(org, path, until) {
      return createHmac('sha256', secret).update(`panel-view:${org}:${path}:${until}`).digest('hex')
    },
  }
}
