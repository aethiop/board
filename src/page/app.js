import { html, useEffect, useLayoutEffect, useRef, useState } from './lib.js'
import { LAST, came, firstBoard, hashOf, kept, rectOf, routeOf, takeOff, way } from './ways.js'
import { CMD, G, calm, cls, news, peer, redo, touch, ui, undo } from './state.js'
import { kindOf } from '../layout.js'
import { homeOf, leadOf } from './things.js'
import { pen } from './write.js'
import { keys } from './keys.js'
import { nameOf } from '../words.js'
import { leads } from './address.js'
import { Desk } from './desk.js'
import { Open } from './open.js'
import { Viewer } from './viewer.js'
import { Find } from './find.js'
import { Key } from './key.js'
import { Faces, Share } from './share.js'
import { cmd, keydown, twice, wandered, writes } from './input.js'
import { Caps, Icon, Sign } from './signs.js'

/** What the keys mean that work everywhere. */
const KEYS = {
  find: e => cmd(e) && e.key.toLowerCase() === 'k',
  keys: e => cmd(e) && (e.key === '/' || e.code === 'Slash'),
  paper: e => cmd(e) && !e.shiftKey && e.key.toLowerCase() === 'o',
  redo: e => cmd(e) && e.shiftKey && e.key.toLowerCase() === 'z' && !writes(e),
  undo: e => cmd(e) && !e.shiftKey && e.key.toLowerCase() === 'z' && !writes(e),
  up: e => !writes(e) && ((e.key === 'Escape' && !e.defaultPrevented) || (cmd(e) && e.key === 'ArrowUp')),
}
function App() {
  const [at, setAt] = useState(routeOf),
    [, again] = useState(0),
    [panel, setPanel] = useState(''),
    [toast, setToast] = useState(),
    now = useRef(at),
    looks = useRef(),
    lay = useRef(''),
    timer = useRef(0),
    /** One came by an address, and it was not yet looked at what lies there. */
    asked = useRef(true)
  now.current = at
  /** The paper that lies open, and whether it is just being closed. */
  const [open, setOpen] = useState(at.open),
    closing = !!open && !at.open
  const arrive = (to, back) => {
    const was = now.current,
      page = document.querySelector('.open:not(.ghost)')
    way.flight = undefined
    if (to.open && to.open !== was.open) {
      way.risen = was.open ? rectOf(to.open, '.open:not(.ghost)') : rectOf(to.open)
      if (was.open && page && !calm())
        way.crossing = { ghost: page.cloneNode(true), top: page.querySelector('.scroll').scrollTop, id: was.open, back }
    } else if (!was.open && !to.open && (was.board !== to.board || was.desk !== to.desk)) takeOff()
    if (!to.open) came.length = 0
    if (was.board !== to.board || was.desk !== to.desk) {
      // Back on a board everything is where one left it. Into a folder one sees all of it first.
      const deeper = was.board === to.board && to.desk && (!was.desk || G.trail(to.desk).some(p => p.id === was.desk))
      if (ui.cam?.()) kept.set(was.board + '/' + was.desk, ui.cam())
      way.land = deeper ? undefined : kept.get(to.board + '/' + to.desk)
    }
    setAt(to)
    if (to.open) setOpen(to.open)
    setPanel('')
  }
  const come = () => {
    came.length = 0
    asked.current = true
    const to = routeOf()
    arrive({ ...to, board: to.board || (G.papers.get(to.open)?.board ?? firstBoard()) })
  }
  Object.assign(ui, {
    go(to, instead) {
      const was = now.current,
        next = { ...was, ...to },
        s = hashOf(next)
      if (was.open && next.open && was.open !== next.open) came.push(was)
      if (s !== location.hash) history[instead ? 'replaceState' : 'pushState'](null, '', s)
      asked.current = false
      arrive(next)
    },
    /** To something, wherever it is: into a folder, to a note on its board, or to a paper, open. page: a folder's own paper, too. */
    to(id, page, instead) {
      const p = G.papers.get(id)
      if (!p || !G.alive(p)) {
        ui.say('That paper is not there any more')
        return
      }
      const kind = kindOf(p, G.inside(id)),
        at = { board: p.board, desk: homeOf(p) }
      if (kind === 'folder' && !page && leadOf(p.board)?.id !== id) ui.go({ board: p.board, desk: id, open: '' }, instead)
      else if (kind === 'note') {
        way.gaze = id
        ui.go({ ...at, open: '' }, instead)
      } else ui.go({ ...at, open: id }, instead)
    },
    /** Along a link, inside if it can be. */
    follow(href) {
      const to = leads(href, b => G.boards.has(b))
      if (to?.paper) ui.to(to.paper, true)
      else if (to?.hash) {
        if (to.hash !== location.hash) history.pushState(null, '', to.hash)
        come()
      } else if (to) window.open(to.out, '_blank', 'noopener,noreferrer')
      return !!to
    },
    up() {
      const { open, desk } = now.current,
        back = open && came.pop()
      if (back) {
        history.pushState(null, '', hashOf(back))
        arrive(back, true)
      } else if (open) ui.go({ open: '' })
      else if (desk) {
        const p = G.papers.get(desk)
        ui.go({ desk: p ? homeOf(p) : '' })
      }
    },
    say(text, back) {
      clearTimeout(timer.current)
      setToast({ text, back, on: true })
      timer.current = setTimeout(() => setToast(t => t && { ...t, on: false }), 5000)
    },
    panel(is, words) {
      looks.current = words
      setPanel(is)
    },
    at: () => now.current,
    options(on) {
      if (document.querySelector('.panel')) return
      if (on.closest?.('.write')) {
        pen.options?.()
        return
      }
      if (on.closest?.('input')) return
      const e = now.current.open && document.querySelector('.open:not(.ghost) .ProseMirror')?.editor
      if (e) {
        e.commands.focus('end')
        setTimeout(() => pen.options?.(), 60)
      } else ui.offer?.()
    },
  })
  useEffect(() => news.on(() => again(n => n + 1)), [])
  // A link with a key, opened where this page is already: from the beginning, then, with that one.
  useEffect(
    () =>
      wandered.on(() => {
        if (/^#(key|join)=/.test(location.hash)) {
          location.reload()
          return
        }
        come()
      }),
    [],
  )
  useEffect(
    () =>
      keydown.on(e => {
        const does = Object.keys(KEYS).find(k => KEYS[k](e)),
          go = {
            find: () => setPanel(p => (p === 'find' ? '' : 'find')),
            keys: () => setPanel(p => (p === 'keys' ? '' : 'keys')),
            paper: () => {
              setPanel('')
              ui.make?.('paper')
            },
            redo,
            undo,
            up: () => {
              if (e.key === 'Escape' && document.querySelector('.panel')) setPanel('')
              else ui.up()
            },
          }[does]
        if (go) {
          if (e.key !== 'Escape') e.preventDefault()
          go()
        }
      }),
    [],
  )
  // Shift twice: all there is to choose from, wherever one is.
  useEffect(
    () =>
      twice.on(on => {
        if (on.closest?.('dialog')) return
        if (ui.row) ui.row()
        else ui.options(on)
      }),
    [],
  )
  useEffect(() => G.lost.on(b => ui.say(`${b?.name ?? 'That board'} is not shared with you any more`)), [])
  // At first the desk stays empty until all of it has come, so that nothing jumps about.
  const [late, setLate] = useState(G.fresh),
    known = late || G.ready()
  useEffect(() => {
    let t
    const wait = () => {
        clearTimeout(t)
        t = setTimeout(() => {
          off()
          setLate(true)
        }, 3000)
      },
      off = news.on(wait)
    wait()
    return () => {
      clearTimeout(t)
      off()
    }
  }, [])
  // A board or a paper one stands in can be gone by now, or not be there yet.
  const board = G.boards.get(at.board),
    whole = G.whole(at.board)
  useEffect(() => {
    // An address may name a paper where a folder would stand, or a paper and nothing else.
    const id = at.open || at.desk,
      p = asked.current && G.papers.get(id)
    if (p && G.alive(p) && G.whole(p.board)) {
      asked.current = false
      if (at.open ? !at.board : p.board === at.board && !G.inside(id).length) {
        ui.to(id, !!at.open, true)
        return
      }
    }
    if (whole && at.desk && !G.alive(G.papers.get(at.desk))) ui.go({ desk: '' }, true)
    if (whole && at.open && !G.alive(G.papers.get(at.open))) ui.go({ open: '' }, true)
    if (known && (!at.board || (G.ready() && G.boards.size && !board)))
      setAt(a => ({ ...a, board: firstBoard(), ...(at.board && { desk: '', open: '' }) }))
  })
  useEffect(() => {
    if (board) {
      localStorage.setItem(LAST(), at.board)
      keys.name(
        [...G.boards.values()]
          .map(b => b.name)
          .slice(0, 3)
          .join(', '),
      )
      document.title = nameOf(G.papers.get(at.open || at.desk)?.text ?? '') || board.name
    }
  })
  // Safari paints what is above the page like its background.
  useLayoutEffect(() => {
    document.documentElement.style.background = at.open ? 'var(--paper)' : ''
  }, [!!at.open])
  const room = G.room(at.board),
    // Once a board lies there it stays: what somebody else puts on it comes in by itself. What does not come at all holds nothing up for long.
    lies = !!board && lay.current === at.board,
    there = at.board && (whole || lies || (G.ready() && !G.boards.size) || (room ? room.long : late)),
    off = room ? room.off : peer.own && peer.on === false
  useEffect(() => {
    lay.current = there ? at.board : ''
  })
  useEffect(() => {
    document.querySelector('.soon').classList.toggle('gone', !!there)
  }, [!!there])
  return html`
    ${there && html`<${Desk} key=${at.board + '/' + at.desk} at=${at} under=${!!at.open} lifted=${open} />`}
    ${there && open && G.papers.has(open) && html`<${Open} key=${open} id=${open} closing=${closing} onGone=${() => setOpen('')} />`}
    <${Head} at=${at} board=${board ?? (known && !G.boards.size ? { name: 'My board' } : undefined)} off=${off} panel=${panel} />
    ${panel === 'picture' && html`<${Viewer} ...${looks.current} />`}
    ${panel === 'find' && html`<${Find} at=${at} words=${looks.current} />`}${panel === 'key' && html`<${Key} />`}${panel === 'share' && board && html`<${Share} key=${at.board} id=${at.board} />`}${panel === 'keys' && html`<${Keys} />`}
    <div class=${cls('toast', toast?.on && 'on')} role="status">${toast?.text}${
      toast?.back &&
      html`<button onClick=${() => {
        toast.back()
        setToast({ ...toast, on: false })
      }}>Undo</button>`
    }</div>`
}
/* ---- above everything: where one is, something new, search, the key ---- */
function Head({ at, board, off, panel }) {
  const room = G.room(at.board)
  const over = at.open || at.desk,
    up = at.open
      ? came.length
        ? G.papers.get(came.at(-1).open)
        : at.desk && G.papers.get(at.desk)
      : at.desk && G.papers.get(homeOf(G.papers.get(at.desk) ?? {}))
  return html`<header class=${cls(at.open && 'reading')}>
    <div class="where">
      ${
        over
          ? html`<button class="name up" data-to=${up?.id ?? at.board} aria-label="Back" onClick=${ui.up}><${Icon} is="back" size=${19} /><b key=${up?.id ?? at.board}>${up ? nameOf(up.text) || 'Picture' : board?.name}</b></button>`
          : board &&
            html`<button class="name" onClick=${() => ui.panel(panel ? '' : 'find')}><b key=${at.board}>${board.name}</b><${Icon} is="down" size=${15} /></button>`
      }
    </div>
    <div class="end">${off && html`<span class="off">Offline, kept here</span>`}
      <button class="sign search" aria-label=${`Find (${CMD}K)`} title="Find" onClick=${() => ui.panel(panel === 'find' ? '' : 'find')}>${!touch && html`<kbd>${CMD}K</kbd>`}<${Icon} is="find" size=${20} /></button>
      ${!at.open && html`<${Sign} is="plus" name="New" data-row go=${e => (ui.row ? ui.row() : ui.offer?.(e.currentTarget.getBoundingClientRect()))} />`}
      ${!at.open && board && G.boards.has(at.board) && (room ? html`<${Faces} id=${at.board} go=${() => ui.panel(panel === 'share' ? '' : 'share')} />` : html`<${Sign} is="share" name="Share" go=${() => ui.panel(panel === 'share' ? '' : 'share')} />`)}
      ${!at.open && html`<${Sign} is="key" name="Key" go=${() => ui.panel(panel === 'key' ? '' : 'key')} />`}
    </div>
  </header>`
}
/** The keys worth knowing. */
const HELP = [
  [
    'Everywhere',
    [
      ['Find, or go to a board', 'cmd K'],
      ['New paper', 'cmd O'],
      ['Back', 'esc'],
      ['Undo', 'cmd Z'],
    ],
  ],
  [
    'On the board',
    [
      ['New note', 'just type'],
      ['Everything new, in a row', 'shift shift'],
      ['Go on with a joined one', 'tab'],
      ['Join', 'cmd J'],
      ['Put together', 'cmd G'],
      ['Take away', 'back'],
      ['Show all', 'cmd 0'],
    ],
  ],
  [
    'On a paper',
    [
      ['Everything there is, in a row', 'shift shift'],
      ['Bold, italic', 'cmd B I'],
      ['Another paper', '[['],
    ],
  ],
]
const Keys = () =>
  html`<div class="veil" onClick=${() => ui.panel('')} /><div class="panel keys" role="dialog" aria-label="Keys">${HELP.map(([name, l]) => html`<section><h4>${name}</h4>${l.map(([what, keys]) => html`<p><span>${what}</span><${Caps} of=${keys} /></p>`)}</section>`)}</div>`

export { App, Head, HELP, Keys }
