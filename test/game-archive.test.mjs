import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { RosterArchive } from '../lib/roster-archive.js'
import { GameArchive } from '../lib/game-archive.js'
import { parseStarRail } from '../lib/starrail-record.js'
import { srProfile, srHero, srDetail, starRailData, zzzProfile, zzzHero, zzzDetail } from './fixtures/game-record.mjs'

const owner = '900000', other = '900001'
const roster = { profiles: [srProfile], profile: srProfile, characters: [srHero], syncedAt: 10 }
const duo = { ...roster, characters: [srHero, { ...srHero, id: '8003' }] }
const trio = { ...duo, characters: [...duo.characters, { ...srHero, id: '8004' }] }
const batch = () => [srDetail(), { ...srDetail(), id: '8003' }]
const finish = (archive, snapshot, details, options) => archive.saveDetails(owner, {
  snapshot, diskSnapshot: snapshot, details, detailTime: 20, partial: false, ...options,
})

function setup(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'journal-archive-'))
  t.after(() => fs.rmSync(dir, { force: true, recursive: true }))
  return { dir, sr: new GameArchive(dir, 'starrail'), file: path.join(dir, `roster-starrail-${owner}.json`) }
}

test('archive: same owner and uid, different games', t => {
  const { dir, sr, file } = setup(t)
  const gs = new RosterArchive(dir), zz = new GameArchive(dir, 'zzz')
  const z = { ...zzzProfile, uid: srProfile.uid }, g = { ...z, region: 'cn_gf01' }
  gs.saveRoster(owner, { ...roster, profile: g, profiles: [g], characters: [] })
  zz.saveRoster(owner, { ...roster, profile: z, profiles: [z], characters: [zzzHero] })
  sr.saveRoster(owner, roster)
  sr.saveRoster(other, roster)
  assert.equal(fs.statSync(file).mode & 0o777, 0o600)
  const beforeZ = zz.read(owner), beforeG = gs.read(owner)
  for (const data of [beforeZ, beforeG, sr.read(owner), sr.read(other)]) assert.equal(data.snapshots.length, 1)
  const unrelated = [`roster-${owner}.json`, `roster-zzz-${owner}.json`, `roster-starrail-${other}.json`]
  const bytes = () => unrelated.map(name => fs.readFileSync(path.join(dir, name)))
  const before = bytes()
  sr.pruneUnbound(owner, [])
  assert.deepEqual(sr.read(owner), { version: 1, game: 'starrail', profiles: [], snapshots: [] })
  assert.equal(fs.existsSync(file), false)
  assert.deepEqual(zz.read(owner), beforeZ)
  assert.deepEqual(gs.read(owner), beforeG)
  assert.deepEqual(bytes(), before)
})

test('archive: composite binding keys and only explicit removal can prune', t => {
  const { sr, file, dir } = setup(t)
  const second = { ...srProfile, region: 'prod_gf_cn' }, profiles = [second, srProfile]
  const first = sr.saveRoster(owner, { ...roster, profiles }).snapshot
  assert.equal(sr.saveRoster(owner, roster).unsaved, true)
  assert.deepEqual(sr.read(owner).profiles, profiles)
  sr.saveRoster(owner, { ...roster, profiles, profile: second })
  assert.equal(sr.read(owner).snapshots.length, 2)
  const before = fs.readFileSync(file)
  for (const game of ['genshin', '../zzz', 'constructor', null]) assert.throws(() => new GameArchive(dir, game))
  for (const value of ['../900000', '1'.repeat(33), 1234, null, '']) {
    assert.throws(() => sr.read(value))
    assert.throws(() => sr.deleteAccount(value))
    assert.throws(() => sr.saveRoster(value, roster))
    assert.throws(() => sr.saveDetails(value, { snapshot: first, diskSnapshot: null, details: [srDetail()], detailTime: 20 }))
  }
  for (const bad of [null, {}, [{}], [srProfile, srProfile], Array(2), [{ ...second, token: 'invalid' }]]) {
    assert.throws(() => sr.pruneUnbound(owner, bad))
  }
  assert.equal(sr.saveRoster(owner, roster).unsaved, true)
  assert.deepEqual(fs.readFileSync(file), before)
  sr.pruneUnbound(owner, [srProfile])
  assert.deepEqual(sr.read(owner).snapshots.map(s => s.profile), [srProfile])
  assert.deepEqual(sr.read(owner).profiles, [srProfile])
})

