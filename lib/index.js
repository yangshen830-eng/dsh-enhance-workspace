// dsh-enhance-workspace — Host half (Node process).
//
// A standard Cordis plugin mounted via cordis.patch.yml. It owns the durable
// multi-root workspace registry and exposes a private client→host JSON RPC on
// the `/enhance-workspace` connection channel:
//
//   endpoint  payload                      result
//   list      {}                           { workspaces }
//   create    { roots, title? }            { workspace }
//   rename    { id, title }                { workspace }
//   delete    { id }                       { ok }
//   setRoots  { id, roots }                { workspace }
//
// The registry persists to ~/.dsh/enhance-workspace.json (best-effort: the
// plugin keeps working in-memory when the file is unwritable).

import { mkdir, readFile, writeFile, rename as renameFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import { createRegistry } from './registry.js'

const DATA_FILE = join(homedir(), '.dsh', 'enhance-workspace.json')

export const name = 'dsh-enhance-workspace'

export const inject = ['connection']

/**
 * Mount the host half: build the registry, hydrate persisted state, expose the
 * RPC, and persist after every mutating call.
 * @param {import('@deepseek-ai/cordis').Context} ctx
 */
export function apply(ctx) {
  const fs = ctx.get('fs')

  // Canonicalize a root to its real path through the DSH fs service. A path
  // that does not resolve (or is not a directory) is dropped by returning ''.
  const canonicalize = async (p) => {
    if (!fs) return p
    try {
      const target = await fs.resolve(p)
      return fs.processPath(target) || p
    } catch {
      return ''
    }
  }

  const registry = createRegistry({ canonicalize })

  // Hydrate persisted state (best-effort, non-fatal).
  load().then((records) => registry.hydrate(records)).catch(() => {})

  // Persist the current registry (best-effort, non-fatal).
  async function persist() {
    const records = registry.list()
    await mkdir(dirname(DATA_FILE), { recursive: true })
    const tmp = DATA_FILE + '.tmp'
    await writeFile(tmp, JSON.stringify(records, null, 2), 'utf8')
    await renameFile(tmp, DATA_FILE)
  }

  async function dispatch(endpoint, payload) {
    switch (endpoint) {
      case 'list':
        return { workspaces: registry.list() }
      case 'create':
        return { workspace: await registry.create(payload.roots, payload.title) }
      case 'rename':
        return { workspace: await registry.rename(payload.id, payload.title) }
      case 'delete':
        return { ok: await registry.delete(payload.id) }
      case 'setRoots':
        return { workspace: await registry.setRoots(payload.id, payload.roots) }
      default:
        throw new Error('unknown endpoint: ' + endpoint)
    }
  }

  ctx.connection.rpc.handle('/enhance-workspace', async (endpoint, payload, signal) => {
    try {
      const value = await dispatch(endpoint, payload ?? {})
      if (endpoint !== 'list') { persist().catch(() => {}) }
      return { ok: true, value }
    } catch (e) {
      return { ok: false, error: { code: 'internal', message: String((e && e.message) ? e.message : e), details: {} } }
    }
  }, { authority: 'loopback' })

  async function load() {
    try {
      const text = await readFile(DATA_FILE, 'utf8')
      const records = JSON.parse(text)
      return Array.isArray(records) ? records : []
    } catch {
      return []
    }
  }
}
