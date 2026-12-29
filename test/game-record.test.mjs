import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { srProfile, srHero, srDetail, starRailData, zzzProfile, zzzHero, zzzListData, zzzDetailData } from './fixtures/game-record.mjs'
import { parseDisplayedStat, readGameRecord, recordFailureCode, validateRecord } from '../lib/game-record.js'
import { normalizeLegacyRolls, parseStarRail, readStarRail } from '../lib/starrail-record.js'
import { parseZzzDetail, parseZzzList, readZzzDetail, readZzzList } from '../lib/zzz-record.js'
import { defaultConfig } from '../lib/config.js'
import * as records from '../lib/game-record.js'

const context = { config: defaultConfig(), auth: { cookies: { ltuid_v2: '111111', ltoken_v2: 'test-login',
  cookie_token_v2: 'secret', stoken: 'private', login_ticket: 'private', tracker: 'private' } } }
const recordURL = 'https://api-takumi-record.mihoyo.com/game_record/app/hkrpg/api/avatar/info'
const zzzURL = 'https://api-takumi-record.mihoyo.com/event/game_record_zzz/api/zzz/avatar/'
const zzzEndpoints = [zzzURL + 'basic', zzzURL + 'info']
function intercept(t, reply, allowed = [recordURL]) {
  const calls = []
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    const target = new URL(url)
    calls.push({ target, init })
    if (!allowed.includes(target.origin + target.pathname) || init.method !== 'GET') throw new Error('Unexpected request')
    return reply(target)
  })
  return calls
}

test('starrail: one bound-profile GET, no extra credentials or upstream fields', async t => {
  const calls = intercept(t, () => Response.json({ retcode: 0, data: starRailData(), message: 'test-login' }))
  const parsed = await readStarRail(context, 'local-device', srProfile)
  assert.equal(calls.length, 1)
  const [{ target, init }] = calls
  assert.deepEqual([...target.searchParams].sort(), [['need_wiki', 'true'], ['role_id', '123456789'], ['server', 'prod_qd_cn']])
  assert.equal(init.redirect, 'manual')
  assert.equal(init.body, undefined)
  const headers = new Headers(init.headers)
  assert.equal(headers.get('Cookie'), 'ltuid_v2=111111; ltoken_v2=test-login')
  assert.equal(headers.get('x-rpc-device_id'), 'local-device')
  assert.ok(headers.get('DS'))
  assert.equal(headers.has('x-rpc-challenge'), false)
  assert.equal(parsed.characters.length, 2)
  assert.equal(parsed.details[0].slots[5].main.value, 19.4)
  assert.doesNotMatch(JSON.stringify(parsed), /test-login|untrusted/)
  for (const bad of [{ uid: '123&foo' }, { region: 'os' }, { url: 'https://untrusted.example' }, { ids: [1] }]) {
    await assert.rejects(readStarRail(context, 'local-device', { ...srProfile, ...bad }), { issue: 'invalid' })
  }
  assert.equal(calls.length, 1)
})

test('game record: challenge takes precedence over account, privacy and rate failures, not-bound is binding-only', () => {
  for (const [status, retcode, required, issue] of [
    [429, -100, true, 'verification'], [200, 10102, true, 'verification'], [429, 10041, false, 'verification'],
    [429, -100, false, 'login'], [429, 10102, false, 'private'], [429, 0, false, 'rate-limit'],
    [200, -110, false, 'rate-limit'], [200, -1002, false, null], [200, 1016, false, null], [200, 0, false, null],
  ]) assert.equal(recordFailureCode(status, retcode, required), issue)
})

test('starrail: verification, privacy, malformed and transport failures stop once without exposing diagnostics', async t => {
  let response
  const calls = intercept(t, () => response())
  const envelope = (retcode, data = starRailData(), init) => () => Response.json({ retcode, message: 'test-login', data }, init)
  for (const [issue, reply] of [
    ['private', envelope(10102)], ['login', envelope(-100)], ['rate-limit', envelope(10101)],
    ['rate-limit', envelope(0, {}, { status: 429 })], ['verification', envelope(1034)],
    ['verification', envelope(0, starRailData(), { headers: { 'x-rpc-aigis': 'test-login' } })],
    ['verification', envelope(-100, { gt_result: { challenge: 'test-login' } }, { status: 429 })],
    ['verification', envelope(0, { ...starRailData(), verify_url: 'https://untrusted.example' })],
    ['verification', envelope(0, { ...starRailData(), gt_result: { challenge: 'test-login' } })],
    ['invalid', envelope('0')], ['invalid', envelope(0, null)], ['invalid', () => new Response('test-login')],
    ['request', envelope(-1002)], ['request', envelope(0, starRailData(), { status: 302 })],
    ['request', () => { throw new Error('test-login') }],
    ['request', () => Response.json({ retcode: 0, data: starRailData(), padding: 'x'.repeat(8 * 1024 * 1024) })],
  ]) {
    response = reply
    const before = calls.length
    await assert.rejects(readStarRail(context, 'local-device', srProfile), error => {
      assert.equal(error.issue, issue)
      assert.doesNotMatch(error.message + JSON.stringify(error), /test-login|untrusted|123456789|mihoyo/)
      return true
    })
    assert.equal(calls.length - before, 1)
  }
})

test('record verification: explicit false flags are harmless but a second risk signal still blocks', async t => {
  let flags = { risk_code: '0', is_risk: 'false', gt_result: { is_risk: '0', use_v4: '0' } }
  const calls = intercept(t, () => Response.json({ retcode: 0, data: { ...starRailData(), ...flags } }))
  assert.equal((await readStarRail(context, 'device', srProfile)).characters.length, 2)
  for (const signal of [{ risk_code: '1034' }, { is_risk: 'unknown' }, { gt_result: { risk_code: 2 } }, { challenge: 'next' }]) {
    flags = { risk_code: '0', is_risk: 'false', ...signal }
    await assert.rejects(readStarRail(context, 'device', srProfile), { issue: 'verification' })
  }
  assert.equal(calls.length, 5)
})

