// The frame around the app: only for people who are signed in. Its navbar lists the jobs inside the bar.
import { QueryClientProvider } from '@tanstack/react-query'
import { Link, Navigate, Outlet, ScrollRestoration, useLocation } from 'react-router'
import { useJobs } from '../../lib/api.ts'
import { signOut, useSession } from '../../lib/auth.ts'
import { queryClient } from '../../lib/queryClient.ts'
import { Button } from '../../ui/Button.tsx'
import { Navbar } from '../../ui/Navbar.tsx'
import { Problem } from '../../ui/States.tsx'
import { recorded } from '../../lib/recorded.ts'
import { RecordingNote } from './RecordingNote.tsx'

const roles: Record<string, string> = { admin: 'Talent lead', recruiter: 'Recruiter' }

export function AppShell() {
  const session = useSession()
  const { pathname } = useLocation()
  if (session === undefined) return null // for a moment, while Firebase looks for an earlier login
  if (!session) return <Navigate to="/login" replace />
  const role = roles[String(session.role)]

  return (
    <QueryClientProvider client={queryClient}>
      <Navbar
        home="/app"
        links={[
          { title: 'Overview', to: '/app' },
          { title: 'Ledger', to: '/app/ledger' },
        ]}
        menus={[
          { title: 'Jobs', content: role ? <JobsMenu /> : null },
          { title: role ?? 'Account', content: <Account email={session.email} /> },
        ]}
      />
      {/* The key makes each page rise in as it opens */}
      <main key={pathname} className="page min-h-dvh animate-rise pt-28 pb-18">
        {recorded && <RecordingNote />}
        {role ? <Outlet /> : <Problem error={new Error('This account has no role yet, so it can’t open anything. Ask a talent lead for one.')} />}
      </main>
      <ScrollRestoration />
    </QueryClientProvider>
  )
}

function JobsMenu() {
  const { data: jobs = [] } = useJobs()
  const open = jobs.filter(({ status }) => status === 'OPEN')
  return (
    <>
      <ul className="grid gap-x-2 md:grid-cols-3">
        {open.slice(0, 6).map(({ _id, title, applications: { READY = 0 } }) => (
          <li key={_id}>
            <Link to={`/app/jobs/${_id}`} className="group flex items-baseline justify-between gap-3 rounded-control py-2 md:p-3 md:hover:bg-sunken">
              <span className="font-medium group-hover:text-film">{title}</span>
              <span className="text-small text-muted">{READY} waiting</span>
            </Link>
          </li>
        ))}
      </ul>
      <Link to="/app/jobs" className="label mt-2 inline-block py-2 hover:text-film md:px-3">
        All jobs
      </Link>
    </>
  )
}

function Account({ email }: { email: string }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-4 md:p-3">
      <p>
        <span className="block text-small text-muted">Signed in as</span>
        {email}
      </p>
      <Button look="outline" onClick={() => void signOut()}>
        Sign out
      </Button>
    </div>
  )
}
