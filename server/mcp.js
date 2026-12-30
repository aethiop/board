import { TOOLS } from './tools.js'

/** Uses one of the tools. */
const use = async (g, name, a = {}, folder) => {
  const t = TOOLS[name],
    miss = (t.needs ?? []).find(k => a[k] === undefined)
  if (miss) throw new Error(`${miss} is missing`)
  return t.run(g, a, folder)
}
/** MCP, as much as it takes: https://modelcontextprotocol.io */
async function mcp(g, m, folder) {
  const answer = result => ({ jsonrpc: '2.0', id: m.id, result }),
    no = (code, message) => ({ jsonrpc: '2.0', id: m.id ?? null, error: { code, message } })
  if (m?.jsonrpc !== '2.0' || typeof m.method !== 'string') return no(-32600, 'That is no request')
  if (m.id === undefined) return
  if (m.method === 'initialize')
    return answer({
      protocolVersion:
        ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'].find(v => v === m.params?.protocolVersion) ?? '2025-06-18',
      capabilities: { tools: {} },
      serverInfo: { name: 'board', version: '1' },
      instructions:
        'Boards on which somebody thinks about their projects, together with you. Look at the board of the project you work in before you plan something, and write down there what was thought, not what was done. When they speak of a board by its name, take that one, whatever folder you work in. They may have it open: what you write shows up in front of them at once. A link with #join= in it is a board somebody shares with you: give it as board, and you can read and write there like on any other.',
    })
  if (m.method === 'ping') return answer({})
  if (m.method === 'tools/list')
    return answer({
      tools: Object.entries(TOOLS).map(([name, t]) => ({
        name,
        description: t.what,
        inputSchema: { type: 'object', properties: t.takes, ...(t.needs && { required: t.needs }) },
        annotations: { readOnlyHint: !['write', 'remove'].includes(name) },
      })),
    })
  if (m.method !== 'tools/call') return no(-32601, `There is no "${m.method}"`)
  if (!Object.hasOwn(TOOLS, m.params?.name)) return no(-32602, `There is no "${m.params?.name}"`)
  try {
    if (!g) throw new Error('No key yet. Open the page on this computer, press Key, and let agents in')
    return answer({ content: [{ type: 'text', text: await use(g, m.params.name, m.params.arguments, folder) }] })
  } catch (e) {
    return answer({ content: [{ type: 'text', text: e.message }], isError: true })
  }
}

export { mcp, use }
