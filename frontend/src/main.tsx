// Starts the site and says which address shows which page. The app's pages load only when somebody opens them.
import { createRoot } from 'react-dom/client'
import { createBrowserRouter, RouterProvider } from 'react-router'
import { Landing } from './pages/landing/Landing.tsx'
import { NotFound } from './pages/NotFound.tsx'
import { SiteShell } from './ui/SiteShell.tsx'
import './theme.css'

const router = createBrowserRouter([
  {
    element: <SiteShell />,
    HydrateFallback: () => null,
    children: [
      { path: '/', element: <Landing /> },
      { path: '/how', lazy: async () => ({ Component: (await import('./pages/how/How.tsx')).How }) },
      { path: '/xray', lazy: async () => ({ Component: (await import('./pages/xray/XRay.tsx')).XRay }) },
      { path: '/login', lazy: async () => ({ Component: (await import('./pages/Login.tsx')).Login }) },
      { path: '*', element: <NotFound /> },
    ],
  },
  {
    path: '/app',
    HydrateFallback: () => null,
    lazy: async () => ({ Component: (await import('./pages/app/AppShell.tsx')).AppShell }),
    children: [
      { index: true, lazy: async () => ({ Component: (await import('./pages/app/Overview.tsx')).Overview }) },
      { path: 'ledger', lazy: async () => ({ Component: (await import('./pages/ledger/Ledger.tsx')).Ledger }) },
      { path: 'jobs', lazy: async () => ({ Component: (await import('./pages/jobs/Jobs.tsx')).Jobs }) },
      { path: 'applications/:id', lazy: async () => ({ Component: (await import('./pages/evidence/EvidencePage.tsx')).EvidencePage }) },
      { path: 'jobs/:id', lazy: async () => ({ Component: (await import('./pages/job/JobPage.tsx')).JobPage }) },
    ],
  },
])

createRoot(document.getElementById('root')!).render(<RouterProvider router={router} />)

// Visit counter, only on the live address. It never sees a file.
if (location.hostname === 'inference.parthmistry.me') document.head.append(Object.assign(document.createElement('script'), { src: '/v/v.js', async: true }))
