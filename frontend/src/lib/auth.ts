// Firebase login, pointed at the local emulator.
import { initializeApp } from 'firebase/app'
import { connectAuthEmulator, getAuth } from 'firebase/auth'

const app = initializeApp({ apiKey: 'local', projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID as string })
export const auth = getAuth(app)
connectAuthEmulator(auth, 'http://localhost:9099', { disableWarnings: true })
