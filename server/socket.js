// A WebSocket, as much of it as GUN needs: whole texts to and fro.
import { createHash } from 'node:crypto'

const MOST = 48e6
function socket(q, sock, first, { hear, gone }) {
  sock.write(
    `HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${createHash('sha1')
      .update(q.headers['sec-websocket-key'] + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11')
      .digest('base64')}\r\n\r\n`,
  )
  sock.setNoDelay(true)
  sock.setTimeout(0)
  let rest = first,
    said = [],
    alive = true,
    open = true
  const send = (kind, b) => {
    if (!open) throw new Error('Closed')
    const n = b.length,
      h = Buffer.alloc(n < 126 ? 2 : n < 65536 ? 4 : 10)
    h[0] = 128 | kind
    if (n < 126) h[1] = n
    else if (n < 65536) {
      h[1] = 126
      h.writeUInt16BE(n, 2)
    } else {
      h[1] = 127
      h.writeBigUInt64BE(BigInt(n), 2)
    }
    sock.write(h)
    sock.write(b)
  }
  const end = () => {
    if (!open) return
    open = false
    clearInterval(beat)
    sock.destroy()
    gone()
  }
  // A phone that has gone to sleep says nothing. Whoever does not answer twice in a row is let go.
  const beat = setInterval(() => {
    if (!alive) return end()
    alive = false
    try {
      send(9, Buffer.alloc(0))
    } catch {
      end()
    }
  }, 25000)
  beat.unref()
  const take = d => {
    alive = true
    rest = rest.length ? Buffer.concat([rest, d]) : d
    while (open && rest.length >= 2) {
      const kind = rest[0] & 15,
        last = rest[0] & 128
      let n = rest[1] & 127,
        at = 2
      if (n === 126) {
        if (rest.length < 4) return
        n = rest.readUInt16BE(2)
        at = 4
      } else if (n === 127) {
        if (rest.length < 10) return
        n = Number(rest.readBigUInt64BE(2))
        at = 10
      }
      if (!(rest[1] & 128) || n > MOST) return end()
      if (rest.length < at + 4 + n) return
      const key = rest.subarray(at, at + 4),
        b = Buffer.from(rest.subarray(at + 4, at + 4 + n))
      for (let i = 0; i < n; i++) b[i] ^= key[i & 3]
      rest = rest.subarray(at + 4 + n)
      if (kind === 8) {
        try {
          send(8, b.subarray(0, 2))
        } catch {}
        return end()
      }
      if (kind === 9) send(10, b)
      else if (kind < 3) {
        said.push(b)
        if (said.reduce((s, x) => s + x.length, 0) > MOST) return end()
        if (last) {
          const s = Buffer.concat(said).toString()
          said = []
          hear(s)
        }
      }
    }
  }
  sock.on('data', take)
  sock.on('close', end)
  sock.on('error', end)
  if (first.length) {
    rest = Buffer.alloc(0)
    take(first)
  }
  return { send: s => send(1, Buffer.from(s)), close: end }
}

export { socket }
