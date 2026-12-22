// KMS: the master key that wraps each candidate's key, the key that signs the ledger, and the key for hashing names.
import {
  CreateAliasCommand,
  CreateKeyCommand,
  DecryptCommand,
  DescribeKeyCommand,
  GenerateDataKeyCommand,
  GenerateMacCommand,
  GetPublicKeyCommand,
  KMSClient,
  SignCommand,
  type CreateKeyCommandInput,
} from '@aws-sdk/client-kms'
import { config } from '../config.ts'

export const VAULT_KEY = `alias/${config.AWS_NAME_PREFIX}-vault`
export const LEDGER_KEY = `alias/${config.AWS_NAME_PREFIX}-ledger`
const HASH_KEY = `alias/${config.AWS_NAME_PREFIX}-hash`

export const kms = new KMSClient()

export async function createKeys() {
  await createKey(VAULT_KEY, { KeySpec: 'SYMMETRIC_DEFAULT', KeyUsage: 'ENCRYPT_DECRYPT' })
  await createKey(LEDGER_KEY, { KeySpec: 'ECC_NIST_P256', KeyUsage: 'SIGN_VERIFY' })
  await createKey(HASH_KEY, { KeySpec: 'HMAC_256', KeyUsage: 'GENERATE_VERIFY_MAC' })
}

// A new key for one candidate, already wrapped by the master key. Only the wrapped form is ever stored.
export async function newWrappedKey() {
  const { CiphertextBlob } = await kms.send(new GenerateDataKeyCommand({ KeyId: VAULT_KEY, KeySpec: 'AES_256' }))
  return Buffer.from(CiphertextBlob!).toString('base64')
}

export async function unwrapKey(wrappedKey: string) {
  const { Plaintext } = await kms.send(new DecryptCommand({ KeyId: VAULT_KEY, CiphertextBlob: Buffer.from(wrappedKey, 'base64') }))
  return Plaintext!
}

// The same text always gives the same hash, but without the key nobody can test guesses against it.
export async function keyedHash(text: string) {
  const { Mac } = await kms.send(new GenerateMacCommand({ KeyId: HASH_KEY, MacAlgorithm: 'HMAC_SHA_256', Message: Buffer.from(text) }))
  return Buffer.from(Mac!).toString('hex')
}

// Signs with the key that never leaves KMS. Returns base64.
export async function signText(text: string) {
  const { Signature } = await kms.send(
    new SignCommand({ KeyId: LEDGER_KEY, MessageType: 'RAW', SigningAlgorithm: 'ECDSA_SHA_256', Message: Buffer.from(text) }),
  )
  return toP1363(Signature!).toString('base64')
}

export async function ledgerPublicKey() {
  const { PublicKey } = await kms.send(new GetPublicKeyCommand({ KeyId: LEDGER_KEY }))
  return Buffer.from(PublicKey!).toString('base64')
}

// A signature is two numbers, r and s. KMS writes them as DER: 0x30, length, then 0x02, length, number, twice.
// Browsers want exactly 32 bytes of r followed by 32 bytes of s (P1363).
export function toP1363(der: Uint8Array) {
  const rLength = der[3]!
  const r = der.subarray(4, 4 + rLength)
  const s = der.subarray(4 + rLength + 2)
  // DER drops leading zeros, or adds one, so fill up to 32 bytes and keep the last 32.
  return Buffer.concat([r, s].map((number) => Buffer.concat([Buffer.alloc(32), number]).subarray(-32)))
}

async function createKey(alias: string, settings: CreateKeyCommandInput) {
  try {
    await kms.send(new DescribeKeyCommand({ KeyId: alias }))
  } catch (error) {
    if ((error as Error).name !== 'NotFoundException') throw error
    const { KeyMetadata } = await kms.send(new CreateKeyCommand(settings))
    await kms.send(new CreateAliasCommand({ AliasName: alias, TargetKeyId: KeyMetadata!.KeyId }))
  }
}