test('record verification: ordinary flags on a first 1034 can request the official widget; mixed challenges stop', async t => {
  let data
  const calls = intercept(t, () => Response.json({ retcode: 1034, data }))
  for (data of [{ is_risk: true }, { risk_code: 1034 }, { is_risk: 'true', risk_code: '1034' },
    { gt_result: { is_risk: 1, risk_code: '1034' } }, { gt: 'demo', challenge: 'untrusted' },
    { gt: 'demo', challenge: 'untrusted', use_v4: '0' }, { gt: 'demo', challenge: 'untrusted', use_v4: 'false' }]) {
    await assert.rejects(readStarRail(context, 'device', srProfile), { issue: 'verification', challengePath: recordURL })
    await assert.rejects(readStarRail({ ...context, recordTicket: 'once' }, 'device', srProfile), e => !e.challengePath && e.issue === 'verification')
  }
  for (const extra of [{ risk_code: 5003 }, { is_risk: 'maybe' }, { gt_result: { verify_url: 'secret' } },
    { challenge: 'other' }, { gt: 'demo', challenge: 'other', use_v4: true }, { captcha: {} }, { geetest: {} }, { verification: true }]) {
    data = { is_risk: true, ...extra }
    await assert.rejects(readStarRail(context, 'device', srProfile), e => !e.challengePath && e.issue === 'verification')
  }
  assert.equal(calls.length, 22)
})

test('record verification: a plain first 1034 identifies its fixed game endpoint for a manual check', async t => {
  let reply = () => Response.json({ retcode: 1034 })
  const calls = intercept(t, () => reply(), [recordURL, ...zzzEndpoints])
  for (const [path, read] of [[recordURL, () => readStarRail(context, 'device', srProfile)],
    [zzzEndpoints[0], () => readZzzList(context, 'device', zzzProfile)],
    [zzzEndpoints[1], () => readZzzDetail(context, 'device', zzzProfile, '1001')]]) {
    await assert.rejects(read(), { issue: 'verification', challengePath: path })
  }
  const terminal = error => error.issue === 'verification' && !error.challengePath
  await assert.rejects(readStarRail({ ...context, recordTicket: 'once' }, 'device', srProfile), terminal)
  assert.equal(calls.at(-1).init.headers['x-rpc-challenge'], 'once')
  for (const [retcode, data, options] of [[1034, {}, { status: 429 }], [1034, {}, { headers: { 'x-rpc-aigis': 'blocked' } }],
    [1034, { verify_url: 'blocked' }], [1034, { gt_result: { challenge: 'extra' } }], [-999, {}]]) {
    reply = () => Response.json({ retcode, data }, options)
    await assert.rejects(readStarRail(context, 'device', srProfile), terminal)
  }
  assert.equal(calls.length, 9)
})

test('record verification: 10035 and 5003 may prompt once, a 10041 access restriction must stop', async t => {
  let retcode = 10035, data = {}
  const calls = intercept(t, () => Response.json({ retcode, data }))
  for (const code of [10035, 5003]) {
    retcode = code
    for (data of [{}, { is_risk: true }, { risk_code: code }, { gt_result: { is_risk: 1, risk_code: code } }]) {
      await assert.rejects(readStarRail(context, 'device', srProfile), { issue: 'verification', challengePath: recordURL })
      await assert.rejects(readStarRail({ ...context, recordTicket: 'once' }, 'device', srProfile),
        e => !e.challengePath && e.issue === 'verification')
    }
  }
  for (const [code, conflicting] of [[10035, { verify_url: 'blocked' }], [5003, { risk_code: 1034 }], [10041, {}],
    [10041, { risk_code: 10041 }], [10035, { gt: 'legacy', challenge: 'other' }]]) {
    retcode = code
    data = conflicting
    await assert.rejects(readStarRail(context, 'device', srProfile), e => !e.challengePath && e.issue === 'verification')
  }
  assert.equal(calls.length, 21)
})

test('record verification: preserve compound GT4 risk types from the official configuration', async t => {
  // Synthetic segments match the length and separators, not a live widget value.
  let riskType = `demo|${'a'.repeat(48)}|${'b'.repeat(32)}|${'c'.repeat(31)}.1`
  assert.equal(riskType.length, 120)
  t.mock.method(globalThis, 'fetch', async () => Response.json({ retcode: 0, data: {
    gt: '', challenge: '', success: 0, new_captcha: 0, gt_version: 'v4', v4: { captcha_id: 'demo-site', risk_type: riskType },
  } }))
  const create = () => records.gameVerification(context, 'device', 'starrail', recordURL, undefined, { version: 'gt4' })
  assert.deepEqual(await create(), { captchaId: 'demo-site', riskType, language: 'zho' })
  for (riskType of ['a||b', '.bad', 'bad|', 'a b', 'a\nb', 'https://example.invalid', 'x'.repeat(257), ['a']]) {
    await assert.rejects(create(), { issue: 'verification', stage: 'create' })
  }
})

