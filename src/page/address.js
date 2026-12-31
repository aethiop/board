/* ---- addresses: #/board/folder/open. - stands for no folder. #id alone is a paper, as papers name one another ---- */
function routeIn(hash) {
  if (/^#[\w-]{1,40}$/.test(hash)) return { board: '', desk: '', open: hash.slice(1) }
  const [, board = '', desk = '', open = ''] = hash.split('/').map(s => {
    try {
      return decodeURIComponent(s)
    } catch {
      return s
    }
  })
  return { board, desk: desk === '-' ? '' : desk, open }
}
/** Where a link leads: to a paper, to a place on a board one has, whatever site it names, or out. */
function leads(href, has) {
  if (/^#[\w-]{1,40}$/.test(href)) return { paper: href.slice(1) }
  const [, hash] = /^(?:https?:\/\/[^#\s]*)?(#\/[^\s]+)$/.exec(href) ?? []
  if (hash && has(routeIn(hash).board)) return { hash }
  if (/^(https?:\/\/|mailto:)/.test(href)) return { out: href }
}

export { leads, routeIn }
