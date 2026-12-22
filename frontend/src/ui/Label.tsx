// A small solid label in mono capitals, above a heading.
export function Label({ children }: { children: string }) {
  return <p className="label mb-5 w-fit rounded-control bg-ink px-2 py-1 font-medium text-ground">{children}</p>
}
