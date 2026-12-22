// Dates and counts as people read them.
export const when = (date: string | Date) => new Date(date).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
export const count = (number: number, word: string) => `${number} ${word}${number === 1 ? '' : 's'}`
