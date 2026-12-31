// Coordinates run from the centre of the frame. With one finger the point moves, with two the distance changes too.
const fit = { k: 1, x: 0, y: 0 }
function grip([a, b]) {
  if (!b) return { ...a, d: 1 }
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)) }
}

/** Keep the same detail under the hand until the picture reaches an edge. */
function zoom(view, frame, image, by, from = fit, to = from) {
  const k = Math.max(1, Math.min(view.k * by, Math.max(8, image.naturalWidth / image.clientWidth)))
  if (k === 1) return fit
  const shift = (axis, size) => {
    const room = Math.max(0, (image[size] * k - frame[size]) / 2)
    return Math.min(room, Math.max(-room, to[axis] + (view[axis] - from[axis]) * (k / view.k)))
  }
  return { k, x: shift('x', 'clientWidth'), y: shift('y', 'clientHeight') }
}

export { fit, grip, zoom }
