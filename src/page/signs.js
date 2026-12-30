import { html, render, useEffect, useState } from './lib.js'
import { calm, cls, mac, touch, ui } from './state.js'
import { pop, put } from './write.js'

// Most of the signs are from Lucide (ISC licence).
const SIGNS = {
  plus: 'M5 12h14M12 5v14',
  find: 'm21 21-4.3-4.3M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16Z',
  back: 'm15 18-6-6 6-6',
  down: 'm6 9 6 6 6-6',
  check: 'M20 6 9 17l-5-5',
  cross: 'M18 6 6 18M6 6l12 12',
  dots: 'M6 12h.01M12 12h.01M18 12h.01',
  share: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM19 8v6M22 11h-6',
  key: 'm15.5 7.5 3 3L22 7l-3-3M21 2l-9.6 9.6M7.5 21a5.5 5.5 0 1 0 0-11 5.5 5.5 0 0 0 0 11Z',
  out: 'M12 19V5M5 12l7-7 7 7',
  bin: 'M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2',
  paper: 'M6 3h9l4 4v14H6a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1ZM9 11h6M9 15h6',
  note: 'M4 4h16v11l-5 5H4ZM20 15h-5v5',
  all: 'M8 3H5a2 2 0 0 0-2 2v3M21 8V5a2 2 0 0 0-2-2h-3M3 16v3a2 2 0 0 0 2 2h3M16 21h3a2 2 0 0 0 2-2v-3',
  picture:
    'M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2ZM9 11a2 2 0 1 0 0-4 2 2 0 0 0 0 4ZM21 15l-3.09-3.09a2 2 0 0 0-2.82 0L6 21',
  bold: 'M6 12h9a4 4 0 0 1 0 8H7a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1h7a4 4 0 0 1 0 8',
  italic: 'M19 4h-9M14 20H5M15 4 9 20',
  strike:
    'M5 12h14M16 7c-.8-1.8-2.4-2.5-4-2.5-2.3 0-4 1.2-4 3 0 1 .4 1.8 1.2 2.4M8 17c.8 1.8 2.4 2.5 4 2.5 2.3 0 4.2-1.2 4.2-3.2 0-.8-.3-1.5-.8-2',
  head: 'M6 12h12M6 20V4M18 20V4',
  small: 'M7 12h7M7 18V6M14 18V6M18 18v-6l-2 1.5',
  list: 'M3 5h.01M3 12h.01M3 19h.01M8 5h13M8 12h13M8 19h13',
  number: 'M10 5h11M10 12h11M10 19h11M4 4v4M3 8h2M3 11h2.5L3 15h2.5M3 18h2.5v3H3',
  tick: 'm9 11 3 3L22 4M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11',
  quote: 'M4 5v14M9 7h11M9 12h11M9 17h7',
  line: 'M4 12h16',
  table: 'M4 5h16v14H4zM4 11h16M12 5v14',
  code: 'm8 7-5 5 5 5M16 7l5 5-5 5',
  rowadd: 'M4 4h16v7H4zM12 14.5v7M8.5 18h7',
  coladd: 'M4 4h7v16H4zM18 8.5v7M14.5 12h7',
  rowdel: 'M4 4h16v7H4zM9.5 15.5l5 5M14.5 15.5l-5 5',
  coldel: 'M4 4h7v16H4zM15.5 9.5l5 5M20.5 9.5l-5 5',
  paste:
    'M7.5 3h5v3.5h-5zM12.5 4.5h2a2 2 0 0 1 2 2V8M7.5 4.5h-2a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2H8M11 11h9.5v10H11zM14 14.5h3.5M14 17.5h3.5',
  link: 'M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71',
  minus: 'M5 12h14',
  pen: 'M12 20h9M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z',
  opens: 'M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7',
  join: 'M5.5 21a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5ZM18.5 8a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5ZM8 18.5h2a4 4 0 0 0 4-4v-5a4 4 0 0 1 2-3.5',
  words: 'M5 7V5h14v2M12 5v14M9.5 19h5',
  folder: 'M4 5h5l2 3h9a1 1 0 0 1 1 1v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a1 1 0 0 1 1-1Z',
  even: 'M4 4h6v6H4ZM14 4h6v6h-6ZM4 14h6v6H4ZM14 14h6v6h-6Z',
  sticker:
    'M15.5 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V8.5ZM15 3v4a2 2 0 0 0 2 2h4M8 13h.01M16 13h.01M10 16s.8 1 2 1 2-1 2-1',
}
const Icon = ({ is, size = 18 }) =>
  html`<svg class="icon" viewBox="0 0 24 24" width=${size} height=${size} aria-hidden="true"><path d=${SIGNS[is]} /></svg>`
const Sign = ({ is, name, go, ...rest }) =>
  html`<button class="sign" aria-label=${name} title=${name} onClick=${go} ...${rest}><${Icon} is=${is} size=${20} /></button>`
const RING = 'M12 2.5a9.5 9.5 0 1 0 0 19 9.5 9.5 0 0 0 0-19Z',
  DISC = (x, y, r) => `M${(x - r).toFixed(1)} ${y.toFixed(1)}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`
