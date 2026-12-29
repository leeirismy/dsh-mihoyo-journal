import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { name, inject } from '../index.js'

// The host half must stay loadable across DSH upgrades: the timer service key
// moved to `std:timer` in 0.4.0, and injecting the old `timer` silently stops
// the plugin from activating (the panel then reports a 404 on /api/mys/*).
test('host half injects the current service keys', () => {
  assert.equal(name, 'mys-checkin')
  assert.deepEqual([...inject].sort(), ['connection', 'std:timer'])
  assert.ok(!inject.includes('timer'))
})

test('MiHoYo Journal exports both plugin manager locales under the original package ID', () => {
  for (const [locale, expected] of [['zh', '旅行日记'], ['en', 'MiHoYo Journal']]) {
    const url = import.meta.resolve(`@local/dsh-mys-checkin/locale/${locale}.json`)
    const { meta } = JSON.parse(readFileSync(new URL(url), 'utf8'))
    assert.equal(meta.title, expected)
    assert.ok(meta.description.trim())
  }
})
