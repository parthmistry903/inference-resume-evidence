// Creates the two demo users. Safe to run again.
import { auth } from '../services/firebase.ts'

const password = process.env.DEMO_PASSWORD
if (!password) throw new Error('DEMO_PASSWORD is missing')

for (const role of ['admin', 'recruiter']) {
  const uid = `demo-${role}`
  const account = { email: `${role}@inference.example`, password }
  await auth.updateUser(uid, account).catch(() => auth.createUser({ uid, ...account }))
  await auth.setCustomUserClaims(uid, { role })
}
console.log('Demo users are ready')
process.exit()
