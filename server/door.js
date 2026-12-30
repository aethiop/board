// The door for agents, over stdio.
import { spawn } from 'node:child_process'
import { request } from 'node:http'
import { join } from 'node:path'
import { ROOT } from './serve.js'

/** board mcp: hands what an agent says on to the peer, and wakes it if it sleeps. */
function door(port, dir) {
  const post = line =>
    new Promise((ok, no) => {
      const q = request(
        {
          host: '127.0.0.1',
          port,
          path: '/mcp',
          method: 'POST',
          headers: { 'content-type': 'application/json', 'x-folder': encodeURIComponent(process.cwd()) },
        },
        async r => {
          let s = ''
          for await (const d of r.setEncoding('utf8')) s += d
          ok(s)
        },
      )
      q.on('error', no)
      q.end(line)
    })
  let woken
  const wake = () =>
    (woken ??= (async () => {
      spawn(process.execPath, [join(ROOT, 'board.js')], {
        env: { ...process.env, PORT: String(port), DATA: dir },
        detached: true,
        stdio: 'ignore',
      }).unref()
      for (let n = 0; n < 100; n++) {
        await new Promise(ok => setTimeout(ok, 150))
        if (await post('{"jsonrpc":"2.0","id":0,"method":"ping"}').catch(() => {})) break
      }
      woken = undefined
    })())
  let rest = '',
    busy = 0,
    over = false
  const leave = () => {
    if (over && !busy) process.exit()
  }
  process.stdin
    .setEncoding('utf8')
    .on('data', d => {
      rest += d
      const l = rest.split('\n')
      rest = l.pop()
      for (const line of l)
        if (line.trim()) {
          busy++
          void (async () => {
            try {
              const s = await post(line).catch(() => wake().then(() => post(line)))
              if (s.trim()) process.stdout.write(s.trim() + '\n')
            } catch (e) {
              let id = null
              try {
                id = JSON.parse(line).id
              } catch {}
              if (id != null)
                process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id, error: { code: -32000, message: e.message } }) + '\n')
            } finally {
              busy--
              leave()
            }
          })()
        }
    })
    .on('end', () => {
      over = true
      leave()
    })
}

export { door }
