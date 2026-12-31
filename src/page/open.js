import { G, add, cls, step, touch, ui } from './state.js'
import { html, useEffect, useLayoutEffect, useRef, useState } from './lib.js'
import { kindOf, turnOf } from '../layout.js'
import { grow, rectOf, swap, way } from './ways.js'
import { blank, viewPicture } from './reader.js'
import { Marks, Write } from './write.js'
import { Inner, asThing, labelOf, toneOf } from './things.js'
import { SHAPES, Sticker } from './signs.js'
import { nameOf } from '../words.js'

function Open({ id, closing, onGone }) {
  const p = G.papers.get(id),
    el = useRef(null),
    before = useRef(),
    [writing, setWriting] = useState(false),
    kids = G.inside(id),
    kind = kindOf(p),
    joined = G.joined(id),
    others = [...joined, ...G.leads(id).filter(l => !joined.some(j => j.paper.id === l.paper.id))]
  useLayoutEffect(() => {
    const from = way.risen,
      x = way.crossing
    way.risen = way.crossing = undefined
    if (!x) {
      void grow(el.current, from)
      return
    }
    const { ghost, back } = x,
      home = back && rectOf(x.id, '.open:not(.ghost)')
    ghost.classList.add('ghost')
    if (home) el.current.after(ghost)
    else el.current.before(ghost)
    ghost.querySelector('.scroll').scrollTop = x.top
    void (home ? grow(ghost, home, true) : !back && from ? grow(el.current, from) : swap(ghost, el.current, back)).then(() =>
      ghost.remove(),
    )
  }, [])
  // On a small screen the signs above are out of the way while one reads on, and there again as soon as one goes back a little.
  const last = useRef(0),
    aside = on => document.documentElement.toggleAttribute('data-down', on),
    scrolls = e => {
      const { scrollTop: y, scrollHeight, clientHeight } = e.currentTarget
      if (y < 30) aside(false)
      else if (Math.abs(y - last.current) < 6 || y > scrollHeight - clientHeight) return
      else aside(y > last.current)
      last.current = y
    }
  useEffect(() => {
    aside(false)
    return () => aside(false)
  }, [closing])
  // Nothing has been written on it: it does not stay.
  useEffect(
    () => () => {
      const p = G.papers.get(id)
      if (p && G.alive(p) && blank(p.text) && !G.inside(id).length) G.change(id, { gone: true })
    },
    [],
  )
  useLayoutEffect(() => {
    if (closing) {
      if (blank(p.text) && !kids.length) {
        G.change(id, { gone: true })
        onGone()
        return
      }
      document.activeElement?.blur()
      void grow(el.current, rectOf(id), true).then(onGone)
    }
  }, [closing])
  return html`<main ref=${el} class=${cls('open', kind, closing && 'closing')} data-open=${id}><div class="scroll" onScroll=${scrolls}><div class="spread">
    <article class="page">
      <${Write} page id=${id} text=${p.text} focus=${blank(p.text)} make=${name => add({ text: '## ' + name, in: id })} onFocus=${() => {
        before.current ??= G.papers.get(id).text
        setWriting(true)
      }} onText=${text => G.change(id, { text })} onDone=${() => {
        const b = before.current
        before.current = undefined
        setWriting(false)
        if (b !== undefined && b !== G.papers.get(id)?.text) step([[id, { text: b }]])
      }} />
    </article>
    <div class="under">
      <section class="sheets">${kids.map(asThing).map(
        t =>
          html`<button key=${t.id} class=${cls('thing', t.kind, toneOf(t.p))} data-id=${t.id} aria-label=${labelOf(t)} style=${{ '--turn': `${t.kind === 'note' ? turnOf(t.id) : 0}deg` }} onClick=${e => {
            e.preventDefault()
            if (!viewPicture(e.target, t.p)) ui.to(t.id)
          }}><div class="lies"><${Inner} t=${t} w=${150} high=${200} /></div>${t.p.m && SHAPES[t.p.m] ? html`<${Sticker} is=${t.p.m} />` : null}</button>`,
      )}</section>
      ${others.length > 0 && html`<section class="leads"><h4>Joined with</h4>${others.map(l => html`<button key=${l.paper.id} data-id=${l.paper.id} onClick=${() => ui.to(l.paper.id, true)}><b>${nameOf(l.paper.text) || 'Picture'}</b>${l.says && html`<span>${l.says}</span>`}</button>`)}</section>`}
    </div>
  </div></div>${writing && touch && html`<${Marks} />`}</main>`
}

export { Open }
