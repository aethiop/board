import { html, qrcode, useState } from './lib.js'
import { along, keys, pairOf, take, wordOf } from './keys.js'
import { G, copy, news, peer, ui, wrong } from './state.js'
import { Icon } from './signs.js'

/* ---- the key ---- */
function Key() {
  const [other, setOther] = useState(''),
    [phone, setPhone] = useState(false),
    mine = keys.at(),
    rest = keys.all().filter(k => k.pub !== mine.pub),
    near = /^(localhost|127\.|\[)/.test(location.host) || location.protocol === 'file:'
  const away =
      near && peer.names?.length
        ? `http://${[...peer.names].sort((a, b) => b.split('.').length - a.split('.').length)[0]}${/:\d+$/.test(peer.names[0]) || !location.port ? '' : ':' + location.port}/`
        : location.href.split('#')[0],
    link = away + '#key=' + wordOf(mine)
  /** On the site another device finds the boards at the relay, sealed. Here it finds them on this computer. */
  const goes = () => {
    if (!peer.own) {
      along.add(mine.pub)
      G.goAlong().catch(wrong)
    }
  }
  const use = pair => {
    take(pair)
    history.replaceState(null, '', location.pathname)
    location.reload()
  }
  const agents = async off => {
    const r = await fetch('/key', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(off ? { off: true } : mine),
    })
    if (!r.ok) {
      ui.say('That did not work')
      return
    }
    peer.pub = off ? undefined : mine.pub
    news(new Set())
    ui.say(off ? 'Agents are out' : 'Agents on this computer are in')
  }
  const Qr = () => {
    const q = qrcode(0, 'L')
    q.addData(link)
    q.make()
    const n = q.getModuleCount()
    let d = ''
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) d += `M${x} ${y}h1v1h-1z`
    return html`<svg class="qr" viewBox=${`-3 -3 ${n + 6} ${n + 6}`} role="img" aria-label="The link to your boards"><path d=${d} /></svg>`
  }
  return html`<div class="veil" onClick=${() => ui.panel('')} /><div class="panel key" role="dialog" aria-label="Key">
    <h3>Your key</h3><p>It opens all your boards, on every device. Whoever has it can read and change everything. If it is lost, nobody can bring it back, so keep a copy.</p>
    ${phone && html`<${Qr} />`}
    <div class="deeds"><button class="next" onClick=${() => {
      goes()
      void copy(link, 'Copied. Keep it somewhere safe')
    }}>Copy the link</button><button onClick=${() => {
      goes()
      setPhone(!phone)
    }}>${phone ? 'Hide it' : 'Show it to a phone'}</button></div>
    ${peer.here && html`<button class="switch" role="switch" aria-checked=${peer.pub === mine.pub} onClick=${() => agents(peer.pub === mine.pub)}><span>Agents on this computer can read and write here</span><i /></button>`}
    <form onSubmit=${e => {
      e.preventDefault()
      const pair = pairOf(other)
      if (pair) use(pair)
      else ui.say('That is no key')
    }}><input value=${other} placeholder="Paste another key" aria-label="Another key" autocomplete="off" spellcheck=${false} onInput=${e => setOther(e.currentTarget.value)} />${other && html`<button class="next">Use it</button>`}</form>
    ${rest.length > 0 && html`<h4>Also in this browser</h4>${rest.map(k => html`<button class="row" onClick=${() => use(k)}><${Icon} is="key" size=${17} /><span>${k.name || k.pub.slice(0, 8)}</span></button>`)}`}
  </div>`
}

export { Key }
