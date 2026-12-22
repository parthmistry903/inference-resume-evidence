// The time limit of the parser. A hostile PDF can keep MuPDF busy for minutes with nothing but drawing work.
import { afterAll, expect, test } from '@jest/globals'
import { PDFDocument } from 'pdf-lib'
import { readInTime, stopReading } from '../src/engines/thread.ts'
import { PDF, PERSON } from './resume.ts'

afterAll(stopReading)

test('a file that takes too long is stopped, and the next one is read as usual', async () => {
  const document = await PDFDocument.create()
  const page = document.addPage()
  for (let i = 0; i < 20_000; i++) page.drawCircle({ x: 300, y: 400, size: 300, opacity: 0.01 })
  const slow = await document.save()

  const started = Date.now()
  const [stopped, next] = await Promise.all([readInTime(slow, null, 3), readInTime(PDF, PERSON.name)])
  expect(stopped).toBe('The file takes too long to read')
  expect(next).toMatchObject({ masked: { nameFound: true, email: PERSON.email } })
  expect(Date.now() - started).toBeLessThan(15_000)
})
