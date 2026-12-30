// The projects of T3 Code on this computer, if there are any: each of them gets a board.
import { existsSync, readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { DatabaseSync } from 'node:sqlite'

const T3 = join(process.env.T3CODE_HOME ?? join(homedir(), '.t3'), 'userdata')
/** Those that are neither archived nor taken away. T3 keeps them in a SQLite file, and this reads the one table in which they stand. */
function projects(
  files = process.env.T3_FILE !== undefined ? [process.env.T3_FILE] : [join(T3, 'statev2.sqlite'), join(T3, 'state.sqlite')],
) {
  for (const file of files) {
    if (!file || !existsSync(file)) continue
    try {
      const db = new DatabaseSync(file, { readOnly: true, timeout: 1500 })
      try {
        const has = new Set(
          db
            .prepare('pragma table_info(projection_projects)')
            .all()
            .map(c => c.name),
        )
        if (!has.has('workspace_root')) continue
        return db
          .prepare(
            `select project_id id, title name, workspace_root folder from projection_projects where deleted_at is null ${has.has('archived_at') ? 'and archived_at is null' : ''} order by updated_at desc`,
          )
          .all()
          .map(p => ({ ...p }))
      } finally {
        db.close()
      }
    } catch {
      /* the next one */
    }
  }
  return []
}
/** A worktree belongs to the folder it was made from. */
function home(folder) {
  for (let at = resolve(folder); ; at = dirname(at)) {
    const git = join(at, '.git')
    if (existsSync(git)) {
      try {
        return /^gitdir: (.+?)\/\.git\/worktrees\//m.exec(readFileSync(git, 'utf8'))?.[1] ?? at
      } catch {
        return at
      }
    }
    if (at === dirname(at)) return resolve(folder)
  }
}

export { home, projects }
