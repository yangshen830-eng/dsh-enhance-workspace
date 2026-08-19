// Multi-root workspace registry — pure, framework-free domain logic.
//
// A multi-root workspace groups one or more directories under a single
// workspace identity. The FIRST root is the primary working directory; the
// rest are sibling directories the workspace also covers. Every root must
// belong to exactly one workspace, enforced here as a uniqueness invariant.
//
// This module has no DSH imports so it can be unit-tested in isolation and
// reused by both the host plugin (lib/index.js) and its tests.

let idSeq = 0

/** Mint a process-unique, collision-safe workspace id. */
function mintId() {
  idSeq += 1
  return 'mrw-' + idSeq.toString(36) + '-' + Date.now().toString(36)
}

/**
 * Create a multi-root workspace registry.
 *
 * @param {object} [deps]
 * @param {(path: string) => Promise<string>} [deps.canonicalize] Resolve a
 *   root to its canonical form before storing it. Defaults to an identity
 *   function. Return an empty string to drop the root.
 * @param {() => number} [deps.now] Monotonic time source, for test injection.
 * @returns The registry handle.
 */
export function createRegistry({ canonicalize = async (p) => p, now = () => Date.now() } = {}) {
  /** @type {Map<string, {id: string, title?: string, roots: string[], order: number, createdAt: number, updatedAt: number}>} */
  const workspaces = new Map()

  /** Freeze a workspace record for callers. */
  function snapshot(ws) {
    return {
      id: ws.id,
      title: ws.title,
      roots: ws.roots.slice(),
      createdAt: ws.createdAt,
      updatedAt: ws.updatedAt,
    }
  }

  /** Workspaces in creation order. */
  function ordered() {
    return [...workspaces.values()].sort((a, b) => a.order - b.order || (a.createdAt - b.createdAt))
  }

  /** canonical root -> owning workspace id, for the uniqueness invariant. */
  function rootOwners() {
    const owners = new Map()
    for (const ws of workspaces.values()) {
      for (const root of ws.roots) owners.set(root, ws.id)
    }
    return owners
  }

  /** Normalize a root list: canonicalize, drop empties, drop duplicates (first wins). */
  async function canonicalRoots(roots) {
    const seen = new Set()
    const out = []
    for (const raw of roots) {
      if (typeof raw !== 'string') continue
      const canon = await canonicalize(raw.trim())
      if (!canon || seen.has(canon)) continue
      seen.add(canon)
      out.push(canon)
    }
    return out
  }

  /** Throw when any root is already claimed by a different workspace. */
  function assertNoConflicts(roots, exceptId) {
    const owners = rootOwners()
    for (const root of roots) {
      const owner = owners.get(root)
      if (owner !== undefined && owner !== exceptId) {
        throw new Error('directory already belongs to another workspace: ' + root)
      }
    }
  }

  return {
    /**
     * Create a workspace from an ordered root list. The first root is the
     * primary directory.
     * @param {string[]} roots
     * @param {string} [title]
     */
    async create(roots, title) {
      const canon = await canonicalRoots(roots)
      if (canon.length === 0) throw new Error('a workspace needs at least one directory')
      assertNoConflicts(canon)
      const id = mintId()
      const t = now()
      const ws = { id, title: title || undefined, roots: canon, order: t, createdAt: t, updatedAt: t }
      workspaces.set(id, ws)
      return snapshot(ws)
    },

    /** @returns {Array<ReturnType<snapshot>>} */
    list() {
      return ordered().map(snapshot)
    },

    /** @param {string} id */
    get(id) {
      const ws = workspaces.get(id)
      return ws ? snapshot(ws) : undefined
    },

    /** Rename a workspace (title is cosmetic). */
    async rename(id, title) {
      const ws = workspaces.get(id)
      if (!ws) throw new Error('workspace not found: ' + id)
      ws.title = title || undefined
      ws.updatedAt = now()
      return snapshot(ws)
    },

    /** Remove a workspace. Returns true when one was removed. */
    async delete(id) {
      return workspaces.delete(id)
    },

    /**
     * Replace a workspace's root list. Keeps the primary-first invariant and
     * re-checks the one-root-one-workspace uniqueness rule.
     */
    async setRoots(id, roots) {
      const ws = workspaces.get(id)
      if (!ws) throw new Error('workspace not found: ' + id)
      const canon = await canonicalRoots(roots)
      if (canon.length === 0) throw new Error('a workspace needs at least one directory')
      assertNoConflicts(canon, id)
      ws.roots = canon
      ws.updatedAt = now()
      return snapshot(ws)
    },

    /**
     * Seed the registry from a previously persisted snapshot. Invalid or
     * empty records are skipped. Intended only for the host persistence
     * bootstrap, not for user-driven creation.
     * @param {Array<{id: string, title?: string, roots: string[]}>} records
     */
    hydrate(records) {
      for (const rec of records ?? []) {
        if (!rec || typeof rec.id !== 'string' || !Array.isArray(rec.roots)) continue
        const roots = rec.roots.filter((r) => typeof r === 'string')
        if (roots.length === 0) continue
        const created = typeof rec.createdAt === 'number' ? rec.createdAt : now()
        const updated = typeof rec.updatedAt === 'number' ? rec.updatedAt : created
        workspaces.set(rec.id, {
          id: rec.id,
          title: rec.title || undefined,
          roots,
          order: created,
          createdAt: created,
          updatedAt: updated,
        })
      }
    },

    /** Number of live workspaces (test/observability hook). */
    _size() {
      return workspaces.size
    },
  }
}
