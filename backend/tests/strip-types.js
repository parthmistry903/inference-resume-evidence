// Lets Jest read TypeScript the same way Node does: by removing the types.
import { stripTypeScriptTypes } from 'node:module'

export default { process: (source) => ({ code: stripTypeScriptTypes(source) }) }
