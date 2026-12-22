// Sign in: two demo accounts with one click each, or an email and a password.
import { useState, type FormEvent } from 'react'
import { Navigate } from 'react-router'
import { signIn, useSession } from '../lib/auth.ts'
import { recorded } from '../lib/recorded.ts'
import { Button } from '../ui/Button.tsx'
import { Icon } from '../ui/Icon.tsx'
import { Logo } from '../ui/Logo.tsx'

const demos = [
  { role: 'Talent lead', email: 'admin@inference.example', text: 'Creates jobs and sets the criteria' },
  { role: 'Recruiter', email: 'recruiter@inference.example', text: 'Adds resumes and decides' },
]
const field = 'mt-1.5 block h-11 w-full rounded-control border border-line bg-surface px-3 hover:border-muted'

export function Login() {
  const session = useSession()
  const [problem, setProblem] = useState('')
  const [busy, setBusy] = useState(false)
  if (session) return <Navigate to="/app" replace />

  async function enter(email: string, password: string) {
    setBusy(true)
    setProblem('')
    try {
      await signIn(email, password)
    } catch (error) {
      const { code } = error as { code?: string }
      if (code === 'auth/network-request-failed') setProblem('The sign-in service did not answer. Check that it is running, then try again.')
      else if (code === 'auth/too-many-requests') setProblem('Too many attempts. Wait a few minutes, then try again.')
      else setProblem('That email and password don’t match an account.')
      setBusy(false)
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    void enter(form.get('email') as string, form.get('password') as string)
  }

  return (
    <div className="grid min-h-dvh place-items-center px-4 pt-28 pb-12">
      <title>Sign in · Inference</title>
      <div className="w-full max-w-md animate-rise">
        <Logo className="mx-auto h-14" />
        <h1 className="mt-7 text-center text-title">Who’s reading today?</h1>
        <p className="mt-2 text-center text-muted">Choose a demo account. No password needed.</p>

        <div className="mt-9 grid gap-2">
          {demos.map(({ role, email, text }) => (
            <button
              key={email}
              type="button"
              disabled={busy}
              onClick={() => void enter(email, import.meta.env.VITE_DEMO_PASSWORD as string)}
              className="group flex items-center gap-4 rounded-panel border border-line bg-surface p-5 text-left hover:border-film disabled:cursor-wait"
            >
              <span className="flex-1">
                <span className="block text-panel">{role}</span>
                <span className="text-muted">{text}</span>
              </span>
              <Icon name="arrow" className="size-5 text-muted transition-[translate,color] duration-180 group-hover:translate-x-1 group-hover:text-film" />
            </button>
          ))}
        </div>

        {!recorded && <details className="group mt-6 text-center">
          <summary className="inline-flex cursor-pointer list-none items-center gap-2 rounded-control p-2 text-muted hover:text-ink">
            Use your own account
            <Icon name="chevron" className="size-3 transition-transform duration-180 group-open:rotate-180" />
          </summary>
          <form onSubmit={submit} className="mt-4 grid animate-rise gap-4 text-left">
            <label>
              Email
              <input name="email" type="email" autoComplete="username" required className={field} />
            </label>
            <label>
              Password
              <input name="password" type="password" autoComplete="current-password" required className={field} />
            </label>
            <Button type="submit" disabled={busy}>
              {busy ? 'Signing in…' : 'Sign in'}
            </Button>
          </form>
        </details>}
        <p role="alert" className="mt-4 text-center text-hidden">
          {problem}
        </p>
      </div>
    </div>
  )
}
