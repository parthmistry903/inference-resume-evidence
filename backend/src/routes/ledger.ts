// Reading the ledger, and checking that nobody changed it.
import { Router } from 'express'
import { z } from 'zod'
import { checkInput } from '../http.ts'
import { ledger } from '../services/db.ts'
import { ledgerPublicKey } from '../services/keys.ts'
import { listRecords, verifyLedger } from '../services/ledger.ts'

export const ledgerRoutes = Router()

const Query = z.strictObject({ before: z.coerce.number().int().min(1).optional() })

ledgerRoutes.get('/ledger', async (req, res) => {
  const { before } = checkInput(Query, req.query)
  const [total, publicKey, records] = await Promise.all([ledger.countDocuments(), ledgerPublicKey(), listRecords(before)])
  res.json({ total, publicKey, records })
})

ledgerRoutes.get('/ledger/verify', async (_req, res) => {
  res.json(await verifyLedger())
})
