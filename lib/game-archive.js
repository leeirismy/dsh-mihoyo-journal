import fs from 'node:fs'
import path from 'node:path'
import { randomUUID } from 'node:crypto'
import { isDeepStrictEqual } from 'node:util'
import { validateRecord } from './game-record.js'
import { normalizeLegacyRolls } from './starrail-record.js'

const maxBytes = 8 * 1024 * 1024
const key = profile => `${profile.region}:${profile.uid}`
const timestamp = n => Number.isSafeInteger(n) && n > 0 && n <= 8640000000000000

function check(valid) {
  if (!valid) throw new Error('invalid game archive')
}

function checkOwner(owner) {
  if (typeof owner !== 'string' || !/^\d{1,32}$/.test(owner)) throw new Error('missing owner')
}

function shape(value, names) {
  check(value && Object.getPrototypeOf(value) === Object.prototype && Object.keys(value).length === names.length
    && names.every(name => Object.hasOwn(value, name)))
}

function list(rows, limit) {
  check(Array.isArray(rows) && rows.length <= limit && Object.keys(rows).length === rows.length)
}

function recordKeys(game, kind, rows, readLegacy = false) {
  list(rows, kind === 'profile' ? 32 : 1024)
  const keys = new Set()
  for (const row of rows) {
    if (readLegacy && kind === 'detail' && game === 'starrail') normalizeLegacyRolls(row)
    else validateRecord(game, kind, row)
    keys.add(kind === 'profile' ? key(row) : row.id)
  }
  check(keys.size === rows.length)
  return keys
}

function validateSnapshot(game, s, readLegacy = false) {
  shape(s, ['profile', 'characters', 'syncedAt', 'details', 'detailTime', 'previous', 'partial'])
  validateRecord(game, 'profile', s.profile)
  check(timestamp(s.syncedAt) && typeof s.previous === 'boolean' && typeof s.partial === 'boolean')
  const ids = recordKeys(game, 'hero', s.characters)
  const details = recordKeys(game, 'detail', s.details, readLegacy)
  for (const id of details) check(ids.has(id))
  check(details.size ? timestamp(s.detailTime) : s.detailTime === null && !s.previous)
  if (details.size && details.size < ids.size) check(s.partial)
}

function validate(game, data, { readLegacy = false } = {}) {
  shape(data, ['version', 'game', 'profiles', 'snapshots'])
  check(data.version === 1 && data.game === game)
  const bound = recordKeys(game, 'profile', data.profiles)
  list(data.snapshots, 32)
  for (const s of data.snapshots) {
    validateSnapshot(game, s, readLegacy)
    check(bound.delete(key(s.profile)))
  }
  return data
}

// A raw number without a verified unit can be shown, but not subtracted.
const displayable = stat => stat?.value != null || /[0-9０-９]/u.test(stat?.raw ?? '')
const numeric = stat => stat.value !== null

function lostPiece(before, after, partial) {
  if (before === 'unknown' || after === null) return false
  if (before === null) return partial && after === 'unknown'
  if (after === 'unknown' || (!partial && before.main && !after.main)) return true
  // IDs identify models, not instances. Reject a loss of coverage, never merge pieces.
  if (before.id === after.id && before.setId !== null && after.setId === null) return true
  if (before.level !== null && after.level === null) return true
  if (before.main?.value != null && after.main?.value == null) return true
  if (partial && displayable(before.main) && !displayable(after.main)) return true
  // On an incomplete piece, adding a raw roll need not make any existing
  // numeric roll less reliable. Compare both counts before testing whole groups.
  if (partial && !before.subsComplete && !after.subsComplete && before.id === after.id
    && before.rarity === after.rarity && before.level === after.level) {
    return [numeric, displayable].some(test => before.subs.filter(test).length > after.subs.filter(test).length)
  }
  // A lower level can explain fewer active rolls, not missing or invalid values.
  if (before.subs.some(numeric) && !after.subs.some(numeric)) return true
  if (partial && before.subs.some(displayable) && !after.subs.some(displayable)) return true
  if (before.subs.length && before.subs.every(numeric) && !after.subs.every(numeric)) return true
  const shorter = after.level !== null && after.level < before.level
    && after.subs.length > 0 && after.subs.length < before.subs.length && after.subs.every(numeric)
  // Older Star Rail records could mark an unreadable main as complete.
  if (before.main?.value == null && after.subs.length >= before.subs.length) return false
  return before.subsComplete && !after.subsComplete && !shorter
}

function knownFields(detail, partial) {
  // Full refreshes may legitimately change the stat list. A partial retry
  // must account for each known field, not just the number of rows returned.
  const fields = new Set()
  for (const stat of detail.panel) {
    for (const field of ['base', 'final']) {
      if (stat[field] !== null) fields.add(partial ? `panel:${stat.key}:${stat.unit}:${field}` : 'panel')
    }
  }
  for (const skill of detail.skills) {
    if (skill.level !== null) fields.add(partial ? `skill:${skill.key}` : 'skills')
  }
  if (partial && Object.hasOwn(detail, 'weapon')) fields.add('weapon')
  return fields
}

function hasCoverageMissingFrom(previous, details, partial) {
  const byId = new Map(details.map(row => [row.id, row]))
  return previous.some(row => {
    const next = byId.get(row.id)
    if (!next || !knownFields(row, partial).isSubsetOf(knownFields(next, partial))) return true
    if (row.weapon && next.weapon !== null) {
      if (!next.weapon || (row.weapon.level !== null && next.weapon.level === null)) return true
      if (row.weapon.id === next.weapon.id && row.weapon.refinement !== null && next.weapon.refinement === null) return true
    }
    return row.slots.some((piece, i) => lostPiece(piece, next.slots[i], partial))
  })
}

