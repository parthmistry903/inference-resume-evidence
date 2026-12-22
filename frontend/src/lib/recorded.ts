// True on the public site, which has no server: `npm run build:snapshot` builds it from recorded answers.
export const recorded = import.meta.env.MODE === 'snapshot'
