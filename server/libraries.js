// The libraries the page needs, fetched once from outside and kept. Which ones they are stands in index.html, style.css and src/libs.js.
import { createHash } from 'node:crypto'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { GUN, outside } from '../src/libs.js'
import { BETWEEN } from '../src/store.js'

const OUTSIDE = /https:\/\/(?:esm\.sh|cdn\.jsdelivr\.net)(\/[^"')\s]+)/g
/** The same words, with every library fetched from here. */
const inside = text => text.replace(OUTSIDE, '$1')
const named = text => [...text.matchAll(OUTSIDE)].map(m => m[1]).filter(p => p !== '/')

const libraries = (dir, texts = []) => {
  const at = path => join(dir, 'lib', encodeURIComponent(path)),
    there = new Set()
  let all
  const fetched = async path => {
    if (there.has(path)) return
    there.add(path)
    let b = await readFile(at(path)).catch(() => {})
    if (!b) {
      const r = await fetch(outside(path))
      if (!r.ok) throw new Error(`${outside(path)} says ${r.status}`)
      b = Buffer.from(await r.arrayBuffer())
      if (GUN[path] && createHash('sha256').update(b).digest('base64') !== GUN[path])
        throw new Error(`${path} is not what it should be`)
      await mkdir(join(dir, 'lib'), { recursive: true })
      await writeFile(at(path), b)
    }
    if (/^\/(?!gh|npm)/.test(path))
      await Promise.all(
        [...b.toString().matchAll(/(?:from|import)\s*"(\.{0,2}\/[^"\s]+)"/g)].map(m => {
          const u = new URL(m[1], 'http://lib' + path)
          return fetched(decodeURI(u.pathname) + u.search)
        }),
      )
  }
  const every = () =>
    (all ??= Promise.all([...Object.keys(GUN), ...texts.flatMap(named)].map(fetched)).catch(e => {
      all = undefined
      there.clear()
      throw e
    }))
  return {
    every,
    all: () => [...there].sort(),
    async read(path) {
      await every()
      return there.has(path) ? readFile(at(path)) : undefined
    },
    /** GUN and SEA, as one program. */
    async gun() {
      await Promise.all(Object.keys(GUN).map(fetched))
      return (await Promise.all(Object.keys(GUN).map(p => readFile(at(p), 'utf8')))).join(BETWEEN)
    },
  }
}

export { inside, libraries }
