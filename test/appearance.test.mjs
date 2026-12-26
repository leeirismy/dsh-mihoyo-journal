import assert from 'node:assert/strict'
import test from 'node:test'
import { Config } from '../index.js'
import { createAppearance } from '../lib/appearance.js'

test('appearance: volatile enum and legacy fields', () => {
  const parsed = Config({ community: { enabled: true } })
  assert.equal(parsed.theme.get(), 'furina')
  assert.equal(parsed.community.enabled, true)
  for (const theme of ['furina', 'breeze', 'starlight', 'compact']) {
    assert.equal(Config({ theme }).theme.get(), theme)
  }
  assert.throws(() => Config({ theme: 'other' }))
})

test('appearance: missing editor, entry or volatile field is read-only', async () => {
  const editor = { edit: assert.fail }
  const ctx = { get: key => key === 'configEditor' ? editor : undefined, fiber: { entry: {} } }
  const { theme } = Config({ theme: 'breeze' })
  for (const [host, field, value] of [
    [{ fiber: ctx.fiber }, theme, 'breeze'],
    [{ get: ctx.get }, theme, 'breeze'],
    [ctx, undefined, 'furina'],
    [ctx, { get: () => 'unknown' }, 'furina'],
  ]) {
    const settings = createAppearance(host, field)
    assert.deepEqual(settings.read(), { theme: value, canEdit: false })
    const result = await settings.save({ theme: 'compact', expectedTheme: value })
    assert.equal(result.ok, false)
    assert.equal(result.error.code, 'appearance-readonly')
    assert.deepEqual(result.appearance, { theme: value, canEdit: false })
  }
})

test('appearance: only an exact pair of known theme IDs may reach the editor', async () => {
  let edits = 0
  const ctx = { get: () => ({ edit() { edits++ } }), fiber: { entry: {} } }
  const settings = createAppearance(ctx, Config({}).theme)
  const valid = { theme: 'compact', expectedTheme: 'furina' }
  for (const body of [
    null, [], ['compact', 'furina'], 'compact', {}, { theme: 'compact' }, { expectedTheme: 'furina' },
    { ...valid, config: {} }, { ...valid, theme: 'other' }, { ...valid, expectedTheme: 'other' },
    { ...valid, theme: ['compact'] }, { ...valid, expectedTheme: 'constructor' },
    { __proto__: { expectedTheme: 'furina' }, theme: 'compact', config: {} },
  ]) {
    const result = await settings.save(body)
    assert.equal(result?.ok, false)
    assert.equal(result.error.code, 'bad-request')
    assert.deepEqual(result.appearance, { theme: 'furina', canEdit: true })
  }
  assert.equal(edits, 0)
})

test('appearance: serialized compare and failure', async () => {
  const entry = {}
  const legacy = { enabled: false, community: { enabled: true, client: { version: 'old' } } }
  let current = structuredClone(legacy)
  const commits = []
  let lock = Promise.resolve()
  const editor = {
    edit(target, change) {
      const pending = lock.then(() => {
        assert.equal(target, entry)
        // Config overrides replace the whole inherited object, not individual keys.
        current = change(structuredClone(current), { theme: 'starlight', enabled: true })
        commits.push(current)
      })
      lock = pending.catch(() => {})
      return pending
    },
  }
  const ctx = { fiber: { entry }, get: key => key === 'configEditor' ? editor : undefined }
  const settings = createAppearance(ctx, { get: () => current.theme ?? 'furina' })
  const request = { theme: 'compact', expectedTheme: 'furina' }
  const [saved, conflict] = await Promise.all([settings.save(request), settings.save({ ...request, theme: 'breeze' })])
  assert.deepEqual(saved, { ok: true, appearance: { theme: 'compact', canEdit: true } })
  assert.equal(conflict.ok, false)
  assert.equal(conflict.error.code, 'appearance-conflict')
  assert.equal(conflict.appearance.theme, 'compact')
  assert.deepEqual(await settings.save(request), saved)
  assert.deepEqual(commits, [{ ...legacy, theme: 'compact' }])
})

test('appearance: rejected or ineffective writes never report success or expose internal errors', async () => {
  for (const reject of [false, true]) {
    let effective = 'breeze'
    const editor = {
      async edit(entry, change) {
        change({ theme: effective }, {})
        effective = 'compact'
        if (reject) throw new Error('private host diagnostic')
      },
    }
    const ctx = { fiber: { entry: {} }, get: () => editor }
    const settings = createAppearance(ctx, { get: () => effective })
    const result = await settings.save({ theme: 'starlight', expectedTheme: 'breeze' })
    assert.equal(result.ok, false)
    assert.equal(result.error.code, 'appearance-save-failed')
    assert.ok(result.error.message)
    assert.doesNotMatch(JSON.stringify(result), /private host diagnostic/)
    assert.deepEqual(result.appearance, { theme: 'compact', canEdit: true })
  }
})
