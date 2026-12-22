// The public site has no accounts. A visitor is the talent lead at once, and can sign out and choose the other role.
import { useSyncExternalStore } from 'react'
import { queryClient } from '../queryClient.ts'

type Session = { email: string; role: 'admin' | 'recruiter' }
const sessionOf = (role: Session['role']): Session => ({ email: `${role}@inference.example`, role })

let session: Session | null = sessionOf('admin')
const listeners = new Set<() => void>()

function change(next: Session | null) {
  session = next
  listeners.forEach((listener) => listener())
}
function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export const currentRole = () => session?.role
export const useSession = () => useSyncExternalStore(subscribe, () => session)
export const signIn = (email: string) => Promise.resolve(change(sessionOf(email.startsWith('admin') ? 'admin' : 'recruiter')))

export function signOut() {
  change(null)
  queryClient.clear()
  return Promise.resolve()
}