test('record verification: the official GT3 exchange is game-scoped and never trusts a failed ticket', async t => {
  const calls = [], proof = { geetest_challenge: 'answered', geetest_validate: 'validation', geetest_seccode: 'code' }
  const widget = { gt: 'site', challenge: 'initial', new_captcha: 1, success: 1 }
  let data
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    calls.push({ url, ...init })
    return Response.json({ retcode: 0, data })
  })
  for (const [game, path, id] of [['starrail', recordURL, '6'], ['zzz', zzzEndpoints[0], '8'], ['zzz', zzzEndpoints[1], '8']]) {
    data = { ...widget, private: 'secret' }
    assert.deepEqual(await records.gameVerification(context, 'device', game, path), {
      captchaId: 'site', challenge: 'initial', newCaptcha: true, offline: false, language: 'zho' })
    data = { challenge: 'server-only' }
    assert.equal(await records.gameVerification(context, 'device', game, path, proof), 'server-only')
    const [start, finish] = calls.slice(-2)
    assert.equal(start.url, 'https://api-takumi-record.mihoyo.com/game_record/app/card/wapi/createVerification?is_high=false')
    assert.equal(finish.url, 'https://api-takumi-record.mihoyo.com/game_record/app/card/wapi/verifyVerification')
    assert.deepEqual([start.method, finish.method], ['GET', 'POST'])
    assert.deepEqual(JSON.parse(finish.body), proof)
    for (const { headers } of [start, finish]) {
      assert.equal(headers['x-rpc-challenge_game'], id)
      assert.equal(headers['x-rpc-challenge_path'], new URL(path).pathname)
      assert.equal(headers.Cookie, 'ltuid_v2=111111; ltoken_v2=test-login')
      assert.equal(headers['x-rpc-challenge'], undefined)
    }
  }
  const check = result => records.gameVerification(context, 'device', 'starrail', recordURL, result)
  await assert.rejects(check({}), { issue: 'invalid-proof' })
  await assert.rejects(records.gameVerification(context, 'device', 'zzz', recordURL), { issue: 'invalid' })
  assert.equal(calls.length, 6)
  data = { ...widget, use_v4: '0', new_captcha: 'false' }
  assert.equal((await check()).newCaptcha, false)
  for (data of [{ ...widget, use_v4: true }, { ...widget, new_captcha: 'unknown' }, { ...widget, verify_url: 'extra' }, { ...widget, challenge: '' }]) {
    await assert.rejects(check(), { issue: 'verification' })
  }
  for (data of [{ challenge: 'ticket', success: false }, { challenge: 'ticket', gt: 'more' },
    { challenge: 'ticket', gt_result: { is_risk: 1 } }, { challenge: 'unsafe\n' }, {}]) {
    await assert.rejects(check(proof), { issue: 'verification' })
  }
  assert.equal(calls.length, 16)
})

test('starrail: combined, shuffled and simplified', () => {
  const data = starRailData()
  const { characters: heroes, details: [detail, simple] } = parseStarRail(data)
  assert.equal(new Set(heroes.map(h => h.id)).size, 2)
  assert.deepEqual(heroes[0], srHero)
  assert.equal(heroes[1].role, 'Preservation')
  assert.equal(simple.id, '8003')
  assert.deepEqual(detail.weapon, srDetail().weapon)
  assert.deepEqual(detail.skills.map(s => [s.name, s.level]), [['战技', 0], ['普攻', 5], ['天赋', 7], ['终结技', 8], ['忆灵技', 2]])
  assert.deepEqual(detail.slots.map(g => g.id), ['9871', '9872', '55006', '55005', '55665', '55666'])
  assert.equal(detail.slots[5].pos, 6)
  assert.equal(detail.slots[5].setId, null)
  assert.equal(detail.slots[0].level, 0)
  assert.equal(simple.weapon, null)
  assert.equal(simple.slots[0].main, null)
  assert.equal(simple.slots[0].subsComplete, false)
  assert.deepEqual(simple.slots.slice(1), Array(5).fill('unknown'))
  delete data.avatar_list[1].equip
  data.avatar_list[1].ornaments = [{ id: 555, pos: 2 }]
  const partial = parseStarRail(data).details[1]
  assert.ok(!Object.hasOwn(partial, 'weapon'))
  assert.deepEqual(partial.slots.slice(1), Array(5).fill('unknown'))

  for (const mutate of [
    rows => { rows[1].id = '8001' }, rows => { rows[0].id = true }, rows => { rows.length = 0 },
    rows => { rows[0].relics.push({ pos: 3, id: 555 }) }, rows => { rows[1].relics = {} },
    rows => { rows[0].ornaments[0].pos = 5 },
  ]) {
    const invalid = starRailData()
    mutate(invalid.avatar_list)
    assert.throws(() => parseStarRail(invalid), { issue: 'invalid' }, String(mutate))
  }
})

function parsePiece(id, pos, rarity) {
  const group = pos <= 4 ? 'relics' : 'ornaments'
  const data = { avatar_list: [{ id: 101, name: '样例', [group]: [{ id, pos, rarity }] }] }
  return parseStarRail(data).details[0].slots[pos - 1]
}

test('starrail: only pinned item, position and rarity triples identify sets', () => {
  for (const [id, pos, rarity, set] of [
    [31011, 1, 2, '101'], ['61344', 4, 5, '134'], [43015, 5, 3, '301'], [63306, 6, 5, '330'],
    [61354, 4, 5, null], [63316, 6, 5, null], [61015, 5, 5, null], [63011, 1, 5, null],
    [31011, 2, 2, null], [31011, 1, 3, null], [31011, 1, undefined, null], [71011, 1, 5, null], ['031011', 1, 2, null],
  ]) {
    const piece = parsePiece(id, pos, rarity)
    assert.equal(piece.setId, set, `${id}, slot ${pos}, rarity ${rarity}`)
    assert.equal(piece.setName, null)
  }
})

test('starrail: archived set IDs must agree with the item, slot and rarity, but may remain unknown', () => {
  const [detail] = parseStarRail(starRailData()).details
  for (const [id, rarity, setId] of [['61011', 5, '102'], ['61011', 4, '101'], ['61012', 5, '101'],
    ['61351', 5, '135'], ['55001', 4, '101'], ['9871', 5, '101']]) {
    Object.assign(detail.slots[0], { id, rarity, setId })
    assert.throws(() => validateRecord('starrail', 'detail', detail), { issue: 'invalid' }, id)
  }
  Object.assign(detail.slots[0], { id: '61011', rarity: 5, setId: null })
  assert.equal(validateRecord('starrail', 'detail', detail), detail)
})

test('starrail: all 784 ordinary assignments reproduce the independently verified intersection', () => {
  const lines = []
  for (const rarity of [2, 3, 4, 5]) {
    for (const [first, last, positions] of [[101, 134, [1, 2, 3, 4]], [301, 330, [5, 6]]]) {
      for (let set = first; set <= last; set++) for (const pos of positions) {
        const piece = parsePiece((rarity + 1) * 10000 + set * 10 + pos, pos, rarity)
        lines.push(`${piece.id}:${piece.pos}:${piece.setId}`)
      }
    }
  }
  const text = lines.join('\n')
  assert.equal(lines.length, 784)
  assert.equal(Buffer.byteLength(text), 9407)
  assert.equal(createHash('sha256').update(text).digest('hex'), '1c52e9eab1d73b688c9c1a56bf473a9ecdef808a7470fd9249a24fc895cd7407')
})

