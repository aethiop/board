import { G, ui } from './state.js'
import { html, useLayoutEffect, useMemo, useRef } from './lib.js'
import { kindOf } from '../layout.js'
import { PICTURE, parts } from '../words.js'
import { Marked } from 'marked'

/* ---- reading: Markdown to look at. No HTML gets through, and no picture from elsewhere is fetched ---- */
const safe = s => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
function reader(Marked) {
  return new Marked({
    breaks: true,
    extensions: [
      {
        name: 'tag',
        level: 'inline',
        start(s) {
          const m = /(^|[\s(])#\p{L}/u.exec(s)
          return m ? m.index + m[1].length : undefined
        },
        tokenizer(s) {
          const m = /^#(\p{L}[\p{L}\p{N}_-]*)/u.exec(s)
          return m ? { type: 'tag', raw: m[0], name: m[1] } : undefined
        },
        renderer: t => `<span class="tag">#${safe(t.name)}</span>`,
      },
    ],
    renderer: {
      html: ({ text }) => safe(text),
      image({ href, text }) {
        const m = /^pic:([a-z0-9]+)\.(\d+)x(\d+)$/.exec(href)
        return m
          ? `<img data-pic="${m[1]}" width="${m[2]}" height="${m[3]}" alt="${safe(text)}" draggable="false">`
          : safe(text || href)
      },
      link({ href, tokens }) {
        const s = this.parser.parseInline(tokens)
        return /^#[\w-]+$/.test(href)
          ? `<a href="${safe(href)}" draggable="false" tabindex="-1">${s}</a>`
          : /^(https?:\/\/|mailto:)/.test(href)
            ? `<a href="${safe(href)}" target="_blank" rel="noopener noreferrer" draggable="false" tabindex="-1">${s}</a>`
            : s
      },
      checkbox: ({ checked }) => `<input type="checkbox" class="box" tabindex="-1"${checked ? ' checked' : ''}>`,
    },
  })
}
const shown = new Map()
/** Puts a picture into an <img>. One that has been seen already is there at once. */
function show(img, id) {
  const s = shown.get(id),
    put = s => {
      img.src = s.d
      img.classList.toggle('ink', s.ink)
    }
  if (s) {
    put(s)
    return
  }
  void G.picture(id).then(async d => {
    const s = shown.get(id) ?? { d, ink: await inked(d) }
    shown.set(id, s)
    put(s)
    img.animate?.([{ opacity: 0 }, { opacity: 1 }], { duration: 240 })
  })
}
/** A drawing in dark ink on nothing. On dark paper it is shown the other way round. */
async function inked(d) {
  try {
    const i = new Image()
    i.src = d
    await i.decode()
    const c = Object.assign(document.createElement('canvas'), { width: 32, height: 32 }),
      x = c.getContext('2d', { willReadFrequently: true })
    x.drawImage(i, 0, 0, 32, 32)
    const p = x.getImageData(0, 0, 32, 32).data
    let clear = 0,
      light = 0,
      n = 0,
      colour = 0
    for (let i = 0; i < p.length; i += 4)
      if (p[i + 3] < 40) clear++
      else {
        n++
        light += p[i] + p[i + 1] + p[i + 2]
        colour += Math.max(p[i], p[i + 1], p[i + 2]) - Math.min(p[i], p[i + 1], p[i + 2])
      }
    return clear > 200 && n > 0 && light / n / 3 < 70 && colour / n < 40
  } catch {
    return false
  }
}
function Text({ of: text, short, ...rest }) {
  const el = useRef(null)
  // On a small sheet nobody sees more than the beginning.
  const s = useMemo(() => {
    if (!short || text.length < 1700) return md.parse(text)
    let n = 0
    const l = []
    for (const p of parts(text)) {
      l.push(p)
      if ((n += p.length) > 1500) break
    }
    return md.parse(l.join('\n\n').slice(0, 6000))
  }, [text])
  useLayoutEffect(() => {
    for (const i of el.current.querySelectorAll('img[data-pic]')) show(i, i.dataset.pic)
  }, [s])
  return html`<div class="text" ref=${el} ...${rest} dangerouslySetInnerHTML=${{ __html: s }} />`
}
const Picture = ({ id, w, h: high, ...rest }) => {
  const el = useRef(null)
  useLayoutEffect(() => show(el.current, id), [id])
  return html`<img ref=${el} width=${w} height=${high} alt="" draggable=${false} ...${rest} />`
}
/** Nothing but signs. */
const blank = text => !/[\p{L}\p{N}\p{S}]|!\[/u.test(text)
const picturesOf = text => [...text.matchAll(PICTURE)].map(m => ({ alt: m[1], id: m[2], w: +m[3], h: +m[4] }))
const md = reader(Marked)

/**
 * What is only a picture opens in full. A paper or a folder with one on its front opens as what it is, and there its pictures do.
 * On an open paper use what is in the editor, including fresh edits.
 */
function viewPicture(img, paper) {
  if (!img?.matches('img[data-pic]') || img.closest('a')) return false
  if (paper && kindOf(paper, G.inside(paper.id)) !== 'picture') return false
  const images = [...(img.closest('.text')?.querySelectorAll('img[data-pic]') ?? [])],
    pictures = paper ? picturesOf(paper.text) : images.map(i => ({ id: i.dataset.pic, alt: i.alt })),
    index = images.indexOf(img),
    at = pictures[index]?.id === img.dataset.pic ? index : pictures.findIndex(p => p.id === img.dataset.pic)
  if (at < 0) return false
  ui.panel('picture', { pictures, at, paper: paper?.id, from: img.getBoundingClientRect() })
  return true
}

export { safe, reader, shown, show, inked, Text, Picture, blank, picturesOf, viewPicture, md }
