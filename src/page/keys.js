import { G } from './state.js'

/* ---- keys ---- */
const KEYS = 'graph.keys',
  AT = 'graph.key'
const keys = {
  name: name => {
    const l = keys.all(),
      k = l.find(k => k.pub === G.pair.pub)
    if (k && k.name !== name) {
      k.name = name
      localStorage.setItem(KEYS, JSON.stringify(l))
    }
  },
  all: () => {
    try {
      return JSON.parse(localStorage.getItem(KEYS)) ?? []
    } catch {
      return []
    }
  },
  at: () => {
    const l = keys.all(),
      pub = localStorage.getItem(AT)
    return l.find(k => k.pub === pub) ?? l[0]
  },
}
/** Takes a key in, and goes by it from now on. */
function take(pair) {
  localStorage.setItem(KEYS, JSON.stringify([...keys.all().filter(k => k.pub !== pair.pub), pair]))
  localStorage.setItem(AT, pair.pub)
}
const PARTS = ['pub', 'priv', 'epub', 'epriv']
/** A pair of keys as one word, and back again. */
const wordOf = pair => PARTS.map(k => pair[k]).join('~')
function pairOf(s) {
  const w = /([\w-]{40,46}\.[\w-]{40,46}~[\w-]{40,46}~[\w-]{40,46}\.[\w-]{40,46}~[\w-]{40,46})/.exec(s)?.[1]
  if (w) return Object.fromEntries(w.split('~').map((v, i) => [PARTS[i], v]))
  try {
    const o = JSON.parse(s)
    return PARTS.every(k => typeof o[k] === 'string') ? Object.fromEntries(PARTS.map(k => [k, o[k]])) : undefined
  } catch {}
}

/** The keys whose boards go along to other devices, over the relay. */
const ALONG = 'graph.along',
  along = {
    all: () => {
      try {
        return JSON.parse(localStorage.getItem(ALONG)) ?? []
      } catch {
        return []
      }
    },
    has: pub => along.all().includes(pub),
    add: pub => localStorage.setItem(ALONG, JSON.stringify([...new Set([...along.all(), pub])])),
  }

export { along, KEYS, AT, keys, take, PARTS, wordOf, pairOf }
