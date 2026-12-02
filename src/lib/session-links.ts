/** A session id as it appears in join links (`randomId`: 16 characters base64url). */
const SESSION_ID = /^[A-Za-z0-9_-]{16}$/

/**
 * The session id of a join link (`…/s/<id>`), as pasted or scanned; null when the text is not one.
 * With `origin`, only links to that origin count.
 */
export function sessionIdOf(text: string, origin?: string): string | null {
    let url: URL
    try {
        url = new URL(text.trim())
    } catch {
        return null
    }
    if (origin !== undefined && url.origin !== origin) return null
    const [, s, id, ...rest] = url.pathname.split("/")
    return s === "s" && id && SESSION_ID.test(id) && rest.length === 0 ? id : null
}