function retainPrevious(previous, next) {
  if (!previous.details.length) return false
  if (hasCoverageMissingFrom(previous.details, next.details, next.partial)) return true
  // A partial result must improve an already partial batch, not merely replace it.
  return next.partial && (!previous.partial || !hasCoverageMissingFrom(next.details, previous.details, true))
}

export class GameArchive {
  constructor(directory, game) {
    if (!['starrail', 'zzz'].includes(game)) throw new Error('invalid archive game')
    this.directory = directory
    this.game = game
  }

  file(owner) {
    checkOwner(owner)
    return path.join(this.directory, `roster-${this.game}-${owner}.json`)
  }

  read(owner) {
    const file = this.file(owner)
    const info = fs.lstatSync(file, { throwIfNoEntry: false })
    if (!info) return { version: 1, game: this.game, profiles: [], snapshots: [] }
    if (!info.isFile() || info.size > maxBytes) throw new Error('invalid archive file')
    const bytes = fs.readFileSync(file, { flag: fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW })
    const data = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes))
    return validate(this.game, data, { readLegacy: true })
  }

  #write(owner, data) {
    const file = this.file(owner), tmp = `${file}.${randomUUID()}.tmp`
    const text = JSON.stringify(validate(this.game, data))
    if (Buffer.byteLength(text) > maxBytes) throw new Error('oversize archive')
    fs.mkdirSync(this.directory, { recursive: true, mode: 0o700 })
    try {
      fs.writeFileSync(tmp, text, { mode: 0o600, flag: 'wx' })
      fs.renameSync(tmp, file)
    } catch (error) {
      if (error.code !== 'EEXIST') fs.rmSync(tmp, { force: true })
      throw error
    }
  }

  deleteAccount(owner) {
    const file = this.file(owner), prefix = path.basename(file) + '.'
    const suffix = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.tmp$/
    let failed = false
    const remove = name => {
      try { fs.rmSync(name, { force: true }) } catch { failed = true }
    }
    remove(file)
    try {
      for (const name of fs.readdirSync(this.directory)) {
        if (name.startsWith(prefix) && suffix.test(name.slice(prefix.length))) remove(path.join(this.directory, name))
      }
    } catch (error) { if (error.code !== 'ENOENT') failed = true }
    if (failed) throw new Error('incomplete roster cleanup')
  }

  pruneUnbound(owner, profiles) {
    const bound = recordKeys(this.game, 'profile', profiles)
    if (!bound.size) return this.deleteAccount(owner)
    const data = this.read(owner)
    if (data.profiles.some(profile => !bound.has(key(profile)))) {
      data.profiles = profiles
      data.snapshots = data.snapshots.filter(s => bound.has(key(s.profile)))
      this.#write(owner, data)
    }
  }

  #forUpdate(owner, profile) {
    let data
    try { data = this.read(owner) } catch { return {} }
    return { data, old: data.snapshots.find(s => key(s.profile) === key(profile)) }
  }

  #persist(owner, { data, old }, snapshot) {
    validateSnapshot(this.game, snapshot)
    if (data) {
      data.snapshots = [snapshot, ...data.snapshots.filter(s => s !== old)]
      try {
        this.#write(owner, data)
        return { snapshot, retained: false }
      } catch { /* Return the normalized result only for this session. */ }
    }
    return { snapshot, retained: false, unsaved: true }
  }

  saveRoster(owner, { profiles, profile, characters, syncedAt }) {
    checkOwner(owner)
    const bound = recordKeys(this.game, 'profile', profiles)
    check(bound.has(key(profile)))
    const archive = this.#forUpdate(owner, profile)
    const ids = new Set(characters.map(c => c.id))
    const details = archive.old?.details.filter(d => ids.has(d.id)) ?? []
    const previous = details.length > 0
    // Only pruneUnbound may remove a binding, including one without a snapshot.
    if (archive.data?.profiles.some(p => !bound.has(key(p)))) archive.data = null
    if (archive.data) archive.data.profiles = profiles
    return this.#persist(owner, archive, { profile, characters, syncedAt, details, previous,
      detailTime: previous ? archive.old.detailTime : null,
      partial: previous && (archive.old.partial || details.length < characters.length) })
  }

  saveDetails(owner, { snapshot, diskSnapshot, details, detailTime, partial = false }) {
    checkOwner(owner)
    validateSnapshot(this.game, snapshot)
    check(typeof partial === 'boolean')
    const next = { ...snapshot, details, detailTime: details.length ? detailTime : null, previous: false,
      partial: partial || details.length < snapshot.characters.length }
    validateSnapshot(this.game, next)

    // A missing baseline means the roster itself was session-only. Never write
    // into an older roster, even if its timestamp happens to be the same.
    const archive = diskSnapshot ? this.#forUpdate(owner, snapshot.profile) : {}
    const unchanged = diskSnapshot && isDeepStrictEqual(archive.old, diskSnapshot)
      && snapshot.syncedAt === diskSnapshot.syncedAt && isDeepStrictEqual(snapshot.profile, diskSnapshot.profile)
      && isDeepStrictEqual(snapshot.characters, diskSnapshot.characters)
    if (retainPrevious(snapshot, next)) {
      const kept = { ...snapshot, previous: true }
      if (!unchanged || !isDeepStrictEqual(snapshot, diskSnapshot)) return { snapshot: kept, retained: true, unsaved: true }
      if (snapshot.previous) return { snapshot, retained: true }
      return { ...this.#persist(owner, archive, kept), retained: true }
    }
    if (!unchanged) return { snapshot: next, retained: false, unsaved: true }
    return this.#persist(owner, archive, next)
  }
}
