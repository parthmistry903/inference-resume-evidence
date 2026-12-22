// Firebase login, pointed at the local emulator. `session` is who is signed in, for the whole site.
import { initializeApp } from 'firebase/app'
import { connectAuthEmulator, getAuth, onAuthStateChanged, signInWithEmailAndPassword } from 'firebase/auth'
import { useSyncExternalStore } from 'react'
import { queryClient } from './queryClient.ts'

export const app = initializeApp({ apiKey: 'local', projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID as string })
const auth = getAuth(app)
connectAuthEmulator(auth, 'http://localhost:9099', { disableWarnings: true })

type Session = { email: string; role: unknown } // the server decides what a role may do; the site only hides buttons
let session: Session | null | undefined // undefined: Firebase is still checking for an earlier login
const listeners = new Set<() => void>()

onAuthStateChanged(auth, (user) => {
  void (async () => {
    session = user && { email: user.email!, role: (await user.getIdTokenResult()).claims.role }
    listeners.forEach((listener) => listener())
  })()
})

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export const useSession = () => useSyncExternalStore(subscribe, () => session)
export const signIn = (email: string, password: string) => signInWithEmailAndPassword(auth, email, password)

export async function signOut() {
  await auth.signOut()
  queryClient.clear() // the next person must not see what this one loaded
}

export const idToken = () => auth.currentUser?.getIdToken()