test('starrail: six exceptional four-star IDs match their exact set and slot only', () => {
  for (const [id, pos, set] of [
    [55001, 3, '101'], [55002, 4, '101'], [55003, 3, '102'],
    [55004, 3, '103'], [55005, 4, '103'], [55006, 3, '105'],
  ]) {
    assert.equal(parsePiece(id, pos, 4).setId, set)
    assert.equal(parsePiece(id, pos, 5).setId, null)
    assert.equal(parsePiece(id, 1, 4).setId, null)
  }
  assert.equal(parsePiece(55007, 3, 4).setId, null)
})

test('starrail: panel base/final and actual rolls retain zero and display percentages', () => {
  const data = starRailData()
  const [detail] = parseStarRail(data).details
  assert.deepEqual(detail.panel, [srDetail().panel[0], { key: 'cr', name: '暴击率', unit: 'percent', base: 0, final: 32.4 },
    { key: 'spd', name: '速度', unit: 'flat', base: 93, final: 100 }])
  const rope = detail.slots[5]
  assert.deepEqual(rope.main, { key: 'er', name: '能量恢复效率', unit: 'percent', raw: '19.4%', value: 19.4 })
  assert.deepEqual(rope.subs.map(s => [s.key, s.unit, s.value]), [['spd', 'flat', 4], ['atk', 'flat', 0], ['atk', 'percent', 4.2]])
  assert.equal(rope.subsComplete, true)

  const piece = data.avatar_list[0].ornaments[0]
  for (const [type, raw] of [[99, '15%'], [52, '0.24'], [51, '99%'], [52, '未解锁'], [51, '1e8']]) {
    piece.properties = [{ property_type: type, value: raw }]
    const slot = parseStarRail(data).details[0].slots[5]
    assert.equal(slot.subs[0].raw, raw)
    assert.equal(slot.subs[0].value, null)
    assert.equal(slot.subs[0].unit, null)
    assert.equal(slot.subsComplete, false)
  }
  piece.properties = [{ property_type: 51, value: '4' }, { property_type: 51, value: '3' }]
  data.property_info[54].name = '防御力'
  const conflict = parseStarRail(data).details[0].slots[5]
  assert.equal(conflict.main.value, null)
  assert.equal(conflict.main.raw, '19.4%')
  assert.equal(conflict.subsComplete, false)
  assert.deepEqual(conflict.subs.map(s => [s.value, s.raw]), [[null, '4'], [null, '3']])
})

test('starrail: empty, preview-only or short substat lists cannot establish missing rolls as zero', () => {
  const data = starRailData()
  const piece = data.avatar_list[0].ornaments[0]
  const [speed, flat, percent, preview] = piece.properties
  const active = [speed, flat, percent]
  const full = [...active, { ...preview, is_preview: false }]
  for (const [level, properties, complete] of [
    [15, [], false], [15, [preview], false], [15, active, false], [15, [...active, preview], false],
    [0, [speed, flat], false], [0, [...active, preview], true], [3, active, false], [15, full, true],
  ]) {
    Object.assign(piece, { level, properties })
    const gear = parseStarRail(data).details[0].slots[5]
    assert.equal(gear.subsComplete, complete, `+${level}: ${JSON.stringify(properties)}`)
  }
})

for (const [conflict, duplicate] of [
  ['unit', { property_type: '51', value: '3%' }],
  ['label', { property_type: 51, value: '3', property_name: '攻击力' }],
]) test(`starrail: a conflicting ${conflict} invalidates every roll with that property type`, () => {
  const data = starRailData()
  const piece = data.avatar_list[0].ornaments[0]
  const [speed, flat, percent] = piece.properties
  piece.properties = [speed, flat, duplicate, percent]
  const gear = parseStarRail(data).details[0].slots[5]
  assert.equal(gear.subsComplete, false)
  assert.deepEqual(gear.subs.map(s => [s.raw, s.unit, s.value]), [
    ['4', null, null], ['0', 'flat', 0], [duplicate.value, null, null], ['4.2％', 'percent', 4.2],
  ])
})

test('starrail: an active substat sharing the main ID invalidates both raw displays for comparison, not previews', () => {
  const data = starRailData(), piece = data.avatar_list[0].ornaments[0]
  const read = () => parseStarRail(data).details[0].slots[5]
  const fourth = piece.properties[3]
  Object.assign(fourth, { property_type: '54', value: '3.2%' })
  const pending = read()
  assert.equal(pending.main.value, 19.4)
  assert.equal(pending.subsComplete, true)
  assert.equal(pending.subs.length, 3)
  for (const property_name of ['能量恢复效率', '攻击力']) {
    Object.assign(fourth, { is_preview: false, property_name })
    const gear = read()
    assert.deepEqual([gear.main, gear.subs[3]].map(s => [s.raw, s.unit, s.value]), [
      ['19.4%', null, null], ['3.2%', null, null],
    ])
    assert.deepEqual(gear.subs.slice(0, 3).map(s => s.value), [4, 0, 4.2])
    assert.equal(gear.subsComplete, false)
  }
})

test('starrail: an unreadable main cannot authorize zero filling even with four readable substats', () => {
  const data = starRailData(), piece = data.avatar_list[0].ornaments[0]
  piece.properties[3].is_preview = false
  piece.main_property.value = '未解锁'
  const gear = parseStarRail(data).details[0].slots[5]
  assert.equal(gear.main.value, null)
  assert.equal(gear.subsComplete, false)
})

test('starrail: panel IDs are not equipment rolls, and malformed values stay bounded', () => {
  const data = starRailData()
  const avatar = data.avatar_list[0]
  avatar.properties.push({ property_type: 51, base: '100', final: '101' })
  avatar.ornaments[0].properties = [{ property_type: 4, value: '4' }, { property_type: 52, value: 'x'.repeat(101) }]
  const [detail] = parseStarRail(data).details
  assert.equal(detail.panel.find(r => r.key === 'spd')?.final, 100)
  assert.equal(detail.slots[5].subs[0].value, null)
  const unknown = detail.slots[5].subs[1]
  assert.equal(unknown.value, null)
  assert.ok(unknown.raw.length <= 100 && unknown.raw.startsWith('x'))
})

