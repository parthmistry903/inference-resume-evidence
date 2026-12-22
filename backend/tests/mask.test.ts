// Masking: who the person is must not get through, and ordinary words must not be hit.
import { expect, test } from '@jest/globals'
import type { Line } from '../../shared/types.ts'
import { mask } from '../src/engines/mask.ts'
import { textOf } from '../src/engines/sections.ts'

// One line of text per entry. The number is the letter size.
const page = (...rows: [string, number?][]): Line[] =>
  rows.map(([text, size = 10], row) => ({
    page: 1,
    words: text.split(' ').map((word, i) => ({ text: word, box: [i * 50, row * 30, i * 50 + 45, row * 30 + size] })),
  }))

function run(lines: Line[], knownName: string | null = null) {
  const { lines: masked, ...found } = mask(lines, knownName)
  return { text: masked.map(textOf), ...found }
}

test('a name is found under a larger title, and masked only as a whole word', () => {
  for (const title of ['RESUME', 'Curriculum Vitae', 'CV', 'Bio-data', 'Profile']) {
    const { text, name, nameFound } = run(page([title, 28], ['Dev Patel', 20], ['DevOps Engineer', 12], ['Dev built DevOps tools for dev teams.']))
    expect({ name, nameFound }).toEqual({ name: 'Dev Patel', nameFound: true })
    expect(text).toEqual([title, '[NAME] [NAME]', 'DevOps Engineer', '[NAME] built DevOps tools for dev teams.'])
  }
})

test('names in capitals, on two lines, next to other text, and with accents', () => {
  expect(run(page(['DEV PATEL', 20], ['Dev likes tea'])).text).toEqual(['[NAME] [NAME]', '[NAME] likes tea'])
  expect(run(page(['Ana', 24], ["O'Brien", 24], ['By Ana O’Brien'])).text).toEqual(['[NAME]', '[NAME]', 'By [NAME] [NAME]'])
  expect(run(page(['Resume of José García | Analyst', 20], ['Jose Garcia'])).text).toEqual(['Resume of [NAME] [NAME] | Analyst', '[NAME] [NAME]'])
})

test('without a name on the page, nameFound is false', () => {
  expect(run(page(['Senior Data Analyst', 20], ['Built dashboards']))).toMatchObject({ name: null, nameFound: false })
  // A guess that is not the largest text could be a company, so it is not trusted.
  expect(run(page(['Senior Data Analyst', 20], ['Bluefinch Retail', 12]))).toMatchObject({ nameFound: false })
  // The ATS sent a name, but the page shows another one that we could not find.
  expect(run(page(['Senior Data Analyst', 20], ['Dev P. Patel', 9]), 'Devendra Patel')).toMatchObject({ nameFound: false })
})

test('the name from the ATS and the name on the page are both masked', () => {
  const { text, name } = run(page(['Dev Patel', 20], ['Devendra Patel, analyst']), 'Devendra Patel')
  expect(name).toBe('Devendra Patel')
  expect(text).toEqual(['[NAME] [NAME]', '[NAME] [NAME], analyst'])
})

test('a name in another alphabet is masked and nothing else is', () => {
  const { text } = run(page(['Senior Data Analyst', 20], ['राज शर्मा built dashboards']), 'राज शर्मा')
  expect(text).toEqual(['Senior Data Analyst', '[NAME] [NAME] built dashboards'])
})

test('contact details become tokens that keep their place', () => {
  const lines = page(['Dev Patel', 20], ['dev.patel@mail.example | +91 98765 43210'], ['14 Station Road, Pune 411001 | github.com/devp'], ['Also devpatel92 on chat'])
  const { text, email, phone } = run(lines)
  expect(text.slice(1)).toEqual(['[EMAIL] | [PHONE]', '[ADDRESS] | [LINK]', 'Also [NAME] on chat'])
  expect({ email, phone }).toEqual({ email: 'dev.patel@mail.example', phone: '+91 98765 43210' })
  const address = mask(lines, null).lines[2]!.words[0]!
  expect(address).toEqual({ text: '[ADDRESS]', box: [0, 60, 245, 70] }) // covers all five words
})

test('other ways to write an address, a phone number and pronouns', () => {
  const { text } = run(page(['8 Mill Lane, Leeds LS1 4AB'], ['Springfield, IL 62704'], ['(415) 555-0130'], ['she/her'], ['They/them'], ['He led his team']))
  expect(text).toEqual(['[ADDRESS]', 'Springfield, [POSTCODE]', '[PHONE]', '[PRONOUN]/[PRONOUN]', '[PRONOUN]', '[PRONOUN] led [PRONOUN] team'])
})

test('graduation years go, and years of work stay', () => {
  const { text } = run(page(['Experience'], ['Analyst, 03/2019 - 04/2022'], ['Education'], ['BSc in Mathematics'], ['2013 – 2017']))
  expect(text).toEqual(['Experience', 'Analyst, 03/2019 - 04/2022', 'Education', 'BSc in Mathematics', '[YEAR] – [YEAR]'])
})

test('ordinary resume text is left alone', () => {
  const rows = ['Experience', 'Led 3 teams to close deals', 'Served 250000 users with Node.js and Socket.io', 'Moved the HIS system and passed the MS exam', 'Cut 200 ms from 2019 - 2021 2022 - 2023', 'Answered 1 200 calls']
  expect(run(page(...rows.map((row): [string] => [row]))).text).toEqual(rows)
})
