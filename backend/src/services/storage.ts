// S3: the original files and page pictures, and later the locked ledger copies.
import {
  CreateBucketCommand,
  DeleteObjectsCommand,
  GetObjectCommand,
  HeadBucketCommand,
  ListObjectsV2Command,
  PutBucketCorsCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3'
import { getSignedUrl } from '@aws-sdk/s3-request-presigner'
import { config } from '../config.ts'
import type { FileStart } from '../engines/pdf.ts'

export const RAW = `${config.AWS_NAME_PREFIX}-raw`
const LEDGER = `${config.AWS_NAME_PREFIX}-ledger`
const UPLOAD_LINK_SECONDS = 5 * 60

export const s3 = new S3Client({ forcePathStyle: true })

// Upload links are opened by the browser, so they must be signed for the address the browser uses.
// WHEN_REQUIRED: otherwise the SDK signs the checksum of an empty file into the link.
const publicS3 = new S3Client({
  forcePathStyle: true,
  endpoint: config.S3_PUBLIC_URL,
  requestChecksumCalculation: 'WHEN_REQUIRED',
})

export const pdfKey = (applicationId: string) => `${applicationId}/resume.pdf`

export async function createBuckets() {
  await createBucket(RAW, false)
  await createBucket(LEDGER, true)
  await s3.send(
    new PutBucketCorsCommand({
      Bucket: RAW,
      CORSConfiguration: {
        CORSRules: [{ AllowedOrigins: [config.WEB_ORIGIN!], AllowedMethods: ['PUT'], AllowedHeaders: ['*'] }],
      },
    }),
  )
}

async function createBucket(name: string, locked: boolean) {
  try {
    await s3.send(new HeadBucketCommand({ Bucket: name }))
  } catch (error) {
    if ((error as Error).name !== 'NotFound') throw error
    await s3.send(new CreateBucketCommand({ Bucket: name, ObjectLockEnabledForBucket: locked }))
  }
}

export const pingStorage = () => s3.send(new HeadBucketCommand({ Bucket: RAW }))

// The size is part of the signature, so the link can't be used for a bigger file.
export const uploadLink = (applicationId: string, size: number) =>
  getSignedUrl(
    publicS3,
    new PutObjectCommand({ Bucket: RAW, Key: pdfKey(applicationId), ContentLength: size }),
    { expiresIn: UPLOAD_LINK_SECONDS },
  )

export const savePdf = (applicationId: string, bytes: Uint8Array) =>
  s3.send(new PutObjectCommand({ Bucket: RAW, Key: pdfKey(applicationId), Body: bytes }))

export const savePage = (applicationId: string, page: number, png: Uint8Array) =>
  s3.send(new PutObjectCommand({ Bucket: RAW, Key: `${applicationId}/page-${page}.png`, Body: png, ContentType: 'image/png' }))

// Deletes the PDF and its page pictures: at most 11 files, so one list is always enough.
export async function deleteFiles(applicationId: string) {
  const { Contents } = await s3.send(new ListObjectsV2Command({ Bucket: RAW, Prefix: `${applicationId}/` }))
  if (!Contents?.length) return
  const { Errors } = await s3.send(new DeleteObjectsCommand({ Bucket: RAW, Delete: { Objects: Contents.map(({ Key }) => ({ Key })) } }))
  if (Errors?.length) throw new Error(`Could not delete ${Errors.length} files`) // S3 answers "OK" even then
}

// Reads only the first five bytes. The answer also carries the full size.
export async function peekPdf(applicationId: string): Promise<FileStart | undefined> {
  try {
    const { Body, ContentRange } = await s3.send(
      new GetObjectCommand({ Bucket: RAW, Key: pdfKey(applicationId), Range: 'bytes=0-4' }),
    )
    return { start: await Body!.transformToByteArray(), size: Number(ContentRange!.split('/')[1]) }
  } catch (error) {
    // InvalidRange: the file is empty
    if (['NoSuchKey', 'InvalidRange'].includes((error as Error).name)) return undefined
    throw error
  }
}

export async function readPdf(applicationId: string) {
  const { Body } = await s3.send(new GetObjectCommand({ Bucket: RAW, Key: pdfKey(applicationId) }))
  return Body!.transformToByteArray()
}