test('zzz: roster keeps same-name agents distinct and refuses unconfirmed empty or duplicate results', () => {
  const [hero, other] = parseZzzList(zzzListData())
  assert.deepEqual(hero, zzzHero)
  assert.equal(hero.rank, 0)
  assert.deepEqual(other, { id: '1002', name: '示例', level: 20, rank: 2, rarity: 'A', role: 'Anomaly', element: 'Electric', icon: null })
  const [row] = zzzListData().avatar_list
  const [future] = parseZzzList({ avatar_list: [{ ...row, avatar_profession: 999, element_type: 999 }] })
  assert.equal(future.role, null)
  assert.equal(future.element, null)
  for (const avatar_list of [[], null, {}, [row, { ...row, id: '1001' }], [{ ...row, id: true }], [{ ...row, name_mi18n: '' }]]) {
    assert.throws(() => parseZzzList({ avatar_list }), { issue: 'invalid' })
  }
})

test('ZZZ diagnostic: distinguish invalid single-agent results without exposing source fields', () => {
  const sample = zzzDetailData().avatar_list[0]
  for (const [reason, avatar_list] of [
    ['LIST-MISSING', undefined], ['LIST-FORMAT', {}], ['LIST-EMPTY', []], ['LIST-MULTIPLE', [sample, sample]],
    ['AGENT-ID', [{ id: 'secret' }]], ['AGENT-MISMATCH', [{ id: 987654321 }]], ['EMPTY', [{ id: 1001 }]],
    ['DISC-SLOT', [{ ...sample, equip: [sample.equip[0], sample.equip[0]] }]],
    ['DISC-ID', [{ ...sample, equip: [{ equipment_type: 3, id: 'secret' }] }]],
    ['DISC-MAIN', [{ ...sample, equip: [{ equipment_type: 2, id: 123, main_properties: [{}, {}] }] }]],
    ['DISC-SUB', [{ ...sample, equip: [{ equipment_type: 2, id: 123, properties: [{}, {}, {}, {}, {}] }] }]],
    ['SKILL-DUP', [{ ...sample, skills: [{ skill_type: 0 }, { skill_type: '0' }] }]],
    ['WEAPON-ID', [{ ...sample, weapon: { id: 0, name: 'secret' } }]],
    ['WEAPON-STAR', [{ ...sample, weapon: { id: 123, star: 0 } }]],
    ['DISC-RARITY', [{ ...sample, equip: [{ equipment_type: 2, id: 123, rarity: 'secret' }] }]],
  ]) {
    assert.throws(() => parseZzzDetail({ avatar_list }, 1001), e => {
      assert.equal(e.issue, 'invalid')
      assert.equal(e.detailReason, reason)
      assert.doesNotMatch(e.message + JSON.stringify(e), /secret|987654321|test-login/)
      return true
    })
  }
})

test('zzz: an out-of-range W-Engine level becomes unknown without losing the equipped item', () => {
  const data = zzzDetailData(1002)
  const { weapon } = data.avatar_list[0]
  for (const [input, level] of [[1, 1], ['60', 60], [0, null], ['0', null], [61, null], ['999', null],
    [Number.MAX_SAFE_INTEGER, null], [-1, null], [null, null], [undefined, null]]) {
    weapon.level = input
    const detail = parseZzzDetail(data, 1002)
    assert.deepEqual(detail.weapon, { id: '1234', level, name: '飞轮', rarity: 'B', refinement: 3, icon: null })
    assert.equal(detail.slots[4].level, 0)
  }
  weapon.level = 0
  weapon.rarity = 'invalid'
  assert.throws(() => parseZzzDetail(data, 1002), { detailReason: 'WEAPON-RARITY' })
})

test('zzz: by id, not index', () => {
  const [hero] = parseZzzList(zzzListData())
  const data = zzzDetailData(), other = zzzDetailData(1002)
  const detail = parseZzzDetail(data, hero.id)
  assert.equal(hero.rank, 0)
  assert.equal(detail.id, '1001')
  assert.equal(detail.weapon, null)
  assert.deepEqual(detail.slots.slice(0, 4), Array(4).fill('unknown'))
  assert.equal(detail.slots[5].setId, '101')
  assert.equal(detail.slots[5].pos, 6)
  assert.equal(detail.slots[4].setId, '101')
  assert.equal(detail.slots[4].level, 0)
  assert.equal(detail.slots[4].setName, '回声')
  assert.equal(detail.slots[5].main.value, 60)
  const flat = detail.slots[5].subs[0], ratio = detail.slots[4].main
  assert.notEqual(flat.key, ratio.key)
  assert.deepEqual([flat.value, flat.unit, ratio.value, ratio.unit], [18, 'flat', 4.8, 'percent'])
  assert.deepEqual(detail.slots[5].subs.slice(1).map(s => [s.key, s.unit, s.value]),
    [['atk', 'flat', 19], ['atk', 'percent', 3], ['cr', 'percent', 2.4]])
  assert.equal(detail.slots[5].subsComplete, true)
  assert.equal(detail.slots[4].subsComplete, false)
  assert.doesNotMatch(JSON.stringify(detail), /test-login|untrusted|"own":/)
  assert.throws(() => parseZzzDetail(other, hero.id), { issue: 'invalid' })
  for (const avatar_list of [null, [], [{}], [{ id: 1001 }], [...data.avatar_list, ...other.avatar_list]]) {
    assert.throws(() => parseZzzDetail({ avatar_list }, hero.id), { issue: 'invalid' })
  }
  const [row] = data.avatar_list
  delete row.weapon
  row.equip.push({ equipment_type: 0, id: 222 }, { equipment_type: 7, id: 333 })
  delete row.equip[0].equip_suit
  const partial = parseZzzDetail(data, hero.id)
  assert.ok(!Object.hasOwn(partial, 'weapon'))
  assert.equal(partial.slots[5].setId, null)
  assert.deepEqual(partial.slots.slice(0, 4), Array(4).fill('unknown'))
  row.equip.push({ equipment_type: 6, id: 444 })
  assert.throws(() => parseZzzDetail(data, hero.id), { issue: 'invalid' })
})

