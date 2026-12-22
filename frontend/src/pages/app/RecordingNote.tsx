// The note at the top of the app on the public site: what is recorded, what is live, and what happens to changes.
import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router'
import { api } from '../../lib/api.ts'

type Answer = { recordedAt: string; commit: string; readBy: string[] }

export function RecordingNote() {
  const { data } = useQuery({ queryKey: ['recording'], queryFn: () => api<Answer>('GET', '/recording'), staleTime: Infinity })
  if (!data) return null
  const models = data.readBy.filter((name) => name !== 'offline')
  const day = new Date(data.recordedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })
  return (
    <aside aria-label="About this public site" className="mb-6 flex flex-wrap items-baseline justify-between gap-x-8 gap-y-2 rounded-panel border border-line bg-film-soft px-4 py-3 text-small">
      <p className="max-w-[140ch]">
        <span className="font-medium">You are looking at a recording.</span> The real backend produced this data on {day}, at commit <span className="font-mono">{data.commit}</span>.{' '}
        {models.length ? `${models.join(', ')} found the quotes.` : 'Its keyword matcher found the quotes, not an AI model.'} What you change is worked out in this tab and gone when you reload.
      </p>
      <Link to="/xray" className="label hover:text-film">
        X-ray your own PDF
      </Link>
    </aside>
  )
}
