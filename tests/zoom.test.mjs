import test from 'node:test'
import is from 'node:assert/strict'
import { fit, grip, zoom } from '../src/page/zoom.js'

const frame = { clientWidth: 600, clientHeight: 700 },
  picture = { clientWidth: 600, clientHeight: 400, naturalWidth: 1800 }

test('a point on the drawing stays under the pointer when the picture grows', () => {
  const point = { x: 120, y: -30 },
    view = zoom(fit, frame, picture, 2, point)
  is.deepEqual(view, { k: 2, x: -120, y: 30 })
  is.deepEqual(zoom(view, frame, picture, 0.5, point), fit)
})

test('one finger carries a picture up to its edge, keeping the short side centred', () => {
  const a = grip([{ x: 10, y: 4 }]),
    b = grip([{ x: -260, y: 80 }]),
    view = zoom(fit, frame, picture, 1.5)
  is.deepEqual(zoom(view, frame, picture, 1, a, b), { k: 1.5, x: -150, y: 0 })
  is.deepEqual(zoom(fit, frame, picture, 1, a, b), fit)
})

test('a pinch can move its centre and change the scale in the same gesture', () => {
  const a = grip([{ x: -20, y: 10 }, { x: 20, y: 10 }]),
    b = grip([{ x: 0, y: 10 }, { x: 80, y: 10 }])
  is.deepEqual(zoom(fit, frame, picture, b.d / a.d, a, b), { k: 2, x: 40, y: -10 })
  is.ok(grip([a, a]).d > 0)
})

test('the range includes the original size of a wide picture on a phone', () => {
  const wide = { ...picture, naturalWidth: 6000 }
  is.equal(zoom(fit, frame, wide, 100).k, 10)
  is.equal(zoom(fit, frame, picture, 100).k, 8)
  is.deepEqual(zoom(fit, frame, picture, 0.1), fit)
})
