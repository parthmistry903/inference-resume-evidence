// Reads the settings from environment variables and stops the program if one is wrong.
// The AWS SDK and firebase-admin read their own (AWS_REGION, AWS_ENDPOINT_URL, FIRESTORE_EMULATOR_HOST...).
import { z } from 'zod'

const Settings = z.object({
  MONGO_URL: z.string(),
  VAULT_URL: z.string().optional(), // only the API and the parser get the vault login
  AWS_NAME_PREFIX: z.string(), // starts the name of every bucket, queue and key
  S3_PUBLIC_URL: z.string().optional(), // S3 as the browser sees it, when that differs from AWS_ENDPOINT_URL
  WEB_ORIGIN: z.string().optional(), // API only: the site allowed to upload files
  WEBHOOK_SECRET: z.string().min(32).optional(), // API only
  FIREBASE_PROJECT_ID: z.string().optional(), // the parser never talks to Firebase
  LEDGER_RETENTION_DAYS: z.coerce.number().int().min(1).default(1), // how long a ledger copy can't be deleted
  // Worker only. Without a key the offline matcher is used.
  MODEL_BASE_URL: z.string().optional(),
  MODEL_NAME: z.string().optional(),
  MODEL_API_KEY: z.string().optional(),
  PORT: z.coerce.number().default(3000),
})

export const config = Settings.parse(process.env)
