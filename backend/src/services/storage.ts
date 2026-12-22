// S3: the original files and page pictures, and the locked copies of the ledger.
import {
  CreateBucketCommand,
  DeleteObjectsCommand,
  GetObjectCommand,
  HeadBucketCommand,
  HeadObjectCommand,
  ListObjectsV2Command,
  ListObjectVersionsCommand,
  PutBucketCorsCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3'
import { getSignedUrl } from '@aws-sdk/s3-request-presigner'
import { config } from '../config.ts'
import type { FileStart } from '../../../shared/pdf.ts'
import type { LedgerRecord } from '../../../shared/types.ts'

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

export async function readPageImage(applicationId: string, page: number) {
  try {
    const { Body } = await s3.send(new GetObjectCommand({ Bucket: RAW, Key: `${applicationId}/page-${page}.png` }))
    return await Body!.transformToByteArray()
  } catch (error) {
    if ((error as Error).name === 'NoSuchKey') return undefined
    throw error
  }
}

// ---- Locked copies of the ledger ----

const copyKey = (seq: number) => `${seq}.json`

export async function hasCopy(seq: number) {
  try {
    await s3.send(new HeadObjectCommand({ Bucket: LEDGER, Key: copyKey(seq) }))
    return true
  } catch (error) {
    if ((error as Error).name === 'NotFound') return false
    throw error
  }
}

// COMPLIANCE: until the date passes nobody can delete this version, not even the owner of the account.
export const saveCopy = (record: LedgerRecord) =>
  s3.send(
    new PutObjectCommand({
      Bucket: LEDGER,
      Key: copyKey(record.seq),
      Body: JSON.stringify(record),
      ContentType: 'application/json',
      ObjectLockMode: 'COMPLIANCE',
      ObjectLockRetainUntilDate: new Date(Date.now() + config.LEDGER_RETENTION_DAYS * 24 * 60 * 60 * 1000),
    }),
  )

// Which copies exist: the oldest version of each. A later version could be a forgery, the first one can't be replaced.
export async function listCopies() {
  const oldest = new Map<number, string>()
  let from: { KeyMarker?: string; VersionIdMarker?: string } = {}
  for (;;) {
    const page = await s3.send(new ListObjectVersionsCommand({ Bucket: LEDGER, ...from }))
    // S3 lists the versions of one key from new to old, so the last one seen is the oldest.
    for (const { Key, VersionId } of page.Versions ?? []) oldest.set(parseInt(Key!), VersionId!)
    if (!page.IsTruncated) return oldest
    from = { KeyMarker: page.NextKeyMarker, VersionIdMarker: page.NextVersionIdMarker }
  }
}

export async function readCopy(seq: number, version: string) {
  const { Body } = await s3.send(new GetObjectCommand({ Bucket: LEDGER, Key: copyKey(seq), VersionId: version }))
  return JSON.parse(await Body!.transformToString()) as unknown
}