test('zzz: ambiguous IDs invalidate all matching rolls without suppressing different units from different IDs', () => {
  const data = zzzDetailData()
  const piece = data.avatar_list[0].equip[0]
  const [pen, atk, percent, crit] = piece.properties
  for (const duplicate of [
    { property_id: '23203', property_name: '穿透值', base: '3%' },
    { property_id: 23203, property_name: '攻击力', base: '4' },
    { ...pen, base: '0' },
  ]) {
    piece.properties = [pen, atk, duplicate, percent]
    const gear = parseZzzDetail(data, 1001).slots[5]
    assert.equal(gear.subsComplete, false)
    assert.deepEqual(gear.subs.map(s => [s.raw, s.unit, s.value]), [
      ['18', null, null], ['19', 'flat', 19], [duplicate.base, null, null], ['3%', 'percent', 3],
    ])
  }
  for (const row of [{ ...crit, property_name: '暴击伤害' }, { ...crit, base: '0.5' }, { ...crit, property_id: 5 },
    { ...crit, base: '未解锁' }, { ...crit, base: '1e6%' }, { ...crit, property_id: 99999 }]) {
    piece.properties = [pen, atk, percent, row]
    const gear = parseZzzDetail(data, 1001).slots[5]
    assert.equal(gear.subsComplete, false)
    assert.deepEqual([gear.subs[3].value, gear.subs[3].unit, gear.subs[3].raw], [null, null, row.base])
  }
  piece.properties = [pen, atk, percent]
  assert.equal(parseZzzDetail(data, 1001).slots[5].subsComplete, false)
  piece.properties = [pen, atk, percent, crit]
  piece.main_properties = [crit]
  const ambiguous = parseZzzDetail(data, 1001).slots[5]
  assert.equal(ambiguous.main.value, null)
  assert.equal(ambiguous.subs[3].value, null)
  assert.equal(ambiguous.subsComplete, false)
  for (const main of [[], [null], [{ property_id: 30502 }]]) {
    piece.main_properties = main
    assert.equal(parseZzzDetail(data, 1001).slots[5].subsComplete, false)
  }
})

test('zzz: panel units are independent from discs and final never falls back to base or add', () => {
  const data = zzzDetailData()
  const [row] = data.avatar_list
  row.properties = [
    { property_id: 1, base: '4,005', add: '50', final: '5,300' }, { property_id: 2, base: '500' },
    { property_id: 3, final: '600' }, { property_id: 4, property_name: '冲击力', base: '93', final: '124' },
    { property_id: 5, base: '0%', final: '52.4%' }, { property_id: 6, base: '50%', final: '80.0%' },
    { property_id: 7, property_name: '异常掌控', base: '80', final: '95' },
    { property_id: 8, property_name: '异常精通', base: '100', final: '160' },
    { property_id: 9, property_name: '穿透率', base: '0%', final: '24%' },
    { property_id: 232, property_name: '穿透值', base: 0, final: '36' },
    { property_id: 11, property_name: '能量自动回复', base: '1.2', final: '2.4' },
    { property_id: 20103, base: '3%', final: '4%' }, { property_id: 99999, final: '100' },
  ]
  assert.deepEqual(parseZzzDetail(data, 1001).panel.map(s => [s.key, s.unit, s.base, s.final]), [
    ['hp', 'flat', 4005, 5300], ['atk', 'flat', 500, null], ['def', 'flat', null, 600], ['impact', 'flat', 93, 124],
    ['cr', 'percent', 0, 52.4], ['cd', 'percent', 50, 80], ['mastery', 'flat', 80, 95], ['proficiency', 'flat', 100, 160],
    ['penRatio', 'percent', 0, 24], ['pen', 'flat', 0, 36], ['energy', 'flat', 1.2, 2.4],
  ])
  row.properties = [row.properties[0], { property_id: '1', property_name: '攻击力', final: '40' }]
  assert.deepEqual(parseZzzDetail(data, 1001).panel, [])
})

test('zzz: agent skill types retain zero, weapon stars are not rarity or mindscape', () => {
  const data = zzzDetailData('1002')
  const [row] = data.avatar_list
  row.equip = []
  row.skills.push({ skill_type: 99, level: 10 })
  const detail = parseZzzDetail(data, 1002)
  assert.deepEqual(detail.weapon, { id: '1234', level: 20, name: '飞轮', rarity: 'B', refinement: 3, icon: null })
  assert.deepEqual(detail.slots, Array(6).fill('unknown'))
  assert.deepEqual(detail.skills.map(s => [s.key, s.name, s.level]), [
    ['2', '闪避', 9], ['6', '支援技', 4], ['0', '普通攻击', 10], ['1', '特殊技', 7], ['3', '连携技', 2], ['5', '核心技', 0],
  ])
  assert.doesNotMatch(JSON.stringify(detail), /test-login/)
  delete row.weapon.star
  row.weapon.rank = 4
  assert.equal(parseZzzDetail(data, 1002).weapon.refinement, null)
  row.weapon = null
  assert.equal(parseZzzDetail(data, 1002).skills.length, 6)
  for (const skills of [[], [{ skill_type: 0 }], [{ skill_type: 5, level: 1 }, { skill_type: '5', level: 2 }]]) {
    row.skills = skills
    assert.throws(() => parseZzzDetail(data, 1002), { issue: 'invalid' })
  }
})

