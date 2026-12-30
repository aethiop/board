import { G, calm } from './state.js'

/** What goes from one view to the next: where things were seen last, where to land, what to look at. */
const way = {}
/* ---- the way around: #/board/folder/open ---- */
/** Under this name stands the board one looked at last, for each key its own. */
const LAST = () => 'graph.last.' + G.pair.pub.slice(0, 12)
function routeOf() {
  const [, board = '', desk = '', open = ''] = location.hash.split('/').map(decodeURIComponent)
  return { board, desk: desk === '-' ? '' : desk, open }
}
const firstBoard = () => {
  const last = localStorage.getItem(LAST()),
    l = [...G.boards.keys()]
  return last && G.boards.has(last) ? last : (l.sort((a, b) => G.on(b).length - G.on(a).length)[0] ?? 'first')
}
const hashOf = ({ board, desk, open }) =>
  '#/' + [board, desk || (open ? '-' : ''), open].filter(Boolean).map(encodeURIComponent).join('/')
/** From where one looked at each board when one left it, and from where at the one that one comes to. And something one wants to see there. */
const kept = new Map()
function takeOff() {
  const el = document.querySelector('.desk')
  if (!el || calm()) {
    way.flight = undefined
    return
  }
  const ghost = el.cloneNode(true),
    at = new Map()
  for (const e of el.querySelectorAll('.thing')) {
    const r = e.getBoundingClientRect()
    if ((r.width && !at.has(e.dataset.id)) || e.closest('.fan')) at.set(e.dataset.id, r)
  }
  for (const e of ghost.querySelectorAll('.pill, .more, .grip, .knob, .away')) e.remove()
  way.flight = { ghost, at }
}
/** When everything that moves in it has arrived. */
const settled = el =>
  Promise.all(
    el
      .getAnimations({ subtree: true })
      .filter(a => a.effect.getTiming().iterations !== Infinity)
      .map(a => a.finished.catch(() => {})),
  )
const SPRING = 'cubic-bezier(.22, 1.18, .36, 1)',
  EASE = 'cubic-bezier(.3, .8, .2, 1)'
/** Lets something move from one place on the screen to where it is. k: how large the desk is shown. */
function move(el, from, k, { delay = 0, ms = 460, fade } = {}) {
  const to = el.getBoundingClientRect()
  if (!to.width) return
  const s = Math.min(from.width / to.width, from.height / to.height),
    dx = (from.left + from.width / 2 - to.left - to.width / 2) / k,
    dy = (from.top + from.height / 2 - to.top - to.height / 2) / k
  el.animate(
    [
      { transform: `translate(${dx}px, ${dy}px) scale(${s})`, ...(fade && { opacity: 0 }) },
      ...(fade ? [{ opacity: 1, offset: 0.35 }] : []),
      { transform: 'none' },
    ],
    { duration: ms, delay, easing: SPRING, fill: 'backwards' },
  )
}
/** Something goes into something else, and is gone. */
function swallow(el, r, into, ms) {
  const k = r.width / (el.offsetWidth || 1),
    x = (into.left + into.width / 2 - r.left - r.width / 2) / k,
    y = (into.top + into.height / 2 - r.top - r.height / 2) / k
  return el.animate(
    [
      { transform: 'none', opacity: 1 },
      { opacity: 0.9, offset: 0.5 },
      { transform: `translate(${x}px, ${y}px) scale(${Math.min(1, (into.height / r.height) * 0.8)})`, opacity: 0 },
    ],
    { duration: calm() ? 1 : ms, easing: 'cubic-bezier(.4, 0, .3, 1)', fill: 'forwards' },
  )
}
/** The papers that lay open one after the other, on the way to this one. */
const came = []
/* ---- a paper, open ---- */
/** Where something stands on the screen, if it can be seen. */
function rectOf(id, where = '.desk:not(.ghost)') {
  const s = `[data-id="${CSS.escape(id)}"]`,
    r = (document.querySelector(`${where} .fan ${s}`) ?? document.querySelector(`${where} ${s}`))?.getBoundingClientRect()
  return r?.width && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth ? r : undefined
}
/** The paper grows out of the sheet that lay on the desk, or goes back into it: the same words, only larger. */
function grow(el, r, back) {
  const page = el.querySelector('.page'),
    rest = el.querySelectorAll('.under'),
    way = f => (back ? f.reverse() : f),
    ms = back ? 380 : 480,
    how = { duration: ms, easing: 'cubic-bezier(.32, .72, .1, 1)', fill: 'both' }
  if (calm()) return el.animate(way([{ opacity: 0 }, { opacity: 1 }]), { duration: 1, fill: 'both' }).finished
  const all = [...rest].map(e =>
    e.animate(way([{ opacity: 0 }, { opacity: 0, offset: back ? 0.75 : 0.5 }, { opacity: 1 }]), {
      duration: ms,
      fill: 'both',
      easing: 'linear',
    }),
  )
  if (!r)
    all.push(
      el.animate(way([{ opacity: 0 }, { opacity: 1 }]), { ...how, duration: 260 }),
      page.animate(way([{ transform: 'translateY(26px)' }, { transform: 'none' }]), how),
    )
  else {
    const photo = el.classList.contains('picture') && page.querySelector('img[data-pic]'),
      a = (photo || page.querySelector('.write') || page).getBoundingClientRect(),
      p = page.getBoundingClientRect(),
      s = photo ? r.width / a.width : (r.width * 600) / 720 / a.width,
      x = photo ? r.left : r.left + r.width / 12,
      y = photo ? r.top : r.top + r.width / 12,
      slip = !photo && el.classList.contains('note')
    const clip = `inset(${r.top}px ${innerWidth - r.right}px ${el.offsetHeight - r.bottom}px ${r.left}px round ${photo ? 12 : 4}px)`
    all.push(
      el.animate(way([{ clipPath: clip }, { clipPath: 'inset(0px 0px 0px 0px round 0px)' }]), how),
      page.animate(
        way([
          {
            transform: `translate(${x - p.left - (a.left - p.left) * s}px, ${y - p.top - (a.top - p.top) * s}px) scale(${s})`,
            ...(slip && { opacity: 0 }),
          },
          ...(slip ? [{ opacity: 1, offset: 0.6 }] : []),
          { transform: 'none' },
        ]),
        { ...how, easing: how.easing },
      ),
    )
  }
  return Promise.all(all.map(a => a.finished)).then(
    () => {
      if (!back) all.forEach(a => a.cancel())
    },
    () => {},
  )
}
/** One page in the place of another one that it does not lie on: first the one goes, then the other comes. */
function swap(old, el, back) {
  if (calm()) return Promise.resolve()
  const how = { duration: 240, delay: 90, fill: 'both', easing: 'ease-out' }
  old.querySelector('.scroll').animate([{ opacity: 1 }, { opacity: 0 }], { duration: 130, fill: 'forwards' })
  const all = [
    el.animate([{ opacity: 0 }, { opacity: 1 }], how),
    el
      .querySelector('.scroll')
      .animate([{ transform: `translateY(${back ? -20 : 26}px)` }, { transform: 'none' }], {
        ...how,
        duration: 420,
        easing: 'cubic-bezier(.32, .72, .1, 1)',
      }),
  ]
  return Promise.all(all.map(a => a.finished)).then(
    () => all.forEach(a => a.cancel()),
    () => {},
  )
}

export { LAST, routeOf, firstBoard, hashOf, kept, takeOff, settled, SPRING, EASE, move, swallow, came, rectOf, grow, swap, way }
