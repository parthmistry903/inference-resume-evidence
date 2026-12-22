// KMS: the master key that wraps each candidate's key, and the key that signs the ledger.
import {
  CreateAliasCommand,
  CreateKeyCommand,
  DescribeKeyCommand,
  KMSClient,
  type CreateKeyCommandInput,
} from '@aws-sdk/client-kms'
import { config } from '../config.ts'

export const VAULT_KEY = `alias/${config.AWS_NAME_PREFIX}-vault`
export const LEDGER_KEY = `alias/${config.AWS_NAME_PREFIX}-ledger`

export const kms = new KMSClient()

export async function createKeys() {
  await createKey(VAULT_KEY, { KeySpec: 'SYMMETRIC_DEFAULT', KeyUsage: 'ENCRYPT_DECRYPT' })
  await createKey(LEDGER_KEY, { KeySpec: 'ECC_NIST_P256', KeyUsage: 'SIGN_VERIFY' })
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