test('zzz: record transport restricts IDs to single-agent GET and rejects cross-game or arbitrary routes', async t => {
  const calls = intercept(t, () => Response.json({ retcode: 0, data: zzzDetailData() }), zzzEndpoints)
  const read = (game, path, agent) => readGameRecord(context, 'local-device', game, path, zzzProfile, agent)
  for (const agent of [undefined, null, true, '1&server=os', '1.1', '01', 0, -1, ['1001'], '9007199254740992']) {
    await assert.rejects(read('zzz', 'avatar/info', agent), { issue: 'invalid' })
  }
  for (const [game, path, agent] of [['starrail', 'avatar/info', '1001'], ['starrail', 'avatar/basic'],
    ['zzz', 'avatar/basic', '1001'], ['zzz', 'avatar/info?x=', '1001'], ['zzz', 'https://untrusted.example']]) {
    await assert.rejects(read(game, path, agent), { issue: 'invalid' })
  }
  assert.equal(calls.length, 0)
  await read('zzz', 'avatar/info', '1001')
  assert.equal(calls.length, 1)
  assert.deepEqual([...calls[0].target.searchParams].sort(), [['id_list[]', '1001'], ['role_id', '12345678'], ['server', 'prod_gf_cn']])
})

test('zzz: one list GET then one detail GET per agent, no extra parameters or private fields', async t => {
  const calls = intercept(t, target => {
    const agent = target.searchParams.get('id_list[]')
    const data = agent ? zzzDetailData(agent) : zzzListData()
    return Response.json({ retcode: 0, data, message: 'test-login' })
  }, zzzEndpoints)
  const heroes = await readZzzList(context, 'local-device', zzzProfile)
  assert.equal(calls.length, 1)
  const results = []
  for (const hero of heroes) results.push(await readZzzDetail(context, 'local-device', zzzProfile, hero.id))
  assert.deepEqual(results.map(row => [row.id, row.weapon?.refinement ?? null]), [['1001', null], ['1002', 3]])
  assert.doesNotMatch(JSON.stringify({ heroes, results }), /test-login|untrusted/)
  assert.equal(calls.length, 3)
  for (const [i, { target, init }] of calls.entries()) {
    assert.equal(target.origin + target.pathname, zzzURL + (i ? 'info' : 'basic'))
    const query = [['role_id', '12345678'], ['server', 'prod_gf_cn']]
    if (i) query.unshift(['id_list[]', i === 1 ? '1001' : '1002'])
    assert.deepEqual([...target.searchParams], query)
    assert.equal(init.redirect, 'manual')
    assert.equal(init.body, undefined)
    assert.equal(new Headers(init.headers).get('Cookie'), 'ltuid_v2=111111; ltoken_v2=test-login')
  }
  for (const region of ['prod_qd_cn', 'os', '', null]) {
    await assert.rejects(readZzzList(context, 'local-device', { ...zzzProfile, region }), { issue: 'invalid' })
  }
  assert.equal(calls.length, 3)
})

test('zzz: request failures and wrong or missing agent never yield a savable detail or retry', async t => {
  let response
  const calls = intercept(t, () => response(), zzzEndpoints)
  const envelope = (retcode, data = zzzDetailData(), init) => () => Response.json({ retcode, message: 'test-login', data }, init)
  for (const [issue, reply] of [
    ['invalid', envelope(0, zzzDetailData(1002))], ['invalid', envelope(0, { avatar_list: [] })],
    ['private', envelope(10102)], ['verification', envelope(1034)], ['rate-limit', envelope(10101)],
    ['request', envelope(0, zzzDetailData(), { status: 302 })], ['request', () => { throw new Error('test-login') }],
  ]) {
    response = reply
    const before = calls.length
    await assert.rejects(readZzzDetail(context, 'local-device', zzzProfile, '1001'), error => {
      assert.equal(error.issue, issue)
      assert.doesNotMatch(error.message + JSON.stringify(error), /test-login|12345678|mihoyo/)
      return true
    })
    assert.equal(calls.length - before, 1)
  }
})

test('game record: a numeric display without a unit cannot default to a flat roll', () => {
  assert.equal(parseDisplayedStat('18'), null)
  assert.equal(parseDisplayedStat(18, null), null)
  assert.equal(parseDisplayedStat('18', 'flat'), 18)
  assert.equal(parseDisplayedStat('18%', 'percent'), 18)
})

for (const game of ['starrail', 'zzz']) {
  test(`${game}: a complete archive claim requires readable, distinct main and active rolls`, () => {
    const data = starRailData()
    data.avatar_list[0].ornaments[0].properties[3].is_preview = false
    const detail = game === 'starrail' ? parseStarRail(data).details[0] : parseZzzDetail(zzzDetailData(), 1001)
    assert.equal(detail.slots[5].subsComplete, true)
    for (const mutate of [
      g => { g.main = null }, g => { g.main.value = null }, g => { g.subs = [] },
      g => { g.subs.length = 2 }, g => { g.subs.pop(); g.level = 3 },
      g => { g.subs[0] = { ...g.subs[1] } }, g => { g.subs[0] = { ...g.main } },
      g => { Object.assign(g.subs[0], { value: null, unit: null }) },
      g => { g.subs[0].raw = '未解锁' }, g => { g.main.raw = null },
    ]) {
      const record = structuredClone(detail)
      mutate(record.slots[5])
      assert.throws(() => validateRecord(game, 'detail', record), { issue: 'invalid' }, String(mutate))
    }
    const gear = detail.slots[5]
    Object.assign(gear.main, { value: null, unit: null, raw: '未解锁' })
    // Older Star Rail imports could flag readable subs as complete despite an unknown main.
    if (game === 'starrail') assert.equal(validateRecord(game, 'detail', detail), detail)
    else assert.throws(() => validateRecord(game, 'detail', detail), { issue: 'invalid' })
    gear.subsComplete = false
    assert.equal(validateRecord(game, 'detail', detail), detail)
  })
}

test('starrail: partial archives cannot supply comparable values for a main/sub conflict', () => {
  const detail = srDetail(), gear = detail.slots[0]
  assert.equal(gear.subsComplete, false)
  gear.subs[0] = { ...gear.main }
  assert.throws(() => validateRecord('starrail', 'detail', detail), { issue: 'invalid' })
  for (const roll of [gear.main, gear.subs[0]]) Object.assign(roll, { value: null, unit: null })
  assert.equal(validateRecord('starrail', 'detail', detail), detail)
})

