import { END, range } from '../store.js'

/* ---- what this browser keeps itself ---- */
function drawer() {
  const db = new Promise((ok, no) => {
    const r = indexedDB.open('graph', 1)
    r.onupgradeneeded = () => r.result.createObjectStore('atoms', { keyPath: ['soul', 'key'] })
    r.onsuccess = () => ok(r.result)
    r.onerror = () => no(r.error)
  }).catch(() => {})
  let wait = [],
    soon
  const flush = async () => {
    const l = wait,
      d = await db
    wait = []
    soon = undefined
    if (!d) return
    await new Promise(ok => {
      const t = d.transaction('atoms', 'readwrite', { durability: 'relaxed' }),
        s = t.objectStore('atoms')
      for (const a of l) {
        const r = s.get([a.soul, a.key])
        r.onsuccess = () => {
          const o = r.result
          if (!o || o.state < a.state || (o.state === a.state && o.val !== a.val)) s.put(a)
        }
      }
      t.oncomplete = t.onerror = t.onabort = () => ok()
    })
  }
  const all = async (a, b) => {
    const d = await db
    if (!d) return []
    await soon
    return new Promise(ok => {
      const r = d.transaction('atoms').objectStore('atoms').getAll(IDBKeyRange.bound(a, b))
      r.onsuccess = () => ok(r.result)
      r.onerror = () => ok([])
    })
  }
  return {
    put(soul, key, val, state) {
      wait.push({ soul, key, val, state })
      return (soon ??= new Promise(ok => setTimeout(ok, 5)).then(flush))
    },
    read(soul, at) {
      const [a, b] = typeof at === 'string' ? [at, at] : range(at)
      return all([soul, a], [soul, b])
    },
    mine(pub) {
      return all([`~${pub}/`, ''], [`~${pub}/${END}`, END])
    },
  }
}

export { drawer }