test('archive: malformed records, wrong game and added keys are not writable or readable', t => {
  const { sr, file } = setup(t)
  sr.saveRoster(owner, roster)
  const before = fs.readFileSync(file)
  const many = Array.from({ length: 1025 }, (_, i) => ({ ...srHero, id: String(i + 1) }))
  for (const fields of [{ syncedAt: 0 }, { profiles: [srProfile, srProfile] }, { profile: zzzProfile },
    { characters: [srHero, srHero] }, { characters: [{ ...srHero, cursor: 'invalid' }] }, { characters: [zzzHero] },
    { characters: many }, { characters: Array(1) },
    { profiles: [srProfile, ...many.slice(0, 32).map((_, i) => ({ ...srProfile, uid: String(i + 100000) }))] }]) {
    assert.throws(() => sr.saveRoster(owner, { ...roster, ...fields }))
  }
  assert.deepEqual(fs.readFileSync(file), before)
  for (const corrupt of [data => { data.game = 'zzz' }, data => { data.version = 2 }, data => { data.owner = owner },
    data => { data.snapshots.push(data.snapshots[0]) }, data => { data.profiles = [] },
    data => { data.snapshots[0].session = 'invalid' }, data => { data.snapshots[0].characters[0].rarity = 'A' }]) {
    const data = JSON.parse(before)
    corrupt(data)
    fs.writeFileSync(file, JSON.stringify(data))
    assert.throws(() => sr.read(owner))
    const live = sr.saveRoster(owner, { ...roster, syncedAt: 20 })
    assert.equal(live.unsaved, true)
    assert.equal(live.snapshot.syncedAt, 20)
    assert.throws(() => sr.pruneUnbound(owner, [srProfile]))
    assert.equal(fs.readFileSync(file, 'utf8'), JSON.stringify(data))
  }
})

test('archive: upgrading a legacy unreadable main does not freeze subsequent Star Rail updates', t => {
  const { sr } = setup(t)
  const data = starRailData()
  data.avatar_list[0].ornaments[0].main_property.value = '未知'
  const [fresh] = parseStarRail(data).details
  const legacy = structuredClone(fresh)
  legacy.slots[5].subsComplete = true
  const old = finish(sr, sr.saveRoster(owner, roster).snapshot, [legacy]).snapshot
  fresh.skills[0].level = 3
  const next = finish(sr, old, [fresh], { detailTime: 30 })
  assert.equal(next.retained, false)
  assert.equal(next.snapshot.detailTime, 30)
  assert.deepEqual(sr.read(owner).snapshots[0].details, [fresh])
})

test('archive: legacy Star Rail speed conflicts are raw-only on open and cannot block a fresh sync', t => {
  const { sr, file, dir } = setup(t)
  const data = starRailData()
  const boots = data.avatar_list[0].relics.find(piece => piece.pos === 4)
  boots.main_property = { property_type: 51, value: '25' }
  boots.properties = [{ property_type: 51, value: '2%' }]
  const [fresh] = parseStarRail(data).details
  finish(sr, sr.saveRoster(owner, roster).snapshot, [fresh])
  const old = sr.read(owner)
  // The old parser only checked duplicates within the substats.
  Object.assign(old.snapshots[0].details[0].slots[3].main, { unit: 'flat', value: 25 })
  const bytes = JSON.stringify(old)
  fs.writeFileSync(file, bytes)
  const reopened = new GameArchive(dir, 'starrail')
  assert.deepEqual(reopened.read(owner).snapshots[0].details, [fresh])
  assert.equal(fs.readFileSync(file, 'utf8'), bytes, 'opening an old record is read-only')
  const latest = reopened.saveRoster(owner, { ...roster, syncedAt: 30 }).snapshot
  const saved = finish(reopened, latest, [fresh], { detailTime: 40 })
  assert.equal(saved.retained, false)
  assert.equal(saved.unsaved, undefined)
  assert.deepEqual(sr.read(owner).snapshots[0], { ...latest, details: [fresh], previous: false, detailTime: 40 })
})

