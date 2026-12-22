// One JSON line per event. Pass IDs only: never a name, an email or resume text.
export function log(event: string, ids: Record<string, string | number | undefined> = {}, error?: unknown) {
  const stack = error instanceof Error ? error.stack : error
  console.log(JSON.stringify({ at: new Date(), event, ...ids, error: stack }))
}
