import test from 'node:test'
import assert from 'node:assert/strict'
import { createRegistry } from '../lib/registry.js'

/** A registry whose canonicalize collapses whitespace (deterministic, fast). */
function registry() {
  return createRegistry({
    canonicalize: async (p) => p.trim(),
    now: () => 0,
  })
}

test('create stores the primary-first root list and returns a snapshot', async () => {
  const r = registry()
  const ws = await r.create(['/a', '/b'], 'two roots')
  assert.deepEqual(ws.roots, ['/a', '/b'])
  assert.equal(ws.title, 'two roots')
  assert.equal(r._size(), 1)
})

test('create drops empty and duplicate roots', async () => {
  const r = registry()
  const ws = await r.create(['  /a  ', '/b', '/a', '   '])
  assert.deepEqual(ws.roots, ['/a', '/b'])
})

test('create rejects an empty root list', async () => {
  const r = registry()
  await assert.rejects(() => r.create([]), /at least one directory/)
})

test('a root cannot belong to two workspaces', async () => {
  const r = registry()
  await r.create(['/shared', '/a'])
  await assert.rejects(() => r.create(['/shared', '/b']), /already belongs to another workspace/)
})

test('list returns workspaces in creation order', async () => {
  const r = registry()
  await r.create(['/a'])
  await r.create(['/b'])
  const list = r.list()
  assert.deepEqual(list.map((w) => w.roots[0]), ['/a', '/b'])
})

test('rename updates the title and rejects unknown ids', async () => {
  const r = registry()
  const ws = await r.create(['/a'], 'old')
  const renamed = await r.rename(ws.id, 'new')
  assert.equal(renamed.title, 'new')
  await assert.rejects(() => r.rename('missing', 'x'), /not found/)
})

test('delete removes a workspace and reports whether one was removed', async () => {
  const r = registry()
  const ws = await r.create(['/a'])
  assert.equal(await r.delete(ws.id), true)
  assert.equal(r._size(), 0)
  assert.equal(await r.delete(ws.id), false)
})

test('setRoots replaces the root list and re-checks uniqueness', async () => {
  const r = registry()
  const ws = await r.create(['/a'])
  const updated = await r.setRoots(ws.id, ['/b', '/c'])
  assert.deepEqual(updated.roots, ['/b', '/c'])

  await r.create(['/owned'])
  await assert.rejects(() => r.setRoots(ws.id, ['/owned']), /already belongs to another workspace/)
})

test('setRoots may keep its own roots and rejects an empty list', async () => {
  const r = registry()
  const ws = await r.create(['/a', '/b'])
  const updated = await r.setRoots(ws.id, ['/a', '/b', '/a'])
  assert.deepEqual(updated.roots, ['/a', '/b'])
  await assert.rejects(() => r.setRoots(ws.id, []), /at least one directory/)
})

test('hydrate restores persisted workspaces and skips invalid records', async () => {
  const r = registry()
  r.hydrate([
    { id: 'mrw-1', title: 'one', roots: ['/a', '/b'] },
    { id: 'mrw-2', roots: [] }, // empty -> skipped
    null, // invalid -> skipped
    { id: 'mrw-3', roots: ['/c'] },
  ])
  assert.equal(r._size(), 2)
  assert.deepEqual(r.get('mrw-1').roots, ['/a', '/b'])
  assert.equal(r.get('mrw-2'), undefined)
})

test('snapshots are defensive copies of the root list', async () => {
  const r = registry()
  const ws = await r.create(['/a'])
  ws.roots.push('/mutated')
  assert.deepEqual(r.get(ws.id).roots, ['/a'])
})