test('archive: inconsistent set or completeness metadata blocks reading and overwriting local data', t => {
  const { sr, file } = setup(t)
  const data = starRailData()
  data.avatar_list[0].ornaments[0].id = 63016
  const [detail] = parseStarRail(data).details
  finish(sr, sr.saveRoster(owner, roster).snapshot, [detail])
  const saved = sr.read(owner)
  assert.equal(saved.snapshots[0].details[0].slots[5].setId, '301')
  for (const change of [{ setId: '302' }, { subs: [], subsComplete: true }]) {
    const corrupt = structuredClone(saved)
    Object.assign(corrupt.snapshots[0].details[0].slots[5], change)
    const bytes = JSON.stringify(corrupt)
    fs.writeFileSync(file, bytes)
    assert.throws(() => sr.read(owner))
    assert.equal(sr.saveRoster(owner, roster).unsaved, true)
    assert.equal(fs.readFileSync(file, 'utf8'), bytes)
  }
})

test('archive: first partial batch, full retry and matching IDs after roster refresh', t => {
  const { sr, file } = setup(t)
  const list = sr.saveRoster(owner, duo).snapshot
  const invalid = srDetail()
  invalid.slots[0].main.receipt = 'invalid'
  for (const details of [[invalid], [srDetail(), srDetail()], [{ ...srDetail(), id: '123' }]]) {
    assert.throws(() => finish(sr, list, details))
  }
  assert.deepEqual(sr.read(owner).snapshots, [list])
  const first = finish(sr, list, [srDetail()])
  assert.equal(first.retained, false)
  assert.deepEqual(sr.read(owner).snapshots[0], { ...list, details: [srDetail()], detailTime: 20, partial: true })
  const full = finish(sr, first.snapshot, batch().reverse(), { detailTime: 30 })
  assert.equal(full.snapshot.partial, false)
  assert.equal(full.snapshot.previous, false)
  const fresh = sr.saveRoster(owner, { ...duo, characters: [srHero, { ...srHero, id: '8004' }], syncedAt: 40 })
  assert.deepEqual(fresh.snapshot.details, [srDetail()])
  assert.equal(fresh.snapshot.detailTime, 30)
  assert.equal(fresh.snapshot.previous, true)
  assert.equal(fresh.snapshot.partial, true)
  assert.deepEqual(sr.read(owner).snapshots, [fresh.snapshot])
  const bad = sr.read(owner)
  bad.snapshots[0].details[0].slots[0].main.receipt = 'invalid'
  fs.writeFileSync(file, JSON.stringify(bad))
  assert.throws(() => sr.read(owner))
  assert.equal(finish(sr, fresh.snapshot, [srDetail()]).unsaved, true)
  assert.equal(fs.readFileSync(file, 'utf8'), JSON.stringify(bad))
})

for (const game of ['starrail', 'zzz']) {
  test(`archive: ${game} losing a known panel or skill group retains the whole batch and its date`, t => {
    const { dir } = setup(t), archive = new GameArchive(dir, game)
    const list = game === 'starrail' ? duo : { ...roster, profiles: [zzzProfile], profile: zzzProfile,
      characters: [zzzHero, { ...zzzHero, id: '1002' }] }
    const known = game === 'starrail' ? batch() : [zzzDetail(), zzzDetail('1002')]
    known[0].panel = [{ key: 'cr', name: '暴击率', unit: 'percent', base: 0, final: 0 }]
    known[0].skills[0].level = 0
    const first = finish(archive, archive.saveRoster(owner, list).snapshot, known).snapshot
    const current = archive.saveRoster(owner, { ...list, syncedAt: 30 }).snapshot
    for (const degrade of [d => { d.panel = [] }, d => { d.skills = [] }, d => { d.skills[0].level = null }]) {
      const incoming = structuredClone(known).reverse()
      incoming[0].skills[0].level = 12
      degrade(incoming[1])
      const result = finish(archive, current, incoming, { detailTime: 40 })
      assert.equal(result.retained, true)
      assert.deepEqual(result.snapshot, { ...first, syncedAt: 30, previous: true })
      assert.deepEqual(new GameArchive(dir, game).read(owner).snapshots, [result.snapshot])
    }
    const changed = structuredClone(known).reverse()
    changed[1].skills[0].level = 5
    changed[1].panel[0].final = 20
    const fresh = finish(archive, current, changed, { detailTime: 50 })
    assert.equal(fresh.retained, false)
    assert.deepEqual(archive.read(owner).snapshots[0].details, changed)
  })
}