test('starrail: a legacy unreadable speed roll disqualifies its readable main or sub counterpart', () => {
  for (const key of ['spd', 'sr:51']) for (const reverse of [false, true]) {
    const [detail] = parseStarRail(starRailData()).details
    const gear = detail.slots[5]
    const readable = { key: 'spd', name: '速度', unit: 'flat', value: 25, raw: '25' }
    const unreadable = { key, name: key === 'spd' ? '速度' : '攻击力', unit: null, value: null, raw: '2%' }
    gear.main = reverse ? unreadable : readable
    gear.subs[0] = reverse ? readable : unreadable
    gear.subsComplete = reverse // Older imports counted an unreadable main as present.
    assert.equal(normalizeLegacyRolls(detail), detail)
    assert.deepEqual([gear.main, ...gear.subs].map(s => [s.raw, s.unit, s.value]), [
      [reverse ? '2%' : '25', null, null], [reverse ? '25' : '2%', null, null],
      ['0', 'flat', 0], ['4.2％', 'percent', 4.2],
    ])
    assert.equal(gear.subsComplete, false)
  }
})

test('starrail: only archive reads can downgrade a proven duplicate of a readable main', () => {
  const [detail] = parseStarRail(starRailData()).details
  const gear = detail.slots[5]
  gear.main = { ...gear.subs[1], raw: '120', value: 120 }
  assert.throws(() => validateRecord('starrail', 'detail', detail), { issue: 'invalid' })
  normalizeLegacyRolls(detail)
  assert.deepEqual([gear.main, ...gear.subs].map(s => [s.raw, s.unit, s.value]), [
    ['120', null, null], ['4', 'flat', 4], ['0', null, null], ['4.2％', 'percent', 4.2],
  ])
  assert.equal(gear.subsComplete, false)
  assert.equal(validateRecord('starrail', 'detail', detail), detail)
  assert.deepEqual(normalizeLegacyRolls(structuredClone(detail)), detail)
})

test('starrail: legacy normalization never guesses between flat and percent when a unit is missing', () => {
  for (const key of ['atk', 'sr:33']) {
    const detail = srDetail(), gear = detail.slots[0]
    gear.main = { key: 'atk', name: '攻击力', unit: 'flat', value: 120, raw: '120' }
    gear.subs[0] = { key, name: '攻击力', unit: null, value: null, raw: '3' }
    assert.deepEqual(normalizeLegacyRolls(structuredClone(detail)), detail)
  }
})

test('starrail: legacy main conflicts cannot hide invalid fields, bad claims or duplicate readable subs', () => {
  for (const mutate of [
    g => { g.main.value = '4' }, g => { g.subs[0].unit = 'ms' }, g => { g.subs[0].extra = 1 },
    g => { g.subsComplete = 1 }, g => { g.main.raw = '5' }, g => { g.setId = '999' },
    g => { g.subs[1] = { ...g.main } }, g => { g.main.key = g.subs[0].key = 'unsupported' },
  ]) {
    const [detail] = parseStarRail(starRailData()).details
    const gear = detail.slots[5]
    gear.main = { ...gear.subs[0] }
    mutate(gear)
    const before = structuredClone(detail)
    assert.throws(() => normalizeLegacyRolls(detail), { issue: 'invalid' }, String(mutate))
    assert.deepEqual(detail, before)
  }
})

test('starrail: only a five-star piece before +3 can retain a complete three-roll archive claim', () => {
  const [detail] = parseStarRail(starRailData()).details
  const gear = detail.slots[5]
  assert.equal(gear.subsComplete, true)
  for (const level of [0, 1, 2]) {
    gear.level = level
    assert.equal(validateRecord('starrail', 'detail', detail), detail)
  }
  for (const [level, rarity] of [[null, 5], [3, 5], [0, 4], [0, null]]) {
    Object.assign(gear, { level, rarity })
    assert.throws(() => validateRecord('starrail', 'detail', detail), { issue: 'invalid' })
  }
})

test('game record: only normalized, bounded records survive the archive boundary', () => {
  const detail = srDetail()
  for (const [game, kind, value] of [
    ['starrail', 'profile', srProfile], ['starrail', 'hero', srHero], ['starrail', 'detail', detail],
    ['zzz', 'profile', { ...srProfile, region: 'prod_gf_cn', level: null }],
    ['zzz', 'hero', { ...srHero, role: 'Support', rarity: 'S', level: 60 }],
    ['zzz', 'detail', { id: '1111', panel: [], skills: [], slots: Array(6).fill(null) }],
  ]) assert.equal(validateRecord(game, kind, value), value)

  for (const args of [
    ['genshin', 'profile', srProfile], ['starrail', 'toString', srHero], ['zzz', 'profile', srProfile],
    ['starrail', 'profile', { ...srProfile, uid: '1&server=2' }], ['starrail', 'profile', { ...srProfile, token: 'bad' }],
    ['starrail', 'hero', { ...srHero, id: '1.0' }], ['starrail', 'hero', { ...srHero, name: 'X'.repeat(500) }],
    ['starrail', 'hero', { ...srHero, icon: 'https://untrusted.example/a.jpg' }],
    ['starrail', 'hero', { ...srHero, icon: srHero.icon + '?secret=1' }], ['starrail', 'hero', { ...srHero, rank: -1 }],
  ]) assert.throws(() => validateRecord(...args), { issue: 'invalid' })

  for (const mutate of [
    d => { d.weapon.token = 'bad' }, d => { d.weapon = undefined }, d => { d.slots.pop() }, d => { delete d.slots[4] },
    d => { d.skills[0].level = 1.1 }, d => { d.panel[0].final = Infinity }, d => { d.slots[0].pos = 3 },
    d => { d.slots[0].icon = 'http://act-upload.mihoyo.com/a.png' }, d => { d.slots[0].main.unit = 'ms' },
    d => { d.slots[0].subs[0].value = NaN }, d => { d.slots[0].subs[0].challenge = 'bad' },
    d => { d.slots[0].subs[0].unit = null }, d => { d.slots[0].subs[0].raw = 'x'.repeat(512) },
  ]) {
    const record = srDetail()
    mutate(record)
    assert.throws(() => validateRecord('starrail', 'detail', record), { issue: 'invalid' }, String(mutate))
  }
})
