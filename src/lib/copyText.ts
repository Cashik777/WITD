// navigator.clipboard?.writeText(...).then(...) throws when
// navigator.clipboard is undefined — optional chaining just makes the whole
// call resolve to undefined, and undefined has no .then. That's a real dead
// end on browsers/contexts without the Clipboard API (some mobile in-app
// webviews), so this falls back to the old execCommand('copy') trick via a
// hidden textarea, and never throws either way.
export async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text)
      return true
    }
  } catch {
    // fall through to the legacy path below
  }
  try {
    const textarea = document.createElement('textarea')
    textarea.value = text
    textarea.style.position = 'fixed'
    textarea.style.opacity = '0'
    document.body.appendChild(textarea)
    textarea.focus()
    textarea.select()
    const ok = document.execCommand('copy')
    document.body.removeChild(textarea)
    return ok
  } catch {
    return false
  }
}