test('archive: a partial batch may grow without losing a person or mixing old and new details', t => {
  const { sr, dir } = setup(t)
  const first = finish(sr, sr.saveRoster(owner, trio).snapshot, [srDetail()]).snapshot
  const latest = sr.saveRoster(owner, { ...trio, syncedAt: 30 }).snapshot
  const incoming = batch().reverse()
  incoming[1].skills[0].level = 4
  for (const degrade of [d => { d.id = '8004' }, d => { d.panel = [] }, d => { d.slots[0] = 'unknown' }]) {
    const bad = structuredClone(incoming)
    degrade(bad[1])
    assert.equal(finish(sr, latest, bad, { detailTime: 35 }).retained, true)
    assert.deepEqual(sr.read(owner).snapshots[0].details, first.details)
  }
  const more = finish(sr, latest, incoming, { detailTime: 40 })
  assert.equal(more.retained, false)
  assert.deepEqual(new GameArchive(dir, 'starrail').read(owner).snapshots[0],
    { ...latest, partial: true, previous: false, details: incoming, detailTime: 40 })
  const late = finish(sr, latest, incoming, { detailTime: 50 })
  assert.equal(late.unsaved, true)
  assert.equal(sr.read(owner).snapshots[0].detailTime, 40)
})

test('archive: filling in an existing partial row also improves coverage', t => {
  const { sr } = setup(t)
  const bare = { ...srDetail(), skills: [], panel: [] }
  const old = finish(sr, sr.saveRoster(owner, duo).snapshot, [bare]).snapshot
  const next = finish(sr, old, [srDetail()], { detailTime: 30 })
  assert.equal(next.retained, false)
  assert.equal(next.snapshot.partial, true)
  assert.deepEqual(sr.read(owner).snapshots[0].details, [srDetail()])
})

for (const field of ['subs', 'panel', 'skills']) {
  test(`archive: partial retries may add readable ${field} but cannot trade them for another character`, t => {
    const { sr } = setup(t)
    const sparse = srDetail(), richer = srDetail()
    if (field === 'subs') richer.slots[0].subs.push(
      { key: 'atk', name: '攻击力', value: 19, unit: 'flat', raw: '19' },
      { key: 'spd', name: '速度', value: 2, unit: 'flat', raw: '2' })
    if (field === 'panel') richer.panel.push({ key: 'atk', name: '攻击力', unit: 'flat', base: 0, final: 10 })
    if (field === 'skills') richer.skills.push({ key: '456', name: '普攻', level: 0 })
    const first = finish(sr, sr.saveRoster(owner, trio).snapshot, [sparse]).snapshot
    const improved = finish(sr, first, [richer], { detailTime: 30 })
    assert.equal(improved.retained, false)
    const losing = finish(sr, improved.snapshot, [sparse, { ...srDetail(), id: '8003' }], { detailTime: 40 })
    assert.equal(losing.retained, true)
    assert.deepEqual(sr.read(owner).snapshots[0], { ...first, details: [richer], detailTime: 30, previous: true })
  })
}

for (const [field, omit] of [
  ['base', row => { row.panel[0].base = null }],
  ['final', row => { row.panel[0].final = null }],
  ['confirmed empty weapon', row => { delete row.weapon }],
  ['confirmed empty slot', row => { row.slots[1] = 'unknown' }],
  ['numeric raw main', row => { row.slots[0].main.raw = '—' }],
  ['numeric raw sub', row => { row.slots[0].subs[0].raw = '未知' }],
]) {
  test(`archive: partial retries recognize both loss and recovery of ${field}`, t => {
    const { sr, dir } = setup(t)
    const known = srDetail()
    known.weapon = null
    known.panel[0].base = 0
    const piece = known.slots[0]
    piece.main = { key: 'sr:923', name: null, raw: '4.2%', unit: null, value: null }
    piece.subs = [{ key: 'sr:924', name: null, raw: '0', unit: null, value: null }]
    const sparse = structuredClone(known)
    omit(sparse)
    const first = finish(sr, sr.saveRoster(owner, trio).snapshot, [sparse]).snapshot
    const improved = finish(sr, first, [known], { detailTime: 30 })
    assert.equal(improved.retained, false, 'filling one field is progress even without another person')
    const loss = finish(sr, improved.snapshot, [sparse, { ...srDetail(), id: '8003' }], { detailTime: 40 })
    assert.equal(loss.retained, true, 'an extra person cannot compensate for a lost field')
    assert.deepEqual(new GameArchive(dir, 'starrail').read(owner).snapshots[0],
      { ...first, details: [known], previous: true, detailTime: 30 })
  })
}

