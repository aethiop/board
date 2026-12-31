// The beginning: the keys, the store of this browser, GUN on top of it, and then the page.
import { graph } from '../graph.js'
import { GUN, outside } from '../libs.js'
import { handOver, joinOf } from '../relay.js'
import { BETWEEN, gunOn } from '../store.js'
import { drawer } from './drawer.js'
import { left, woke } from './input.js'
import { along, keys, pairOf, take } from './keys.js'
import { leaving, news, peer, setG } from './state.js'

/** The page came from a computer of one's own, and not from the site. */
const own = document.documentElement.hasAttribute('data-peer')
// ariob.org/board/paper is the same as ariob.org/#/board/paper.
if (location.pathname !== '/' && !location.pathname.includes('.'))
  history.replaceState(null, '', '/' + (location.hash || '#' + location.pathname))
const hash = location.hash

/** GUN and SEA, exactly those that were looked at. */
const program = async () =>
  (
    await Promise.all(
      Object.entries(GUN).map(async ([path, is]) => {
        const r = await fetch(own ? path : outside(path), { integrity: 'sha256-' + is })
        if (!r.ok) throw new Error(path)
        return r.text()
      }),
    )
  ).join(BETWEEN)
/** Over plain http the browser gives no crypto. */
const secrets = async () => {
  if (!crypto.subtle) Object.defineProperty(crypto, 'subtle', { value: (await import('./crypto.js')).subtle })
}

/** Whoever shuts the page in the middle of a word finds that word again the next time. */
const halfWords = G => {
  const at = 'graph.left ' + G.pair.pub,
    words = localStorage.getItem(at)
  left.on(() => {
    leaving()
    const l = G.left()
    if (l.length) localStorage.setItem(at, JSON.stringify(l))
  })
  if (!words) return
  const go = () => {
    off()
    clearTimeout(late)
    localStorage.removeItem(at)
    for (const p of JSON.parse(words)) {
      if (!p.in && !G.boards.has(p.board)) void G.board({ id: p.board, name: 'My board' })
      G.again(p)
    }
  }
  const off = news.on(() => {
      if (G.ready()) go()
    }),
    late = setTimeout(go, 3000)
}
/** The computer of one's own: what was written while it was away is handed over as soon as it is there. */
const withPeer = ({ gun, atoms }, pub) => {
  const root = gun._,
    nothing = () => news(new Set())
  root.on('hi', async function (p) {
    this.to.next(p)
    peer.on = true
    nothing()
    const there = await fetch('/have/' + pub)
      .then(r => r.json())
      .catch(() => {})
    if (there) void handOver(root, atoms, pub, there, p)
  })
  root.on('bye', function (p) {
    this.to.next(p)
    peer.on = false
    setTimeout(nothing, 2500)
  })
  void fetch('/about')
    .then(r => r.json())
    .then(
      a => {
        Object.assign(peer, a, { own: true })
        nothing()
      },
      () => {},
    )
}
/** The part of the window one can see. Safari pushes the page up for its keyboard, and forgets to take it down again. */
const room = () => {
  const vv = visualViewport,
    s = document.documentElement.style
  s.setProperty('--up', `${Math.round(vv.offsetTop)}px`)
  s.setProperty('--high', `${Math.round(vv.height)}px`)
  if (scrollY && vv.height > innerHeight - 80) scrollTo(0, 0)
}

/**
 * From the second time on the page opens without any connection. Something newer is fetched behind one's back, and taken where nobody
 * sees it: when one has only just come and touched nothing, or when one has gone somewhere else for a moment. Never while somebody writes.
 */
const newest = async invited => {
  const sw = navigator.serviceWorker,
    before = sw.controller,
    of = await sw.register('/sw.js'),
    here = { newer: false, touched: !!invited }
  const anew = () => {
    if (here.newer && !document.querySelector('.draft, .ProseMirror-focused, input:focus')) location.reload()
  }
  for (const what of ['pointerdown', 'keydown', 'wheel'])
    addEventListener(what, () => (here.touched = true), { once: true, capture: true, passive: true })
  sw.addEventListener('controllerchange', () => {
    here.newer = !!before
    if (document.hidden || !here.touched) anew()
  })
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) void of.update().catch(() => {})
    // What was written last is put away first.
    else setTimeout(() => document.hidden && anew(), 1200)
  })
}

async function begin() {
  // A key or a link in the address is taken in and gone from there at once. What stands behind the # never went over the network.
  const given = hash.startsWith('#key=') && pairOf(decodeURIComponent(hash.slice(5))),
    invited = joinOf(hash) && hash
  if (given || invited) history.replaceState(null, '', location.pathname)
  const [code, , { App }, { html, render }] = await Promise.all([program(), secrets(), import('./app.js'), import('./lib.js')])
  const made = gunOn(code, window, drawer(), own ? { peers: [location.origin + '/gun'] } : { WebSocket: false, line: true })
  if (given) {
    take(given)
    if (!own) along.add(given.pub)
  }
  const fresh = !keys.at()
  if (fresh) take(await made.SEA.pair({ pq: false }))
  const pair = keys.at(),
    G = Object.assign(graph({ ...made, pair }), { fresh: fresh && !invited })
  setG(G)
  G.news.on(news)
  woke.on(() => {
    if (!document.hidden) G.wake()
  })
  halfWords(G)
  if (own) withPeer(made, pair.pub)
  else if (along.has(pair.pub)) void G.goAlong().catch(() => {})
  // Whoever came over a link looks at that board first.
  if (invited)
    try {
      const b = await G.enter(invited)
      history.replaceState(null, '', '#/' + b.id)
    } catch (e) {
      setTimeout(() => import('./state.js').then(({ ui }) => ui.say(e.message)), 600)
    }
  room()
  for (const [of, name] of [
    [visualViewport, 'resize'],
    [visualViewport, 'scroll'],
    [window, 'scroll'],
  ])
    of.addEventListener(name, room)
  render(html`<${App} />`, document.body.appendChild(document.createElement('div')))
  if (!own && 'serviceWorker' in navigator && isSecureContext) void newest(given || invited).catch(() => {})
}

begin().catch(e => {
  console.error(e)
  document.querySelector('.soon')?.remove()
  document.body.insertAdjacentHTML(
    'beforeend',
    '<p class="sorry">The libraries could not be fetched. The first time this needs the internet.</p>',
  )
})
