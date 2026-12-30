// What GUN keeps, in one SQLite file. GUN asks its storage in LEX, keys lie sorted in the table, so each question is one read and the answer is whole.
import { DatabaseSync } from 'node:sqlite'
import { END, range } from '../src/store.js'

const atomsIn = file => {
  const db = new DatabaseSync(file)
  db.exec(`pragma journal_mode=wal; pragma synchronous=normal; pragma busy_timeout=8000;
    create table if not exists atoms (soul text, key text, val text, state real, primary key (soul, key)) without rowid`)
  const set = db.prepare(
    'insert into atoms values (?,?,?,?) on conflict (soul,key) do update set val=excluded.val, state=excluded.state where excluded.state>=atoms.state',
  )
  const get = db.prepare('select key, val, state from atoms where soul=? and key>=? and key<=? order by key')
  const states = db.prepare('select soul, key, state from atoms where soul>=? and soul<=?'),
    all = db.prepare('select * from atoms where soul>=? and soul<=?')
  const under = pub => [`~${pub}/`, `~${pub}/${END}`]
  return {
    put(soul, key, val, state) {
      set.run(soul, key, JSON.stringify(val), state)
    },
    read(soul, at) {
      const [a, b] = typeof at === 'string' ? [at, at] : range(at)
      return get.all(soul, a, b).map(r => ({ ...r, val: JSON.parse(r.val) }))
    },
    mine: pub => all.all(...under(pub)).map(r => ({ ...r, val: JSON.parse(r.val) })),
    /** When each thing somebody has was written, so that a device can see what it still has to hand over. */
    states: pub => Object.fromEntries(states.all(...under(pub)).map(r => [`${r.soul} ${r.key}`, r.state])),
    close: () => db.close(),
  }
}

export { atomsIn }