test('archive: a placeholder main is neither a gain nor a loss for partial retries', t => {
  const { sr } = setup(t)
  const missing = srDetail(), placeholder = srDetail()
  missing.slots[0].main = null
  placeholder.slots[0].main = { key: 'hp', name: '生命值', value: null, unit: null, raw: '未知' }
  const old = finish(sr, sr.saveRoster(owner, trio).snapshot, [missing]).snapshot
  const kept = finish(sr, old, [placeholder], { detailTime: 30 })
  assert.equal(kept.retained, true)
  const extra = { ...srDetail(), id: '8003' }
  const withMore = finish(sr, kept.snapshot, [placeholder, extra], { detailTime: 40 })
  assert.equal(withMore.retained, false)
  extra.panel.push({ key: 'atk', name: '攻击力', unit: 'flat', base: 2, final: 3 })
  const latest = finish(sr, sr.read(owner).snapshots[0], [missing, extra], { detailTime: 50 })
  assert.equal(latest.retained, false)
  assert.equal(sr.read(owner).snapshots[0].detailTime, 50)
})

test('archive: partial retries preserve a raw substat even when both responses omit level', t => {
  const { sr } = setup(t)
  const known = srDetail()
  known.slots[0].level = null
  known.slots[0].subs.push({ key: 'sr:924', name: null, raw: '0', unit: null, value: null })
  const sparse = structuredClone(known)
  sparse.slots[0].subs[1].raw = '未知'
  const old = finish(sr, sr.saveRoster(owner, trio).snapshot, [sparse]).snapshot
  const updated = finish(sr, old, [known], { detailTime: 30 })
  assert.equal(updated.retained, false)
  const loss = finish(sr, updated.snapshot, [sparse, { ...srDetail(), id: '8003' }], { detailTime: 40 })
  assert.equal(loss.retained, true)
  assert.deepEqual(sr.read(owner).snapshots[0].details, [known])
})

test('archive: adding a raw roll alongside a numeric roll improves an incomplete partial piece', t => {
  const { sr } = setup(t)
  const old = finish(sr, sr.saveRoster(owner, trio).snapshot, [srDetail()]).snapshot
  const richer = srDetail()
  richer.slots[0].subs.push({ key: 'sr:924', name: null, raw: '4.2％', unit: null, value: null })
  const updated = finish(sr, old, [richer], { detailTime: 30 })
  assert.equal(updated.retained, false)
  assert.equal(finish(sr, updated.snapshot, batch(), { detailTime: 40 }).retained, true)
  assert.deepEqual(sr.read(owner).snapshots[0].details, [richer])
})

test('archive: a partial retry cannot trade known keys or units for other rows, even when counts grow', t => {
  const { sr } = setup(t)
  const known = srDetail()
  known.skills.push({ key: '456', name: '普攻', level: 4 })
  known.panel.push({ key: 'atk', name: '攻击力', unit: 'flat', base: 2, final: 3 })
  const old = finish(sr, sr.saveRoster(owner, trio).snapshot, [known]).snapshot
  const updated = structuredClone(known)
  updated.skills.reverse()[0].level = 6
  updated.panel.reverse()[0].base = 0
  const fresh = sr.saveRoster(owner, { ...trio, syncedAt: 25 }).snapshot
  const addPerson = row => finish(sr, fresh, [{ ...srDetail(), id: '8003' }, row], { detailTime: 30 })
  for (const replace of [d => { d.skills[1].key = '999' }, d => { d.panel[1].key = 'def' },
    d => { d.panel[1].unit = 'percent' }, d => { d.skills[1].key = '456' }]) {
    const incoming = structuredClone(updated)
    replace(incoming)
    assert.equal(addPerson(incoming).retained, true)
    assert.deepEqual(sr.read(owner).snapshots[0].details, old.details)
  }
  assert.equal(addPerson(updated).retained, false, 'order and changed numeric values are not coverage')
  assert.deepEqual(sr.read(owner).snapshots[0].details[1], updated)
})

