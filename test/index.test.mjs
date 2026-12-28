import assert from 'node:assert/strict'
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
