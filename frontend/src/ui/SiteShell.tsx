// What the public pages share: the navbar with its two menus. The app has its own in pages/app/AppShell.tsx.
import type { ReactNode } from 'react'
import { Outlet, ScrollRestoration, useLocation } from 'react-router'
import { ButtonLink } from './Button.tsx'
import { Navbar } from './Navbar.tsx'
import { EvidencePicture, LedgerPicture, PipelinePicture, ResultsPicture, StackPicture, XRayPicture } from './pictures.tsx'

type MenuItem = { title: string; text: string; href: string; picture: ReactNode }

const menus: { title: string; items: MenuItem[] }[] = [
  {
    title: 'Product',
    items: [
      {
        title: 'X-ray',
        text: 'Text the PDF holds and the page never shows',
        href: '/#x-ray',
        picture: <XRayPicture />,
      },
      {
        title: 'Evidence',
        text: 'The exact line behind each answer',
        href: '/#quotes',
        picture: <EvidencePicture />,
      },
      {
        title: 'Ledger',
        text: 'Each step and decision, signed and chained',
        href: '/#decision',
        picture: <LedgerPicture />,
      },
    ],
  },
  {
    title: 'How it works',
    items: [
      {
        title: 'Pipeline',
        text: 'Five steps from a PDF to a decision',
        href: '/how#pipeline',
        picture: <PipelinePicture />,
      },
      {
        title: 'Results',
        text: 'What we measured, and what falls short',
        href: '/how#results',
        picture: <ResultsPicture />,
      },
      {
        title: 'Stack',
        text: 'Node.js, React, MongoDB, S3 and SQS, all in Docker',
        href: '/how#stack',
        picture: <StackPicture />,
      },
    ],
  },
]

export function SiteShell() {
  const { pathname } = useLocation()
  return (
    <>
      <Navbar home="/" menus={menus.map(({ title, items }) => ({ title, content: <Items items={items} /> }))} action={pathname !== '/login' && <ButtonLink to="/login">Open the demo</ButtonLink>} />
      <main>
        <Outlet />
      </main>
      <ScrollRestoration />
    </>
  )
}

function Items({ items }: { items: MenuItem[] }) {
  return (
    <ul className="grid gap-x-2 md:grid-cols-3">
      {items.map(({ title, text, href, picture }) => (
        <li key={title}>
          <a href={href} className="group block rounded-control py-2 md:p-3 md:hover:bg-sunken">
            <span data-tone="dark" className="mb-4 hidden overflow-hidden rounded-control bg-stage md:block">{picture}</span>
            <span className="block font-medium group-hover:text-film">{title}</span>
            <span className="block text-small text-muted">{text}</span>
          </a>
        </li>
      ))}
    </ul>
  )
}