test('archive: incomplete and concurrent', t => {
  const { sr, file } = setup(t)
  const list = sr.saveRoster(owner, duo).snapshot
  const old = finish(sr, list, batch()).snapshot
  const changed = batch()
  changed[0].slots[0].level = 12
  const lost = finish(sr, old, changed.slice(0, 1), { detailTime: 30 })
  assert.equal(lost.retained, true)
  const after = sr.read(owner).snapshots[0]
  assert.deepEqual(after.details, old.details)
  assert.deepEqual(after, { ...old, previous: true })
  assert.deepEqual(lost.snapshot, after)
  assert.equal(finish(sr, after, changed, { partial: true }).retained, true)
  const winner = finish(sr, after, changed)
  assert.equal(winner.retained, false)
  const bytes = fs.readFileSync(file)
  const race = finish(sr, after, batch())
  assert.equal(race.unsaved, true)
  assert.deepEqual(race.snapshot.details, batch())
  assert.deepEqual(fs.readFileSync(file), bytes)
  sr.pruneUnbound(owner, [])
  const late = finish(sr, winner.snapshot, [])
  assert.equal(late.unsaved, true)
  assert.equal(late.retained, true)
  assert.equal(fs.existsSync(file), false)
})

test('archive: a different region updated mid-sync survives detail completion', t => {
  const { sr } = setup(t)
  const second = { ...srProfile, region: 'prod_gf_cn' }, profiles = [second, srProfile]
  const list = sr.saveRoster(owner, { ...roster, profiles }).snapshot
  const otherList = sr.saveRoster(owner, { ...roster, profiles, profile: second }).snapshot
  const otherDetail = srDetail()
  otherDetail.slots[0].level = 10
  const newer = finish(sr, otherList, [otherDetail]).snapshot
  const done = finish(sr, list, [srDetail()])
  assert.deepEqual(sr.read(owner).snapshots, [done.snapshot, newer])
})

test('archive: losing one reliable piece or weapon keeps the entire previous batch by character ID', t => {
  const { sr } = setup(t)
  const first = sr.saveRoster(owner, duo).snapshot
  const details = batch()
  details[1].slots[0] = null
  const old = finish(sr, first, details).snapshot
  const latest = sr.saveRoster(owner, { ...duo, syncedAt: 30 }).snapshot
  for (const degrade of [d => { d.slots[0] = 'unknown' }, d => { delete d.weapon }, d => { d.weapon.level = null },
    d => { d.slots[0].main = null }, d => { d.slots[0].level = null },
    d => { d.slots[0].main.value = null }, d => { d.slots[0].subs = []; d.slots[0].subsComplete = false }]) {
    const incoming = batch().reverse()
    incoming[0].skills[0].level = 2
    degrade(incoming[1])
    const result = finish(sr, latest, incoming, { detailTime: 40 })
    assert.equal(result.retained, true)
    assert.equal(result.unsaved, undefined)
    assert.equal(result.snapshot.detailTime, 20)
    assert.deepEqual(sr.read(owner).snapshots[0].details, old.details)
  }
  const empty = batch().reverse()
  empty[1].slots[0] = null
  empty[1].weapon = null
  const saved = finish(sr, latest, empty, { detailTime: 40 })
  assert.equal(saved.retained, false)
  assert.deepEqual(sr.read(owner).snapshots[0], { ...latest, details: empty, detailTime: 40, previous: false })
})

