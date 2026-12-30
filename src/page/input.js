// What the hands do, as streams.
import { filter, map, merge, scan, told } from '../flow.js'

const keydown = told(window, 'keydown'),
  keyup = told(window, 'keyup', true),
  touched = told(window, 'pointerdown', true)
/** Somebody comes back to the page, or goes back and forth in it. */
const wandered = told(window, 'popstate'),
  woke = merge(told(document, 'visibilitychange'), told(window, 'online'), told(window, 'focus'), told(window, 'pageshow'))
const left = told(window, 'pagehide')

/** Shift alone, pressed and let go, and again within a moment. */
const shifts = (was, e) => {
  if (e.key !== 'Shift') return { alone: false, once: 0 }
  if (e.type === 'keydown') return e.repeat ? was : { ...was, alone: !e.metaKey && !e.ctrlKey && !e.altKey, twice: false }
  if (!was.alone) return { ...was, twice: false }
  const now = performance.now()
  return now - was.once > 400 ? { alone: true, once: now } : { alone: true, once: 0, twice: true, on: e.target }
}
const twice = map(
  s => s.on,
  filter(s => s.twice, scan(shifts, { alone: false, once: 0 }, merge(told(window, 'keydown', true), keyup, touched))),
)

/** What a key means, by its name and what is held with it. */
const cmd = e => e.metaKey || e.ctrlKey,
  writes = e => !!e.target.closest?.('input, textarea, .write')

export { cmd, keydown, left, twice, wandered, woke, writes }
