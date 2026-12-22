// A complete invented resume, and the answers that belong to it.
import { makeResume, planClean } from '../src/seed/resumes.ts'

const first = await makeResume(planClean('tests', 1)[0]!)
export const PDF = Buffer.from(first.pdf)
export const PERSON = first.key.contact