for (const [game, field] of [['zzz', 'setId'], ['zzz', 'refinement'], ['starrail', 'refinement']]) {
  test(`archive: ${game} missing ${field} retains the batch only for the same equipped model`, t => {
    const { dir } = setup(t), archive = new GameArchive(dir, game)
    const list = game === 'starrail' ? duo : { ...roster, profiles: [zzzProfile], profile: zzzProfile,
      characters: [zzzHero, { ...zzzHero, id: '1002' }] }
    const known = game === 'starrail' ? batch() : [zzzDetail(), zzzDetail('1002')]
    if (game === 'zzz') known[0].weapon = { id: '1234', name: '飞轮', level: 20, rarity: 'B', refinement: 3, icon: null }
    const unknown = structuredClone(known)
    const item = field === 'setId' ? unknown[0].slots[5] : unknown[0].weapon
    item[field] = null
    unknown[1].skills[0].level = 12
    const first = finish(archive, archive.saveRoster(owner, list).snapshot, unknown, { detailTime: 15 })
    assert.equal(first.retained, false)
    const old = finish(archive, first.snapshot, known).snapshot
    const latest = archive.saveRoster(owner, { ...list, syncedAt: 25 }).snapshot
    const kept = finish(archive, latest, unknown, { detailTime: 30 })
    assert.equal(kept.retained, true)
    assert.deepEqual(kept.snapshot, { ...old, syncedAt: 25, previous: true })
    assert.deepEqual(new GameArchive(dir, game).read(owner).snapshots, [kept.snapshot])

    const removed = structuredClone(known)
    if (field === 'setId') removed[0].slots[5] = null
    else removed[0].weapon = null
    const unequipped = finish(archive, kept.snapshot, removed, { detailTime: 35 })
    assert.equal(unequipped.retained, false)
    assert.deepEqual(archive.read(owner).snapshots[0].details, removed)
    const restored = finish(archive, unequipped.snapshot, known, { detailTime: 36 })
    item.id = '998'
    const replaced = finish(archive, restored.snapshot, unknown, { detailTime: 40 })
    assert.equal(replaced.retained, false)
    assert.deepEqual(archive.read(owner).snapshots[0].details, unknown)
  })
}

for (const [issue, total, bad] of [['empty', 0, 0], ['unreadable', 4, 4], ['mixed', 4, 1], ['short mixed', 3, 1]]) {
  test(`archive: a lower-level disc with ${issue} rolls retains the entire old ZZZ batch`, t => {
    const { dir } = setup(t)
    const zz = new GameArchive(dir, 'zzz')
    const characters = [zzzHero, { ...zzzHero, id: '1002' }]
    const list = zz.saveRoster(owner, { ...roster, profiles: [zzzProfile], profile: zzzProfile, characters }).snapshot
    const old = finish(zz, list, [zzzDetail(), zzzDetail('1002')]).snapshot
    const incoming = [zzzDetail(), zzzDetail('1002')]
    incoming[1].skills[0].level = 12
    const disc = incoming[0].slots[5]
    disc.level = 14
    disc.subsComplete = false
    disc.subs.length = total
    for (const sub of disc.subs.slice(0, bad)) Object.assign(sub, { unit: null, value: null })
    const result = finish(zz, old, incoming, { detailTime: 30 })
    assert.equal(result.retained, true)
    assert.equal(result.snapshot.detailTime, 20)
    assert.deepEqual(result.snapshot, { ...old, previous: true })
    assert.deepEqual(zz.read(owner).snapshots, [result.snapshot])
  })
}

test('archive: shortened ZZZ stats are not proof of a failed request for a lower-level disc', t => {
  const { dir } = setup(t)
  const zz = new GameArchive(dir, 'zzz')
  const list = zz.saveRoster(owner, { ...roster, profiles: [zzzProfile], profile: zzzProfile, characters: [zzzHero] }).snapshot
  const first = finish(zz, list, [zzzDetail()], { partial: true })
  assert.equal(first.snapshot.partial, true)
  assert.equal(first.retained, false)
  const full = finish(zz, first.snapshot, [zzzDetail()]).snapshot
  const disc = zzzDetail()
  disc.slots[5].subs.pop()
  disc.slots[5].subsComplete = false
  const lost = finish(zz, full, [disc])
  assert.equal(lost.retained, true)
  assert.deepEqual(zz.read(owner).snapshots[0].details, [zzzDetail()])
  disc.slots[5].level = 2
  const next = finish(zz, lost.snapshot, [disc])
  assert.equal(next.retained, false)
  assert.equal(next.snapshot.partial, false)
  assert.deepEqual(zz.read(owner).snapshots[0].details, [disc])
  const mixed = structuredClone(disc)
  mixed.slots[5].level = 0
  mixed.slots[5].subs[0].value = null
  const degraded = finish(zz, next.snapshot, [mixed], { detailTime: 40 })
  assert.equal(degraded.retained, true)
  assert.deepEqual(zz.read(owner).snapshots[0], { ...next.snapshot, previous: true })
})

