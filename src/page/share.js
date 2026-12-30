// Letting others onto a board: a link for each of them, and taking it back.
import { colourOf } from '../names.js'
import { html, useEffect, useState } from './lib.js'
import { Icon } from './signs.js'
import { G, calm, cls, copy, ui, wrong } from './state.js'

const ago = at => {
  const min = Math.round((Date.now() - at) / 6e4),
    l = [
      [1, 'just now'],
      [60, `${min} min ago`],
      [1440, `${Math.round(min / 60)} h ago`],
    ]
  return l.find(([most]) => min < most)?.[1] ?? `${Math.round(min / 1440)} d ago`
}
/** Something that is asked once more before it happens. */
function Sure({ name, really, go, ...rest }) {
  const [sure, setSure] = useState(false)
  useEffect(() => {
    if (!sure) return
    const t = setTimeout(() => setSure(false), 3500)
    return () => clearTimeout(t)
  }, [sure])
  return html`<button ...${rest} class=${cls(rest.class, sure && 'sure')} onClick=${() => {
    if (sure) go()
    else setSure(true)
  }}>${sure ? really : name}</button>`
}
const Face = ({ of: p }) => html`<i class=${`face c${colourOf(p.id)}`}>${[...p.name][0].toUpperCase()}</i>`
/** Who is on this board just now, oneself last. */
function Faces({ id, go }) {
  const here = G.people(id)
      .filter(p => p.here)
      .sort((a, b) => a.me - b.me),
    few = here.slice(-3),
    more = here.length - few.length
  return html`<button class="faces" aria-label="Share" title=${here.map(p => (p.me ? 'You' : p.name)).join(', ')} onClick=${go}>${more > 0 && html`<i class="face">+${more}</i>`}${few.map(p => html`<${Face} key=${p.id} of=${p} />`)}</button>`
}
/** One's own name, at the top right. As long as nothing stands there it is a random one. */
function Me({ id }) {
  const me = G.people(id).find(p => p.me),
    [name, setName] = useState(G.me())
  if (!me) return null
  return html`<form class="me" onSubmit=${e => {
    e.preventDefault()
    e.currentTarget.querySelector('input').blur()
  }}><${Face} of=${me} /><input value=${name} placeholder=${me.name} aria-label="Your name" title="Your name" maxlength="40" autocomplete="off" spellcheck=${false} enterkeyhint="done" onInput=${e => setName(e.currentTarget.value)} onBlur=${() => G.call(name).catch(wrong)} /></form>`
}
function Link({ link, onBack }) {
  const [gone, setGone] = useState(false)
  const back = async () => {
    setGone(true)
    try {
      await Promise.all([onBack(link), new Promise(ok => setTimeout(ok, calm() ? 0 : 220))])
    } catch (e) {
      setGone(false)
      wrong(e)
    }
  }
  return html`<div class=${cls('guest', gone && 'gone')}>
    <button class="row" title="Copy the link" onClick=${() => copy(link.link, 'Copied')}><${Icon} is="link" size=${17} /><span>${link.name || 'New link'}</span><small>${link.here ? 'Here now' : link.seen ? ago(link.seen) : 'Not opened yet'}</small></button>
    <${Sure} class="back" name="Take back" really="Really?" go=${back} />
  </div>`
}
function Share({ id }) {
  const share = G.boards.get(id).share,
    [links, setLinks] = useState(),
    [busy, setBusy] = useState(false)
  const look = () =>
    G.boards.get(id)?.share?.own
      ? G.links(id).then(
          l => setLinks(l.reverse()),
          () => {},
        )
      : undefined
  // Who is here changes while one looks.
  const here = G.people(id)
    .filter(p => p.here)
    .map(p => p.id + p.name + p.link)
    .join()
  useEffect(() => {
    void look()
    const t = setInterval(look, 4000)
    return () => clearInterval(t)
  }, [!!share, here])
  const make = async () => {
    setBusy(true)
    try {
      const { link } = await G.invite(id)
      await look()
      void copy(link, 'Copied. Send it to them')
    } catch (e) {
      wrong(e)
    } finally {
      setBusy(false)
    }
  }
  const stop = async () => {
    setBusy(true)
    try {
      await G.unshare(id)
      setLinks()
      ui.say('Only yours again')
    } catch (e) {
      wrong(e)
    } finally {
      setBusy(false)
    }
  }
  const leave = () => {
    ui.panel('')
    void G.leave(id)
    ui.go({ board: '', desk: '', open: '' })
  }
  return html`<div class="veil" onClick=${() => ui.panel('')} /><div class="panel key share" role="dialog" aria-label="Share">
    ${share && html`<${Me} id=${id} />`}
    ${
      share && !share.own
        ? html`<h3>Shared</h3><p>Somebody shares this board with you. All who are here can read and change it.</p><div class="deeds"><${Sure} name="Leave this board" really="Really leave?" go=${leave} /></div>`
        : html`<h3>Share</h3><p>Whoever has a link can read and change this board, people and agents alike. Nothing else of yours. You can take each link back.</p>
        <div class="deeds"><button class="next" disabled=${busy} onClick=${make}>Make a link</button></div>
        ${
          links?.length > 0 &&
          html`<div class="guests">${links.map(
            l =>
              html`<${Link} key=${l.id} link=${l} onBack=${async l => {
                await G.revoke(id, l.id)
                await look()
              }} />`,
          )}</div>`
        }
        ${share && !busy && html`<${Sure} class="quiet" name="Stop sharing" really="Really? No link opens it any more" go=${stop} />`}`
    }
  </div>`
}

export { Faces, Share }