/** The stickers: the colour, the shape, and what is drawn on it. */
const SHAPES = {
  heart: [
    '#ee5d62',
    'M12 20.5C5 15.6 2.5 12.2 2.5 8.7A5 5 0 0 1 12 6.4a5 5 0 0 1 9.5 2.3c0 3.5-2.5 6.9-9.5 11.8Z',
    'M6.2 9.2c0-1.2.7-1.9 1.7-2',
  ],
  star: ['#f6b62c', 'M12 2.6l2.9 5.9 6.5.9-4.7 4.6 1.1 6.5L12 17.4l-5.8 3.1 1.1-6.5L2.6 9.4l6.5-.9Z', ''],
  flower: [
    '#ef8bb4',
    [0, 1, 2, 3, 4].map(n => DISC(12 + 5.4 * Math.sin(n * 1.2566), 12 - 5.4 * Math.cos(n * 1.2566), 4.1)).join('') +
      DISC(12, 12, 4),
    'M12 12h.01',
  ],
  bolt: ['#8d74e2', 'M13.5 2 4.5 13.5H11L9.8 22l9.7-12.3h-6.9Z', ''],
  tick: ['#3fa56d', RING, 'm7.8 12.3 3 3 5.6-6.2'],
  question: ['#4392d8', RING, 'M9.3 9.5a2.8 2.8 0 1 1 4.2 2.4c-.9.5-1.5 1-1.5 2M12 17h.01'],
}
const Sticker = ({ is, ...rest }) => {
  const [colour, d, on] = SHAPES[is]
  return html`<svg class=${cls('sticker', is)} viewBox="-2.5 -2.5 29 29" role="img" aria-label=${is} ...${rest}><path class="edge" d=${d} /><path class="shape" d=${d} fill=${colour} stroke=${colour} /><path class="on" d=${on} /></svg>`
}
const Row = ({ items, on, pick, quiet }) =>
  html`<div class=${cls('choice', quiet ? 'quietly' : 'pill bar')} role="listbox" aria-label="Choose" onMouseDown=${e => e.preventDefault()}>${items.map((o, i) => html`<button key=${o.name} role="option" aria-label=${o.name} title=${o.name} aria-selected=${i === on} style=${{ '--n': i }} class=${cls(o.c !== undefined && `swatch c${o.c}`)} onClick=${() => pick(o)}>${o.c !== undefined ? html`<i />` : html`<${Icon} is=${o.sign} size=${18} />`}</button>`)}</div>`
/** place: puts it where it belongs. quiet: it stands in the line of a paper as if it were written there. */
function choose(items, place, { quiet, onShut, on = touch ? -1 : 0 } = {}) {
  ui.row?.()
  const el = pop('pop')
  const shut = () => {
    if (ui.row !== shut) return
    ui.row = undefined
    removeEventListener('keydown', key, true)
    removeEventListener('pointerdown', off, true)
    removeEventListener('wheel', shut, true)
    onShut?.()
    el.style.pointerEvents = 'none'
    el.firstChild
      .animate([{ opacity: 1 }, { opacity: 0 }], { duration: calm() ? 1 : 120, fill: 'forwards' })
      .finished.then(() => {
        render(null, el)
        el.remove()
      })
  }
  const pick = o => {
      shut()
      o.go()
    },
    draw = () => render(html`<${Row} items=${items} on=${on} pick=${pick} quiet=${quiet} />`, el)
  const off = e => {
    if (!el.contains(e.target) && !e.target.closest?.('[data-row]')) shut()
  }
  const key = e => {
    if (['Shift', 'Meta', 'Control', 'Alt'].includes(e.key)) return
    const by = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : e.key === 'Tab' ? (e.shiftKey ? -1 : 1) : 0
    if (by) {
      on = (on + by + items.length) % items.length
      draw()
    } else if (e.key === 'Enter') pick(items[on])
    else {
      shut()
      if (e.key !== 'Escape' && e.key !== ' ') return
    }
    e.preventDefault()
    e.stopImmediatePropagation()
  }
  ui.row = shut
  addEventListener('keydown', key, true)
  addEventListener('pointerdown', off, true)
  addEventListener('wheel', shut, true)
  draw()
  place(el)
}
/** Into the line, behind what is written there, or under it where there is no room. */
function inline(el, at, gap) {
  const x = at.right + gap,
    fits = x + el.offsetWidth < innerWidth - 8
  el.classList.toggle('below', !fits)
  if (fits) el.style.transform = `translate(${Math.round(x)}px, ${Math.round((at.top + at.bottom) / 2 - el.offsetHeight / 2)}px)`
  else put(el, at)
}
const TONES = ['Butter', 'Green', 'Pink', 'Apricot', 'Blue', 'Lilac'],
  tones = (go, l = [0, 1, 2, 3, 4, 5]) => l.map(c => ({ name: TONES[c], c, go: () => go(c) }))
const CAP = mac
  ? { cmd: '⌘', shift: '⇧', enter: '↩', back: '⌫', tab: '⇥' }
  : { cmd: 'Ctrl', shift: 'Shift', enter: 'Enter', back: 'Backspace', tab: 'Tab' }
const Caps = ({ of: keys }) =>
  html`<span class="caps">${keys === 'just type' ? html`<small>${keys}</small>` : keys.split(' ').map(k => html`<kbd>${CAP[k] ?? k}</kbd>`)}</span>`

/** Something that is asked once more before it happens. */
function Sure({ name, really, go, ...rest }) {
  const [sure, setSure] = useState(false)
  useEffect(() => {
    if (!sure) return
    const t = setTimeout(() => setSure(false), 3500)
    return () => clearTimeout(t)
  }, [sure])
  return html`<button ...${rest} class=${cls(rest.class, sure && 'sure')} onClick=${() => {
    if (sure) go()
    else setSure(true)
  }}>${sure ? really : name}</button>`
}
export { Sure, SIGNS, Icon, Sign, RING, DISC, SHAPES, Sticker, Row, choose, inline, TONES, tones, CAP, Caps }