test('archive: symlinks and corrupt bytes cannot masquerade as a missing archive', t => {
  const { sr, dir, file } = setup(t)
  const target = path.join(dir, 'target')
  const valid = JSON.stringify(sr.read(owner))
  fs.symlinkSync(target, file)
  for (const exists of [false, true]) {
    if (exists) fs.writeFileSync(target, valid)
    assert.throws(() => sr.read(owner))
    assert.equal(sr.saveRoster(owner, roster).unsaved, true)
    assert.equal(fs.lstatSync(file).isSymbolicLink(), true)
  }
  sr.deleteAccount(owner)
  assert.equal(fs.readFileSync(target, 'utf8'), valid)
  fs.writeFileSync(file, '{')
  assert.throws(() => sr.read(owner))
  assert.equal(sr.saveRoster(owner, roster).unsaved, true)
  assert.equal(fs.readFileSync(file, 'utf8'), '{')
  sr.pruneUnbound(owner, [])
  assert.equal(fs.existsSync(file), false)
})

test('archive: logout removes only the matching private files and continues after a failure', t => {
  const { sr, file } = setup(t)
  const suffix = '.12345678-abcd-4def-8123-456789abcdef.tmp'
  const blocked = file + suffix, tmp = file + suffix.replace('1234', '9876')
  const unrelated = [file + '.notes.tmp', tmp + '.bak', blocked.replace(owner, other), blocked.replace('starrail', 'zzz')]
  for (const name of [file, tmp, ...unrelated]) fs.writeFileSync(name, 'fixture')
  fs.mkdirSync(blocked)
  assert.throws(() => sr.deleteAccount(owner))
  assert.equal(fs.existsSync(file), false)
  assert.equal(fs.existsSync(tmp), false)
  for (const name of unrelated) assert.equal(fs.readFileSync(name, 'utf8'), 'fixture')
})

test('archive: UTF-8 byte cap applies to both reads and atomic detail writes', t => {
  const { sr, file } = setup(t)
  const characters = Array.from({ length: 1024 }, (_, i) => ({ ...srHero, id: String(i + 1) }))
  const list = sr.saveRoster(owner, { ...roster, characters }).snapshot
  const before = fs.readFileSync(file), cap = 8 * 1024 * 1024
  const panel = Array.from({ length: 21 }, (_, i) => ({ ...srDetail().panel[0], key: `stat${i}`, name: '甲'.repeat(100) }))
  const details = characters.map(({ id }) => ({ ...srDetail(), id, panel }))
  const live = finish(sr, list, details)
  assert.equal(live.unsaved, true)
  assert.equal(live.snapshot.details.length, 1024)
  assert.ok(JSON.stringify(live.snapshot).length < cap)
  assert.deepEqual(fs.readFileSync(file), before)
  fs.appendFileSync(file, ' '.repeat(cap - before.length))
  assert.deepEqual(sr.read(owner).snapshots, [list])
  fs.appendFileSync(file, ' ')
  assert.throws(() => sr.read(owner))
  assert.equal(sr.saveRoster(owner, roster).unsaved, true)
  assert.equal(fs.statSync(file).size, cap + 1)
})

test('archive: failed roster and detail writes are session-only and leave no temporary copies', t => {
  const { sr, file, dir } = setup(t)
  const old = sr.saveRoster(owner, roster).snapshot
  const before = fs.readFileSync(file)
  const failure = t.mock.method(fs, 'renameSync', () => { throw new Error('simulated disk failure') })
  const live = sr.saveRoster(owner, duo)
  const renamed = { ...srProfile, nickname: '新昵称' }
  const updated = sr.saveRoster(owner, { ...roster, profile: renamed, profiles: [renamed] })
  assert.equal(live.unsaved, true)
  assert.deepEqual(live.snapshot.characters, duo.characters)
  const result = finish(sr, old, [srDetail()])
  assert.equal(result.unsaved, true)
  assert.deepEqual(result.snapshot.details, [srDetail()])
  failure.mock.restore()
  assert.equal(finish(sr, updated.snapshot, [srDetail()], { diskSnapshot: old }).unsaved, true)
  for (const diskSnapshot of [null, old]) {
    const late = finish(sr, live.snapshot, batch(), { diskSnapshot })
    assert.equal(late.unsaved, true)
    assert.deepEqual(late.snapshot.details, batch())
  }
  assert.deepEqual(fs.readdirSync(dir), [path.basename(file)])
  assert.deepEqual(fs.readFileSync(file), before)
})
