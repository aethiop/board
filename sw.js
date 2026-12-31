// Offline first: what the page is made of lies in this browser, and it opens from there. When there is something newer it is fetched behind
// one's back, and is there the next time. What is on the boards does not come by here: that lies in IndexedDB.
// tools/site.mjs fills in the three lines below.
const VERSION = 'none'
const PAGE = []
const LIBS = []

const page = 'page ' + VERSION,
  libs = 'libs'
const fetched = async (cache, l) => {
  const c = await caches.open(cache),
    had = new Set((await c.keys()).map(r => r.url))
  await c.addAll(l.filter(u => !had.has(new URL(u, location).href)))
}

addEventListener('install', e => e.waitUntil(Promise.all([fetched(page, PAGE), fetched(libs, LIBS)]).then(() => skipWaiting())))
addEventListener('activate', e =>
  e.waitUntil(
    (async () => {
      for (const k of await caches.keys()) if (k !== page && k !== libs) await caches.delete(k)
      const c = await caches.open(libs)
      for (const r of await c.keys()) if (!LIBS.includes(r.url)) await c.delete(r)
      await clients.claim()
    })(),
  ),
)
addEventListener('fetch', e => {
  const { request: q } = e,
    url = new URL(q.url)
  if (q.method !== 'GET') return
  const own = url.origin === location.origin,
    what = own
      ? q.mode === 'navigate' && !url.pathname.includes('.')
        ? '/'
        : PAGE.includes(url.pathname) && url.pathname
      : LIBS.includes(url.href) && url.href
  if (what) e.respondWith(caches.open(own ? page : libs).then(async c => (await c.match(what)) ?? fetch(q)))
})
