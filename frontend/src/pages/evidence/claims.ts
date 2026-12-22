// Everything the Evidence screen can point at: the quote behind a criterion, and each piece of hidden text.
// A claim has an id, so a row on the right and a mark on the page can find each other.
import type { Word } from '../../../../shared/types.ts'
import type { Card, Candidate } from '../../lib/api.ts'
import type { Box } from '../../ui/Film.tsx'

export type Tone = 'found' | 'partial' | 'hidden'
// `box` is the place on the film, `onPaper` the place on the page. They differ only for tiny hidden text.
export type Mark = { id: string; page: number; box: Box; onPaper: Box; tone: Tone }
type Size = { width: number; height: number }

export const hiddenId = (i: number) => `hidden-${i}`

// Where each claim is on the pages. A quote that runs over two lines has two marks.
export function marksOf({ results = [], hidden = [], pages = [], person }: Card): Mark[] {
  const quotes = results.flatMap(({ criterionId, status, page, boxes }) =>
    boxes.map((place): Mark => {
      const box = widen(place, 3, 0)
      return { id: criterionId, page: page!, box, onPaper: box, tone: status === 'PARTIAL' ? 'partial' : 'found' }
    }),
  )
  const found = hidden.map(({ page, box }, i): Mark => {
    const size = pages[page - 1]!
    return { id: hiddenId(i), page, box: widen(readable({ text: person.hiddenText[i] ?? '', box }, size).box, 3, 2), onPaper: widen(inside(box, size), 3, 2), tone: 'hidden' }
  })
  return [...quotes, ...found]
}

const widen = ([x0, y0, x1, y1]: Box, x: number, y: number): Box => [x0 - x, y0 - y, x1 + x, y1 + y]

// Text outside the page is moved to its nearest edge, or nobody could see where it is.
function inside([x0, y0, x1, y1]: Box, { width, height }: Size): Box {
  const x = Math.max(6, Math.min(x0, width - (x1 - x0) - 6))
  const y = Math.max(5, Math.min(y0, height - (y1 - y0) - 5))
  return [x, y, x + x1 - x0, y + y1 - y0]
}

// Tiny hidden text is drawn larger on the film. Otherwise it would stay unreadable there too.
export function readable({ text, box }: Word, page: Size): Word {
  const [x0, y0, , y1] = box
  const tiny = y1 - y0 < 6
  return { text, box: inside(tiny ? [x0, y0, x0 + text.length * 4.2, y0 + 9] : box, page) }
}

// The quote that is highest on the page. The screen points at it before anybody has chosen one.
export const firstOf = (marks: Mark[]) => marks.toSorted((a, b) => Number(a.tone === 'hidden') - Number(b.tone === 'hidden') || a.page - b.page || a.box[1] - b.box[1])[0]?.id

// The next resume that waits, in order of arrival and starting again from the top. One nobody has looked at comes first.
// shortcut: knows the first 50 that wait, ask the API for the next one if a job ever gets stuck behind 50 on hold
export function nextOf(waiting: Candidate[], current: Pick<Card, '_id' | 'createdAt'>) {
  const place = ({ _id, createdAt }: Pick<Card, '_id' | 'createdAt'>) => createdAt + _id
  const others = waiting.filter(({ _id }) => _id !== current._id)
  const fresh = others.filter(({ decision }) => !decision)
  const list = fresh.length ? fresh : others
  return list.find((one) => place(one) > place(current)) ?? list[0]
}
