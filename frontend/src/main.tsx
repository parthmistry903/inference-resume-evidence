// A bare page for now: sign in, then see whether every service is up. P4 replaces it.
import { onAuthStateChanged, signInWithEmailAndPassword, signOut, type User } from 'firebase/auth'
import { useEffect, useState, type FormEvent } from 'react'
import { createRoot } from 'react-dom/client'
import { auth } from './lib/auth.ts'

function SignIn() {
  const [error, setError] = useState('')

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    try {
      await signInWithEmailAndPassword(auth, form.get('email') as string, form.get('password') as string)
    } catch {
      setError('That email and password do not match an account.')
    }
  }

  return (
    <form onSubmit={(event) => void submit(event)}>
      <p>
        <label>
          Email <input name="email" type="email" autoComplete="username" required />
        </label>
      </p>
      <p>
        <label>
          Password <input name="password" type="password" autoComplete="current-password" required />
        </label>
      </p>
      <button>Sign in</button>
      <p role="alert">{error}</p>
    </form>
  )
}

function Health({ user }: { user: User }) {
  const [health, setHealth] = useState('Checking…')

  useEffect(() => {
    fetch('/health')
      .then((response) => response.json())
      .then((body) => setHealth(JSON.stringify(body, null, 2)))
      .catch(() => setHealth('The API did not answer.'))
  }, [])

  return (
    <>
      <p>
        Signed in as {user.email} <button onClick={() => void signOut(auth)}>Sign out</button>
      </p>
      <pre>{health}</pre>
    </>
  )
}

function App() {
  const [user, setUser] = useState<User | null>()
  useEffect(() => onAuthStateChanged(auth, setUser), [])
  if (user === undefined) return null // Firebase is still checking for an earlier login
  return (
    <main>
      <h1>Inference</h1>
      {user ? <Health user={user} /> : <SignIn />}
    </main>
  )
}

createRoot(document.getElementById('root')!).render(<App />)
