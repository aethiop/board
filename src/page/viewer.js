import { html, useLayoutEffect, useRef, useState } from './lib.js'
import { calm, ui } from './state.js'
import { Picture } from './reader.js'
import { Sign } from './signs.js'
import { move } from './ways.js'
import { fit, grip, zoom } from './zoom.js'

/** The picture stays on its paper. A second copy opens above it, using the same local image. */
function Viewer({ pictures, at, paper, from }) {
  const dialog = useRef(null),
    frame = useRef(null),
    origin = useRef(from),
    fingers = useRef(new Map()).current,
    tap = useRef(),
    [index, setIndex] = useState(at),
    [status, setStatus] = useState('Opening…'),
    [view, setView] = useState(fit),
    pic = pictures[index],
    many = pictures.length > 1,
    close = () => ui.panel('')
  useLayoutEffect(() => {
    const el = dialog.current,
      size = new ResizeObserver(() => setView(fit))
    el.showModal()
    size.observe(frame.current)
    return () => {
      size.disconnect()
      el.close()
    }
  }, [])
  useLayoutEffect(() => {
    if (status !== 'Opening…') return
    const timer = setTimeout(() => setStatus('Still waiting for this picture. Check your connection.'), 10000)
    return () => clearTimeout(timer)
  }, [index, status])

  const turn = by => {
    if (!many) return
    fingers.clear()
    origin.current = null
    setView(fit)
    setStatus('Opening…')
    setIndex(i => (i + by + pictures.length) % pictures.length)
  }
  const loaded = e => {
    if (!frame.current?.contains(e.target)) return
    setStatus('')
    if (origin.current && !calm()) move(e.target, origin.current, 1, { ms: 260 })
    origin.current = null
  }
  const point = e => {
    const r = frame.current.getBoundingClientRect()
    return { x: e.clientX - r.left - r.width / 2, y: e.clientY - r.top - r.height / 2 }
  }
  const magnify = (by, a, b) => {
    if (status) return
    const box = frame.current,
      img = box.querySelector('img')
    setView(v => zoom(v, box, img, by, a, b))
  }
  const down = e => {
    if (e.button !== 0) return
    e.target.setPointerCapture(e.pointerId)
    const p = point(e)
    fingers.set(e.pointerId, p)
    tap.current = fingers.size === 1 ? p : null
  }
  const drag = e => {
    if (!fingers.has(e.pointerId)) return
    const p = point(e),
      start = tap.current
    if (start && Math.hypot(start.x - p.x, start.y - p.y) < 4) return
    tap.current = null
    const a = grip([...fingers.values()])
    fingers.set(e.pointerId, p)
    const b = grip([...fingers.values()])
    magnify(b.d / a.d, a, b)
  }
  const up = e => {
    fingers.delete(e.pointerId)
    if (e.type === 'pointercancel') tap.current = null
  }
  const click = e => {
    if (!tap.current) return
    if (e.target.tagName !== 'IMG') close()
    else if (view.k > 1) setView(fit)
    else magnify(2, point(e))
  }
  const wheel = e => {
    e.preventDefault()
    const by = e.deltaY * (e.deltaMode ? 16 : 1)
    magnify(Math.exp(-Math.max(-80, Math.min(80, by)) * 0.006), point(e))
  }
  const key = e => {
    e.stopPropagation()
    if (e.metaKey || e.ctrlKey || e.altKey) return
    if (e.key === 'Tab') {
      const buttons = dialog.current.querySelectorAll('button:enabled'),
        first = buttons[0],
        last = buttons[buttons.length - 1]
      if (e.shiftKey && e.target === first) last.focus()
      else if (!e.shiftKey && e.target === last) first.focus()
      else return
    } else if (e.key === 'ArrowLeft') turn(-1)
    else if (e.key === 'ArrowRight') turn(1)
    else if (e.key === '+' || e.key === '=') magnify(1.5)
    else if (e.key === '-') magnify(1 / 1.5)
    else if (e.key === '0') setView(fit)
    else return
    e.preventDefault()
  }
  return html`<dialog ref=${dialog} class="viewer" aria-label="Picture viewer" onCancel=${close} onKeyDown=${key}
    onPaste=${e => e.stopPropagation()} onClick=${e => {
      if (e.target === dialog.current) close()
    }}>
    <div class="frame" ref=${frame} onPointerDown=${down} onPointerMove=${drag} onPointerUp=${up}
      onPointerCancel=${up} onClick=${click} onWheel=${wheel}>
      <${Picture} key=${index} id=${pic.id} alt=${pic.alt} onLoad=${loaded} onError=${e => {
        if (frame.current?.contains(e.target)) setStatus('This picture could not be opened.')
      }} style=${{
        visibility: status ? 'hidden' : 'visible',
        transform: `translate(${view.x}px, ${view.y}px) scale(${view.k})`,
        cursor: view.k > 1 ? 'grab' : 'zoom-in',
      }} />
      ${status && html`<span role="status">${status}</span>`}
    </div>
    <div class="pill bar">
      ${many && html`<${Sign} is="back" name="Previous picture" go=${() => turn(-1)} />
        <span aria-live="polite">${index + 1} / ${pictures.length}</span>
        <${Sign} is="back" name="Next picture" class="next" go=${() => turn(1)} /><i />`}
      <${Sign} is="minus" name="Zoom out" go=${() => magnify(1 / 1.5)} disabled=${view.k === 1} />
      <${Sign} is="all" name="Fit to screen" go=${() => setView(fit)} disabled=${!!status} />
      <${Sign} is="plus" name="Zoom in" go=${() => magnify(1.5)} disabled=${!!status} />
      <i />
      ${paper && html`<${Sign} is="paper" name="Open paper" go=${() => {
        close()
        ui.to(paper, true)
      }} />`}
      <${Sign} is="cross" name="Close picture" autofocus go=${close} />
    </div>
  </dialog>`
}

export { Viewer }
