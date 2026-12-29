import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { withRequestGuard } from '../lib/http.js'
import { MysService } from '../lib/service.js'
import { starRailData, zzzDetailData, zzzListData } from './fixtures/game-record.mjs'

const ROOT = fs.mkdtempSync(path.join(os.tmpdir(), 'dsh-mys-test-'))
const signOut = (service, accountRevision = service.accountRevision) => service.routeLogout(new Request('http://x/api/mys/logout', {
  method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ accountRevision }),
}))

/** Each test gets its own DSH_HOME so no state leaks between them. */
function freshHome() {
  const directory = fs.mkdtempSync(path.join(ROOT, 'home-'))
  process.env.DSH_HOME = directory
  return directory
}

/** Minimal cordis host context: route capture, a logger, and unref'd timers. */
function createCtx() {
  const routes = new Map()
  return {
    routes,
    logger: Object.assign(() => ({ info() {}, warn() {}, error() {}, debug() {} }), {
      info() {},
      warn() {},
      error() {},
      debug() {},
    }),
    timeout: (fn, ms) => {
      const timer = setTimeout(fn, ms)
      if (typeof timer.unref === 'function') timer.unref()
      return () => clearTimeout(timer)
    },
    effect: (fn) => fn(),
    connection: {
      fetch: {
        register(route) {
          assert.equal(routes.has(route.path), false, `duplicate route ${route.path}`)
          routes.set(route.path, route)
          return () => routes.delete(route.path)
        },
      },
    },
  }
}

function jsonResponse(body, extraHeaders = []) {
  const headers = new Headers([['content-type', 'application/json']])
  for (const [name, value] of extraHeaders) headers.append(name, value)
  return new Response(JSON.stringify(body), { status: 200, headers })
}

/** Offline official SMS/token/game fixtures; never contacts the network. */
function installFakeNetwork(options = {}) {
  const calls = []
  const original = globalThis.fetch
  globalThis.fetch = async (input, init = {}) => {
    const url = String(input)
    calls.push({ url, method: init.method ?? 'GET', headers: init.headers ?? {}, body: init.body })
    if (url.includes('/createLoginCaptcha')) return jsonResponse({ retcode: options.sendFails ? -1 : 0, data: { action_type: 'login', countdown: 60 } })
    if (url.includes('/loginByMobileCaptcha')) return jsonResponse({ retcode: 0, data: { user_info: { aid: '100200300', mid: 'mid_9000' }, token: { token_type: 1, token: 'v2_stoken' } } })
    if (url.includes('/getUserMissionsState')) return jsonResponse({ retcode: 0, data: { states: [], total_points: 0, already_received_points: 0, can_get_points: 0 } })
    if (url.endsWith('/app/exchange')) {
      const type = JSON.parse(init.body).dst_token_type
      const token = type === 2 ? 'ltoken' : 'cookie'
      return jsonResponse({ retcode: 0, data: { user_info: { aid: '100200300', mid: 'mid_9000' }, token: { token_type: type, token: (options.opaqueTokens ? 'opaque_' : 'v2_') + token } } })
    }
    if (url.includes('/binding/api/getUserGameRolesByCookie')) {
      const biz = new URL(url).searchParams.get('game_biz')
      if (biz === 'hk4e_cn') {
        return jsonResponse({
          retcode: 0,
          message: 'ok',
          data: {
            list: [
              { game_uid: '100000001', region: 'cn_gf01', region_name: '天空岛', nickname: '旅行者', level: 60, game_biz: 'hk4e_cn' },
            ],
          },
        })
      }
      return jsonResponse({ retcode: 0, message: 'ok', data: { list: [] } })
    }
    if (url.includes('/user/api/getUserFullInfo')) {
      return jsonResponse({ retcode: 0, message: 'ok', data: { user: { user_info: { nickname: '米游社昵称', avatar_url: 'https://example.com/a.png' } } } })
    }
    if (url.includes('/event/luna/') && url.includes('/info?')) {
      return jsonResponse({ retcode: 0, message: 'ok', data: { is_sign: false, first_bind: false, total_sign_day: 1 } })
    }
    if (url.includes('/event/luna/') && url.endsWith('/sign')) {
      return jsonResponse({ retcode: 0, message: 'ok', data: { success: 0, awards: [{ name: '原石', cnt: 20 }] } })
    }
    return jsonResponse({ retcode: -1, message: `unexpected ${url}` })
  }
  return {
    calls,
    restore() {
      globalThis.fetch = original
    },
  }
}

const checkinRequest = (service, gameIds = ['genshin']) => new Request('http://x/api/mys/run/checkin', { method: 'POST', body: JSON.stringify({ gameIds, dabieye: false, accountRevision: service.statusPayload().accountRevision }) })
const loginRequest = (action, body) => new Request('http://x/api/mys/login/' + action, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
async function completeLogin(service) {
  const started = await service.routeLoginStart(loginRequest('start', { phone: '13800138000' }))
  assert.equal(started.ok, true)
  const flowId = started.flow.flowId
  assert.equal((await service.routeLoginSend(loginRequest('send', { flowId }))).ok, true)
  return { started, confirmed: await service.routeLoginSubmit(loginRequest('submit', { flowId, code: '123456' })) }
}

const rosterUrl = '/api/mys/genshin/characters'
const cardApi = 'https://api-takumi-record.mihoyo.com/game_record/app/card/wapi/'
const widgetResult = { geetest_challenge: 'widget-id', geetest_validate: 'user-validation', geetest_seccode: 'user-code' }
const sky = { game_uid: '100000001', region: 'cn_gf01', nickname: '旅行者', region_name: '天空岛' }
const tree = { game_uid: '500000002', region: 'cn_qd01', nickname: '旅人', region_name: '世界树' }
const icon = 'https://act-upload.mihoyo.com/ys/character_icon/UI_AvatarIcon_Ayaka.png'
const avatar = { id: 10000002, name: '神里绫华', icon, rarity: 5, level: 90, element: 'Cryo', actived_constellation_num: 0, fetter: 10, ignored: 'private' }

function genshinPost(ctx, service) {
  return async (action, data) => {
    const url = '/api/mys/genshin/' + action
    const route = ctx.routes.get(url)
    assert.equal(route?.requestBody, 'streaming', url)
    return (await route.fetch(new Request('http://x' + url, { method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ accountRevision: service.accountRevision, ...data }) }))).json()
  }
}

const dualRole = { game_uid: sky.game_uid, region: 'prod_gf_cn', region_name: '样例服', nickname: '访客', level: 55 }
const dualTarget = { uid: dualRole.game_uid, region: dualRole.region }
const ticket = ({ rosterId, cursor }) => ({ rosterId, cursor })
const recordReply = data => jsonResponse({ retcode: 0, data })
const riskApi = 'https://api-takumi.mihoyo.com/event/toolcomsrv/risk/'
const v4Fields = { lot_number: 'lot', captcha_output: 'output', pass_token: 'pass', gen_time: '1234567890' }
const v4Proof = { captcha_id: 'site-v4', ...v4Fields }

function dualSetup(t) {
  freshHome()
  const ctx = createCtx(), service = new MysService(ctx, { enabled: false, games: { starrail: false, zzz: false } })
  t.after(() => service.dispose())
  const calls = [], recordCalls = []
  const mock = {
    binding: biz => recordReply({ list: [{ ...dualRole, game_biz: biz }] }),
    starrail: () => recordReply(starRailData()),
    zzz: () => recordReply(zzzListData()),
    agent: id => recordReply(zzzDetailData(id)),
    widget: () => recordReply({ gt: 'test-site', challenge: 'widget-id', success: 1 }),
    widget4: () => recordReply({ v4: { captcha_id: 'site-v4', risk_type: 'slide', extra: 'secret' } }),
    verify: () => recordReply({ challenge: 'server-only' }),
  }
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    calls.push({ url, ...options })
    const { origin, pathname, searchParams } = new URL(url)
    const biz = searchParams.get('game_biz')
    if (url === cardApi + 'createVerification?is_high=false') return mock.widget()
    if (url === cardApi + 'verifyVerification') return mock.verify()
    if (url.startsWith(riskApi + 'createGeetest?')) return mock.widget4()
    if (url === riskApi + 'verifyGeetest') return mock.verify()
    if (origin === 'https://api-takumi.mihoyo.com' && pathname === '/binding/api/getUserGameRolesByCookie'
      && ['nap_cn', 'hkrpg_cn'].includes(biz)) return mock.binding(biz)
    if (origin === 'https://api-takumi-record.mihoyo.com') {
      recordCalls.push(searchParams)
      if (pathname === '/game_record/app/hkrpg/api/avatar/info') return mock.starrail()
      if (pathname === '/event/game_record_zzz/api/zzz/avatar/basic') return mock.zzz()
      if (pathname === '/event/game_record_zzz/api/zzz/avatar/info') return mock.agent(searchParams.get('id_list[]'))
    }
    throw new Error('unexpected game request')
  })
  service.store.setAuth({ aid: '900000', cookies: { ltuid_v2: '900000', ltoken_v2: 'test-login', stoken_v2: 'must-not-send' } })
  const post = dualPost(ctx, service)
  return { service, mock, calls, recordCalls, post, genshin: genshinPost(ctx, service),
    answer: (game, { challengeId }, params = { action: 'solve', result: widgetResult }) => post(game, 'captcha', { challengeId, ...params }),
    sync: (game, params) => post(game, 'characters', { mode: 'details', ...params }),
    read: game => post(game, 'snapshots', { action: 'read' }),
    details: grant => post('zzz', 'details', ticket(grant)),
    finish: (game, grant) => post(game, 'snapshots', { action: 'finish', ...ticket(grant) }) }
}

function dualPost(ctx, service) {
  return async (game, action, body, options = {}) => {
    const path = `/api/mys/${game}/${action}`, route = ctx.routes.get(path)
    assert.ok(route, path)
    assert.deepEqual(route.methods, ['POST'])
    assert.equal(route.requestBody, 'streaming')
    const response = await route.fetch(new Request('http://x' + path, { method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ accountRevision: service.accountRevision, ...body }), ...options }))
    assert.equal(response.headers.get('cache-control'), 'no-store')
    const result = await response.json()
    if (result.ok) {
      assert.equal(result.game, game)
      assert.equal(result.accountRevision, service.accountRevision)
    }
    assert.doesNotMatch(JSON.stringify(result), /must-not-send|test-login|secret|untrusted|cookies|deviceId|signature|game_biz|avatar_list/)
    return result
  }
}

for (const game of ['starrail', 'zzz']) {
  test(`dual verification: ${game} 10035 binds GT4 to the original game, trace and request`, async t => {
    const { sync, mock, calls, answer } = dualSetup(t)
    const success = mock[game], sr = game === 'starrail'
    const appKey = sr ? 'hkrpg_game_record' : 'game_record_zzz'
    mock[game] = () => jsonResponse({ retcode: 10035, data: { is_risk: true, use_v4: 1 } }, [['x-trace-id', 'secret-trace-123']])
    const { challenge } = await sync(game)
    assert.equal(challenge?.version, 'gt4')
    assert.deepEqual(challenge.config, { captchaId: 'site-v4', riskType: 'slide', language: 'zho' })
    mock[game] = success
    const result = await answer(game, challenge, { action: 'solve', result: { ...v4Proof, extra: 'ignored' } })
    assert.equal(result.ok, true)
    assert.equal(calls.length, 5)
    const [, original, create, verify, resumed] = calls
    assert.equal(create.url, `${riskApi}createGeetest?app_key=${appKey}&is_high=true`)
    assert.equal(verify.url, riskApi + 'verifyGeetest')
    assert.deepEqual([create.method, verify.method], ['GET', 'POST'])
    assert.deepEqual(JSON.parse(verify.body), { gt_version: 'v4', app_key: appKey, v4: v4Fields })
    for (const { headers } of [create, verify]) {
      assert.equal(headers['x-rpc-gt_version'], 'v4')
      assert.equal(headers['x-rpc-challenge_game'], sr ? '6' : '8')
      assert.equal(headers['x-rpc-challenge_path'], original.url.split('?')[0])
      assert.equal(headers['x-rpc-challenge_trace'], 'secret-trace-123')
      assert.doesNotMatch(headers.Cookie, /must-not-send/)
    }
    assert.equal(resumed.url, original.url)
    assert.equal(resumed.headers['x-rpc-challenge'], 'server-only')
    assert.equal(resumed.headers['x-rpc-challenge_trace'], undefined)
    assert.equal((await answer(game, challenge)).error.code, 'challenge-used')
    assert.equal(calls.length, 5)
  })

  test(`dual verification: ${game} marked 1034 requires fresh official configuration and a human`, async t => {
    const { sync, mock, calls, answer } = dualSetup(t)
    mock[game] = () => jsonResponse({ retcode: 1034, data: { is_risk: true, risk_code: '1034', gt: 'untrusted', challenge: 'secret' } })
    const { challenge } = await sync(game)
    assert.equal(challenge?.config.captchaId, 'test-site')
    assert.equal(calls.length, 3)
    assert.equal(calls[2].url, cardApi + 'createVerification?is_high=false')
    const { error } = await answer(game, challenge)
    assert.deepEqual([error.code, error.stage, error.retcode], ['verification', 'resume', 1034])
    assert.equal(calls.length, 5)
  })

  test(`dual verification: ${game} manual list resumes only the selected request, never crosses games`, async t => {
    const { sync, service, answer, mock, calls, genshin, read } = dualSetup(t)
    const success = mock[game], other = game === 'zzz' ? 'starrail' : 'zzz'
    mock[game] = needWidget
    const { challenge, bound } = await sync(game, { ...dualTarget, mode: 'list' })
    assert.ok(challenge)
    assert.deepEqual(bound, [dualTarget])
    assert.equal(challenge.config.captchaId, 'test-site')
    assert.equal(service.syncBusy, true)
    assert.deepEqual((await read(game)).snapshots, [])
    assert.doesNotMatch(JSON.stringify(service.statusPayload()), /test-site|widget-id/)
    assert.equal((await answer(other, challenge)).error.code, 'challenge-stale')
    assert.equal((await genshin('captcha', { challengeId: challenge.challengeId, action: 'cancel' })).error.code, 'challenge-stale')
    assert.equal((await genshin('characters')).error.code, 'busy')
    assert.equal((await sync(other)).error.code, 'busy')
    assert.equal((await answer(game, challenge, { action: 'solve', result: widgetResult, uid: sky.game_uid })).error.code, 'bad-request')
    assert.equal(calls.length, 3)
    mock[game] = success
    const result = await answer(game, challenge)
    assert.equal(result.profile.uid, sky.game_uid)
    assert.equal(result.done, game === 'zzz' ? false : undefined)
    assert.doesNotMatch(JSON.stringify(result), /server-only|user-validation/)
    assert.equal(service.syncBusy, false)
    assert.equal((await answer(game, challenge)).error.code, 'challenge-used')
    assert.equal(calls.length, 5)
    assert.equal(calls[4].url, calls[1].url)
    assert.equal(calls[4].headers['x-rpc-challenge'], 'server-only')
    assert.deepEqual(JSON.parse(calls[3].body), widgetResult)
  })
}

test('dual verification: GT4 does not downgrade, accept another site or reuse a refused ticket', async t => {
  const { sync, mock, calls, answer } = dualSetup(t)
  mock.starrail = () => jsonResponse({ retcode: 10035 }, [['x-trace-id', 'not a valid trace']])
  for (const result of [widgetResult, { ...v4Proof, captcha_id: 'other' }, { ...v4Proof, pass_token: '' }]) {
    const { challenge } = await sync('starrail')
    assert.equal(challenge?.version, 'gt4')
    const before = calls.length
    assert.equal((await answer('starrail', challenge, { action: 'solve', result })).error.code, 'invalid-proof')
    assert.equal(calls.length, before)
  }
  for (const reply of [{ retcode: -1, data: { challenge: 'secret' } }, { retcode: 0, data: { challenge: 'bad', v4: {} } },
    { retcode: 0, data: { challenge: 'bad', success: false } }]) {
    mock.verify = () => jsonResponse(reply)
    const { challenge } = await sync('starrail')
    const { error } = await answer('starrail', challenge, { action: 'solve', result: v4Proof })
    assert.equal(error.stage, 'verify')
    assert.equal(calls.at(-1).url, riskApi + 'verifyGeetest')
    assert.equal(calls.at(-1).headers['x-rpc-challenge_trace'], undefined)
  }
  for (const data of [{ gt: 'site', challenge: 'legacy' }, { v4: { captcha_id: 'bad id' } },
    { v4: { captcha_id: 'ok', risk_type: 'bad type' } }, { v4: { captcha_id: 'ok' }, verify_url: 'secret' }]) {
    mock.widget4 = () => recordReply(data)
    assert.equal((await sync('starrail')).error.stage, 'create')
  }
})

for (const [retcode, version, result] of [[10035, 'v4', v4Proof], [1034, 'v3', widgetResult]]) {
  test(`dual verification: resumed record respects ${version} and never saves a conflicting version`, async t => {
    const { sync, mock, answer, calls, read } = dualSetup(t)
    const v4 = version === 'v4'
    for (const flags of [{ gt_version: v4 ? 'v3' : 'v4' }, { gt_result: { use_v4: !v4 } },
      { gt_version: version, gt_result: { use_v4: v4 } }]) {
      mock.starrail = () => jsonResponse({ retcode })
      const { challenge } = await sync('starrail')
      mock.starrail = () => recordReply({ ...starRailData(), ...flags })
      const before = calls.length
      const reply = await answer('starrail', challenge, { action: 'solve', result })
      assert.equal(calls.length, before + 2)
      if (flags.gt_version === version) assert.equal(reply.ok, true)
      else {
        assert.equal(reply.error?.stage, 'resume')
        assert.deepEqual((await read('starrail')).snapshots, [])
      }
    }
  })
}

test('dual verification: resumed record reports bounded failures without masking login, privacy or rate limits', async t => {
  const { sync, mock, answer, calls } = dualSetup(t)
  for (const [retcode, code] of [[-1, 'verification'], [-123456, 'verification'], [-100, 'login'], [10102, 'private'], [10101, 'rate-limit']]) {
    mock.zzz = () => jsonResponse({ retcode: 10035 })
    const { challenge } = await sync('zzz')
    mock.zzz = () => jsonResponse({ retcode, data: null, message: 'secret' })
    const before = calls.length
    const { error } = await answer('zzz', challenge, { action: 'solve', result: v4Proof })
    assert.equal(calls.length, before + 2)
    assert.deepEqual([error.code, error.stage, error.retcode], [code, code === 'verification' ? 'resume' : undefined, retcode === -1 ? -1 : undefined])
  }
})

test('dual verification: a conflicting gt_version stops before opening a widget', async t => {
  const { sync, mock, calls } = dualSetup(t)
  for (const [retcode, gt_version] of [[1034, 'v4'], [10035, 'v3'], [5003, 'unknown']]) {
    for (const data of [{ gt_version }, { gt_result: { gt_version } }]) {
      mock.zzz = () => jsonResponse({ retcode, data })
      const before = calls.length
      assert.equal((await sync('zzz')).error?.stage, 'record')
      assert.equal(calls.length, before + 2)
    }
  }
})

test('dual verification: a conflicting gt_version invalidates the widget or the ticket', async t => {
  const { sync, mock, calls, answer } = dualSetup(t)
  mock.starrail = () => jsonResponse({ retcode: 10035, data: { gt_version: 'v4' } })
  for (const flags of [{ gt_version: 'v3' }, { gt_result: { gt_version: 'v3' } }]) {
    const { challenge } = await sync('starrail')
    assert.equal(challenge?.version, 'gt4')
    mock.verify = () => recordReply({ ...flags, challenge: 'bad' })
    assert.equal((await answer('starrail', challenge, { action: 'solve', result: v4Proof })).error?.stage, 'verify')
    assert.equal(calls.at(-1).url, riskApi + 'verifyGeetest')
  }
  mock.widget4 = () => recordReply({ gt_version: 'v3', v4: { captcha_id: 'site-v4' } })
  assert.equal((await sync('starrail')).error?.stage, 'create')
})

for (const flag of [true, false]) {
  test(`dual verification: GT4 checks use_v4=${flag} consistently at creation and verification`, async t => {
    const { sync, mock, answer, calls } = dualSetup(t)
    const success = mock.zzz, widget = mock.widget4
    for (const flags of [{ use_v4: flag }, { gt_result: { use_v4: flag ? '1' : '0' } }]) {
      mock.zzz = () => jsonResponse({ retcode: 10035 })
      mock.widget4 = () => recordReply({ ...flags, v4: { captcha_id: 'site-v4' } })
      const created = await sync('zzz')
      if (!flag) {
        assert.equal(created.error?.stage, 'create')
        mock.widget4 = widget
      }
      const { challenge } = flag ? created : await sync('zzz')
      assert.equal(challenge?.version, 'gt4')
      mock.verify = () => recordReply({ ...flags, challenge: 'server-only' })
      mock.zzz = success
      const reply = await answer('zzz', challenge, { action: 'solve', result: v4Proof })
      if (flag) assert.equal(reply.ok, true)
      else {
        assert.equal(reply.error?.stage, 'verify')
        assert.equal(calls.at(-1).url, riskApi + 'verifyGeetest')
      }
    }
  })
}

test('dual verification: neither challenge creation nor rejected proofs write a diagnostic file', async t => {
  const { sync, mock, answer } = dualSetup(t)
  const dir = path.join(process.env.DSH_HOME, 'mys-checkin')
  fs.mkdirSync(dir, { recursive: true })
  mock.zzz = needWidget
  mock.verify = () => jsonResponse({ retcode: -1, message: 'secret' })
  const { challenge } = await sync('zzz')
  assert.equal((await answer('zzz', challenge)).error.stage, 'verify')
  assert.equal(fs.existsSync(path.join(dir, 'verify-diagnostic.log')), false)
})

test('dual verification: distinguish refused record, widget and proof without exposing upstream text or arbitrary numbers', async t => {
  const { mock, sync, details, answer, calls } = dualSetup(t)
  const widget = mock.widget
  mock.starrail = () => jsonResponse({ retcode: 1034, data: { verify_url: 'secret', is_risk: true } })
  const record = await sync('starrail')
  assert.deepEqual([record.error.stage, record.error.retcode, calls.length], ['record', 1034, 2])
  mock.starrail = needWidget
  for (const retcode of [-42, -123456789, 'secret', 0]) {
    mock.widget = () => jsonResponse({ retcode, message: 'secret', data: { use_v4: true } })
    const { error } = await sync('starrail')
    assert.deepEqual([error.code, error.stage, error.retcode], ['verification', 'create', retcode === -42 ? -42 : undefined])
  }
  mock.widget = widget
  mock.agent = needWidget
  mock.verify = () => jsonResponse({ retcode: -3102, message: 'secret' })
  const { challenge } = await details(await sync('zzz'))
  const { error } = await answer('zzz', challenge)
  assert.deepEqual([error.code, error.stage, error.retcode], ['verification', 'verify', -3102])
  assert.equal(calls.at(-1).url, cardApi + 'verifyVerification')
})

test('dual verification: ZZZ agent two resumes at the same cursor and saves only on finish', async t => {
  const { service, sync, details, finish, answer, mock, calls, read } = dualSetup(t)
  dueSchedule(t, service, 'zzz')
  const initial = await sync('zzz'), one = await details(initial), success = mock.agent
  mock.agent = needWidget
  const { challenge } = await details(one)
  assert.ok(challenge)
  assert.equal((await details(one)).error.code, 'busy')
  const fired = service.scheduler.fire()
  mock.binding = () => recordReply({ list: [] })
  mock.agent = success
  const two = await answer('zzz', challenge)
  assert.equal(two.offset, 1)
  assert.equal(two.done, true)
  assert.equal(calls.length, 7)
  assert.equal(calls[6].url, calls[3].url)
  assert.equal(calls[6].headers['x-rpc-challenge'], 'server-only')
  assert.deepEqual((await read('zzz')).snapshots, [initial.snapshot])
  assert.equal(service.state.runtime.scheduleLastAttemptDate, null)
  assert.deepEqual((await finish('zzz', two)).snapshot.details.map(d => d.id), ['1001', '1002'])
  await fired
  await service.runPromise
  assert.equal(service.state.runtime.scheduleLastAttemptDate, '2026-11-18')
})

test('dual verification: invalid, cancelled, expired and repeated refusals terminate the grant', async t => {
  const { sync, details, answer, service, mock, calls } = dualSetup(t)
  let now = Date.now()
  t.mock.method(Date, 'now', () => now)
  mock.agent = needWidget
  for (const reason of ['challenge-cancelled', 'invalid-proof', 'challenge-expired', 'verification']) {
    const grant = await sync('zzz')
    if (reason === 'challenge-expired') now += 1799000
    const { challenge } = await details(grant)
    assert.ok(challenge)
    const count = calls.length
    if (reason === 'challenge-expired') { assert.equal(challenge.expiresAt, now + 1000); now += 1000 }
    if (reason === 'challenge-cancelled') assert.equal((await answer('zzz', challenge, { action: 'cancel' })).cancelled, true)
    const failed = await answer('zzz', challenge, reason === 'invalid-proof' ? { action: 'solve', result: {} } : undefined)
    assert.equal(failed.error.code, reason)
    assert.equal(service.syncBusy, false)
    assert.equal((await details(grant)).error.code, 'roster-stale')
    assert.equal(calls.length, count + (reason === 'verification' ? 2 : 0))
  }
})

for (const action of ['cancel', 'logout', 'expire']) {
  test(`dual verification: ${action} while checking proof prevents any continuation`, async t => {
    const { sync, answer, mock, calls, service } = dualSetup(t)
    let now = Date.now()
    t.mock.method(Date, 'now', () => now)
    mock.starrail = needWidget
    const { challenge } = await sync('starrail')
    assert.ok(challenge)
    const { pending, wait } = await pauseRequest(mock, 'verify', () => answer('starrail', challenge))
    assert.equal((await answer('starrail', challenge)).error.code, 'challenge-used')
    if (action === 'cancel') assert.equal((await answer('starrail', challenge, { action: 'cancel' })).cancelled, true)
    if (action === 'logout') await signOut(service)
    if (action === 'expire') now = challenge.expiresAt
    wait.resolve(recordReply({ challenge: 'server-only' }))
    assert.equal((await pending).error.code, { cancel: 'challenge-cancelled', logout: 'account-changed', expire: 'challenge-expired' }[action])
    assert.equal(calls.length, 4)
    assert.equal(service.syncBusy, false)
  })
}

for (const game of ['starrail', 'zzz']) {
  test(`dual verification: ${game} a timer due during a manual check cannot interrupt the handoff to finish`, async t => {
    const { service, mock, sync, answer, details, finish } = dualSetup(t)
    dueSchedule(t, service, 'zzz')
    const success = mock[game]
    mock[game] = needWidget
    const { challenge } = await sync(game)
    const fired = service.scheduler.fire()
    mock[game] = success
    mock.binding = () => recordReply({ list: [] })
    let grant = await answer(game, challenge)
    assert.equal(grant.ok, true)
    assert.equal(service.state.runtime.scheduleLastAttemptDate, null)
    if (game === 'zzz') {
      grant = await details(grant)
      assert.equal(grant.covered, 1)
      grant = await details(grant)
      assert.equal(grant.covered, 2)
    }
    assert.equal(service.state.runtime.scheduleLastAttemptDate, null)
    assert.equal((await finish(game, grant)).snapshot.details.length, 2)
    await fired
    await service.runPromise
    assert.equal(service.state.runtime.scheduleLastAttemptDate, '2026-11-18')
  })
}

test('dual verification: a disconnected client cannot hold a due timer indefinitely after solve', async t => {
  const { service, mock, sync, answer } = dualSetup(t)
  dueSchedule(t, service, 'zzz')
  const success = mock.starrail
  mock.starrail = needWidget
  const { challenge } = await sync('starrail')
  const fired = service.scheduler.fire()
  mock.starrail = success
  mock.binding = () => recordReply({ list: [] })
  t.mock.timers.enable({ apis: ['setTimeout'] })
  assert.equal((await answer('starrail', challenge)).ok, true)
  assert.equal(service.state.runtime.scheduleLastAttemptDate, null)
  t.mock.timers.tick(2000)
  await fired
  await service.runPromise
  assert.equal(service.state.runtime.scheduleLastAttemptDate, '2026-11-18')
})

test('dual verification: a pending widget holds the due timer until cancelled', async t => {
  const { service, mock, sync, answer, read } = dualSetup(t)
  dueSchedule(t, service, 'zzz')
  mock.zzz = needWidget
  const { challenge } = await sync('zzz')
  assert.ok(challenge)
  mock.binding = () => recordReply({ list: [] })
  const fired = service.scheduler.fire()
  assert.equal((await read('zzz')).ok, true)
  assert.equal(service.state.runtime.scheduleLastAttemptDate, null)
  await answer('zzz', challenge, { action: 'cancel' })
  await fired
  await service.runPromise
  assert.equal(service.state.runtime.scheduleLastAttemptDate, '2026-11-18')
})

test('dual host: same uid, cross-game grants', async t => {
  const { calls, recordCalls, service, sync, read, details, finish, genshin } = dualSetup(t)
  const before = structuredClone(service.state)
  const sr = await sync('starrail'), zzz = await sync('zzz', { mode: 'list' })
  assert.deepEqual([sr.done, zzz.done], [true, false])
  assert.deepEqual([sr.profile.uid, zzz.profile.uid], [sky.game_uid, sky.game_uid])
  assert.deepEqual([sr.snapshot.details, zzz.snapshot.details], [[], []])
  assert.deepEqual(calls.filter(c => c.url.includes('/binding/')).map(c => new URL(c.url).searchParams.get('game_biz')), ['hkrpg_cn', 'nap_cn'])
  const callsBefore = calls.length
  assert.equal(callsBefore, 4)
  const cross = await details(sr)
  assert.equal(cross.error.code, 'roster-stale')
  assert.equal((await finish('zzz', sr)).error.code, 'roster-stale')
  assert.equal((await finish('starrail', zzz)).error.code, 'roster-stale')
  assert.equal((await finish('zzz', zzz)).error.code, 'roster-stale')
  for (const grant of [sr, zzz]) assert.equal((await genshin('wishes', archive(grant.rosterId))).error.code, 'roster-stale')
  assert.deepEqual(await read('starrail'), { ok: true, game: 'starrail', accountRevision: service.accountRevision,
    profiles: sr.profiles, snapshots: [sr.snapshot] })
  const saved = await finish('starrail', sr)
  assert.equal(saved.retained, false)
  assert.deepEqual(saved.snapshot.details.map(d => d.id), ['8001', '8003'])
  const replay = await finish('starrail', sr)
  assert.equal(replay.error.code, 'roster-stale')
  const callsAfter = calls.length
  assert.equal(callsAfter, callsBefore)
  const one = await details(zzz)
  assert.deepEqual([one.offset, one.covered, one.total, one.done, one.partial], [0, 1, 2, false, false])
  assert.equal(one.details, undefined)
  assert.equal((await details(zzz)).error.code, 'roster-stale')
  assert.equal((await finish('zzz', one)).error.code, 'roster-stale')
  const two = await details(one)
  assert.deepEqual([two.offset, two.covered, two.total, two.done, two.partial], [1, 2, 2, true, false])
  assert.equal((await details(two)).error.code, 'roster-stale')
  assert.deepEqual((await read('zzz')).snapshots, [zzz.snapshot])
  const agents = await finish('zzz', two)
  assert.equal((await finish('zzz', two)).error.code, 'roster-stale')
  assert.deepEqual(agents.snapshot.details.map(d => d.id), ['1001', '1002'])
  assert.deepEqual((await read('zzz')).snapshots, [agents.snapshot])
  assert.deepEqual((await read('starrail')).snapshots, [saved.snapshot])
  assert.deepEqual(recordCalls.map(q => q.get('id_list[]')), [null, null, '1001', '1002'])
  assert.equal(calls.length, 6)
  for (const call of calls) {
    assert.match(call.headers.Cookie, /ltoken_v2=test-login/)
    assert.doesNotMatch(call.headers.Cookie, /must-not-send/)
  }
  assert.deepEqual(service.state, before)
})

test('dual host: enforce exact owner fields, 16 KiB limit and active current session', async t => {
  const { service, post, calls, read, sync } = dualSetup(t)
  const body = { accountRevision: service.accountRevision, mode: 'details' }
  const reject = async (action, params, options) => {
    assert.equal((await post('zzz', action, params, options)).error?.code, 'bad-request')
  }
  for (const bad of [{}, { mode: 'preview' }, { ...body, uid: sky.game_uid }, { ...body, region: dualRole.region },
    { ...body, uid: 100000001, region: dualRole.region }, { ...body, uid: sky.game_uid, region: 'prod_qd_cn' },
    { ...body, url: 'https://example.org' }, { ...body, accountRevision: 'x' }, { ...body, ...dualTarget, id: 3 }]) {
    await reject('characters', bad)
  }
  for (const headers of [{ 'content-type': 'text/plain' }, { 'content-type': 'application/json', origin: 'https://example.org' },
    { 'content-type': 'application/json', 'sec-fetch-site': 'cross-site' }]) await reject('characters', body, { headers })
  await reject('characters', body, { method: 'PUT' })
  for (const text of ['null', '[1]', '{', JSON.stringify(body).padEnd(16385)]) await reject('characters', body, { body: text })
  const valid = { rosterId: body.accountRevision, cursor: body.accountRevision }
  for (const bad of [{ ...valid, id: '1001' }, { ...valid, cursor: null }, { ...valid, rosterId: 'bad' }]) await reject('details', bad)
  for (const bad of [{ action: 'read', ...dualTarget }, { action: 'write' }, { action: 'finish', ...valid, details: [] },
    { action: 'finish', ...valid, cursor: -1 }, { ...valid, action: 'read' }]) await reject('snapshots', bad)
  assert.equal((await sync('starrail', { accountRevision: '10000000-0000-4000-8000-000000000001' })).error.code, 'account-changed')
  assert.equal(calls.length, 0)
  assert.equal((await post('zzz', 'characters', body, { body: JSON.stringify(body).padEnd(16384) })).ok, true)
  service.store.patchRuntime({ lastError: { code: 'LOGIN_EXPIRED' } })
  assert.equal((await read('zzz')).error.code, 'login')
  assert.equal((await sync('starrail')).error.code, 'login')
  await signOut(service)
  assert.equal((await sync('zzz')).error.code, 'login')
  assert.equal(calls.length, 2)
})

test('dual host: the login used for record reads must still identify the archive owner', async t => {
  const { service, sync, calls, read, finish } = dualSetup(t)
  const current = service.state.auth
  const pending = await sync('starrail')
  service.store.setAuth({ ...current, cookies: { ...current.cookies, ltuid_v2: '900001' } })
  assert.equal((await read('starrail')).error?.code, 'login')
  assert.equal((await finish('starrail', pending)).error?.code, 'login')
  service.store.setAuth({ ...current, cookies: { ...current.cookies, ltoken_v2: 'not;usable' } })
  assert.equal((await sync('zzz')).error?.code, 'login')
  service.store.setAuth(current)
  assert.equal((await finish('starrail', pending)).error?.code, 'roster-stale')
  assert.equal(calls.length, 2)
})

test('dual host: private, invalid binding, stale and logout', async t => {
  const { service, sync, read, mock, finish, recordCalls } = dualSetup(t)
  const other = { ...dualRole, region: 'prod_qd_cn' }, pick = { ...dualTarget, region: other.region }
  mock.binding = () => recordReply({ list: [dualRole, other] })
  const first = await sync('starrail')
  assert.equal(first.profile, null)
  assert.equal(recordCalls.length, 0)
  assert.equal(first.profiles.length, 2)
  const refused = await sync('starrail', { ...pick, uid: '999999999' })
  assert.equal(refused.error.code, 'unbound')
  assert.deepEqual(refused.error.bound, [dualTarget, pick])
  assert.equal(recordCalls.length, 0)
  const one = await sync('starrail', dualTarget), two = await sync('starrail', pick)
  assert.deepEqual(recordCalls.map(q => q.get('server')), ['prod_gf_cn', 'prod_qd_cn'])
  assert.equal((await finish('starrail', one)).ok, true, 'same UID in another region is independent')
  const before = await read('starrail')
  for (const [binding, issue] of [
    [() => recordReply({ list: [dualRole, { ...other, level: 71 }] }), 'invalid'],
    [() => recordReply({ list: [dualRole, { ...other, region: 'prod_gf_us' }] }), 'invalid'],
    [() => recordReply({ list: [dualRole, { ...other, game_biz: 'nap_cn' }] }), 'invalid'],
    [() => recordReply({ list: [dualRole, dualRole] }), 'invalid'],
    [() => recordReply({ list: Array.from({ length: 33 }, (_, i) => ({ ...dualRole, game_uid: String(100000 + i) })) }), 'invalid'],
    [() => recordReply({}), 'invalid'], [() => recordReply({ list: [], is_risk: true }), 'binding-verification'],
    [() => jsonResponse({ retcode: 10102, message: 'secret' }), 'private'],
    [() => { throw new Error('secret') }, 'request'],
  ]) {
    mock.binding = binding
    const failed = await sync('starrail', pick)
    assert.equal(failed.error?.code, issue)
    assert.equal(failed.error.bound, undefined)
    const afterFailure = await read('starrail')
    assert.deepEqual(afterFailure, before)
  }
  assert.equal(recordCalls.length, 2)
  assert.equal((await finish('starrail', two)).error?.code, 'roster-stale')
  mock.binding = () => recordReply({ list: [dualRole] })
  const zzz = await sync('zzz')
  mock.starrail = () => jsonResponse({ retcode: 10102, message: 'secret' })
  const hidden = await sync('starrail')
  assert.equal(hidden.error.code, 'private')
  assert.deepEqual(hidden.error.bound, [dualTarget])
  assert.deepEqual((await read('starrail')).snapshots, [before.snapshots.find(s => s.profile.region === dualRole.region)])
  mock.binding = () => recordReply({ list: [] })
  const empty = await sync('starrail')
  assert.equal(empty.error.code, 'no-role')
  assert.deepEqual(empty.error.bound, [])
  assert.deepEqual((await read('starrail')).snapshots, [])
  assert.deepEqual((await read('zzz')).snapshots, [zzz.snapshot])
  assert.equal((await signOut(service)).ok, true)
  assert.equal((await read('zzz')).error.code, 'login')
})

test('dual host: first partial is explicit; a stopped, list-only or incomplete refresh never mixes batches', async t => {
  const { sync, finish, read, recordCalls, mock } = dualSetup(t)
  const rows = starRailData().avatar_list
  const second = { ...rows[1], skills: [{ point_id: '2', level: 0 }] }
  mock.starrail = () => recordReply({ avatar_list: [rows[0], { id: second.id, name: second.name }] })
  const first = await sync('starrail')
  assert.equal(first.snapshot.detailTime, null)
  const partial = await finish('starrail', first)
  assert.deepEqual(partial.snapshot.details.map(d => d.id), ['8001'])
  assert.deepEqual([partial.snapshot.partial, partial.snapshot.previous, partial.retained], [true, false, false])
  mock.starrail = () => recordReply({ avatar_list: [rows[0], second] })
  const full = await finish('starrail', await sync('starrail'))
  assert.equal(full.snapshot.partial, false, 'known skills (even zero), missing positions and short rolls are legitimate')
  assert.equal(full.snapshot.details[1].skills[0].level, 0)
  const changed = { ...rows[0], equip: null }
  mock.starrail = () => recordReply({ avatar_list: [changed, second] })
  const stopped = await sync('starrail')
  assert.deepEqual((await read('starrail')).snapshots[0].details, full.snapshot.details)
  const list = await sync('starrail', { mode: 'list' })
  assert.equal(list.cursor, undefined)
  assert.equal(list.rosterId, undefined)
  assert.equal(list.snapshot.previous, true)
  assert.equal(list.snapshot.detailTime, full.snapshot.detailTime)
  assert.equal((await finish('starrail', stopped)).error.code, 'roster-stale')
  mock.starrail = () => recordReply({ avatar_list: [changed, rows[1]] })
  const kept = await finish('starrail', await sync('starrail'))
  assert.equal(kept.retained, true, 'second person now only has a basic piece, no skills, stats or rolls')
  assert.deepEqual(kept.snapshot.details, full.snapshot.details)
  assert.equal(kept.snapshot.detailTime, full.snapshot.detailTime)
  assert.equal(recordCalls.length, 5)
})

test('dual host: unknown W-Engine level on the first agent allows the next read and protects a better archive', async t => {
  const { sync, read, details, finish, mock, recordCalls } = dualSetup(t)
  const update = async level => {
    mock.agent = id => {
      const data = zzzDetailData(id)
      if (id === '1001') data.avatar_list[0].weapon = { ...zzzDetailData(1002).avatar_list[0].weapon, level }
      return recordReply(data)
    }
    const before = recordCalls.length
    const first = await details(await sync('zzz'))
    assert.equal(first.error, undefined)
    const second = await details(first)
    assert.deepEqual([second.covered, second.done], [2, true])
    const result = await finish('zzz', second)
    assert.deepEqual((await read('zzz')).snapshots, [result.snapshot])
    assert.deepEqual(recordCalls.slice(before).map(q => q.get('id_list[]')), [null, '1001', '1002'])
    return result
  }
  const initial = await update(61)
  assert.deepEqual(initial.snapshot.details.map(d => [d.id, d.weapon.level]), [['1001', null], ['1002', 20]])
  const full = await update(60)
  assert.equal(full.snapshot.details[0].weapon.level, 60)
  const kept = await update(0)
  assert.equal(kept.retained, true)
  assert.deepEqual(kept.snapshot.details, full.snapshot.details)
  assert.equal(kept.snapshot.detailTime, full.snapshot.detailTime)
})

test('dual host: failed agent or list reads end that round, never return a challenge, clear data or permit replay', async t => {
  const { sync, read, details, finish, mock, calls } = dualSetup(t)
  const original = await finish('zzz', await details(await details(await sync('zzz'))))
  const ok = mock.agent, list = mock.zzz
  for (const [agent, issue, reason] of [
    [() => recordReply({ avatar_list: [] }), 'invalid', 'LIST-EMPTY'],
    [() => recordReply(zzzDetailData(1001)), 'invalid', 'AGENT-MISMATCH'],
    [() => recordReply({ avatar_list: [{ id: 1002 }] }), 'invalid', 'EMPTY'],
    [() => jsonResponse({ retcode: 0, data: zzzDetailData(1002) }, [['x-rpc-aigis', 'secret']]), 'verification'],
    [() => jsonResponse({ retcode: 10102, message: 'secret' }), 'private'],
    [() => jsonResponse({ retcode: -100 }), 'login'], [() => jsonResponse({ retcode: 10101 }), 'rate-limit'],
    [() => Response.json({ retcode: 0, data: zzzDetailData(1002) }, { status: 206 }), 'request'],
    [() => { throw new Error('secret') }, 'request'],
  ]) {
    mock.agent = ok
    const one = await details(await sync('zzz'))
    const count = calls.length
    mock.agent = agent
    const failed = await details(one)
    assert.equal(failed.error?.code, issue)
    assert.equal(failed.error.detailReason, reason)
    assert.deepEqual(Object.keys(failed.error).sort(), reason ? ['code', 'detailReason', 'message']
      : issue === 'verification' ? ['code', 'message', 'stage'] : ['code', 'message'])
    if (issue === 'verification') {
      assert.equal(failed.error.stage, 'record')
      assert.match(failed.error.message, /米游社/)
    }
    assert.equal((await details(one)).error?.code, 'roster-stale')
    assert.equal((await finish('zzz', one)).error.code, 'roster-stale')
    const saved = (await read('zzz')).snapshots[0]
    assert.equal(saved.previous, true)
    assert.deepEqual(saved.details, original.snapshot.details)
    assert.equal(calls.length, count + 1)
  }
  for (const [failedList, issue] of [[() => recordReply({ avatar_list: [] }), 'invalid'],
    [() => recordReply({ is_risk: true }), 'verification'], [() => { throw new Error('secret') }, 'request']]) {
    mock.zzz = list
    const grant = await sync('zzz')
    mock.zzz = failedList
    const result = await sync('zzz')
    assert.equal(result.error?.code, issue)
    assert.equal(result.error.detailReason, undefined)
    assert.deepEqual(result.error.bound, [dualTarget])
    assert.equal((await details(grant)).error.code, 'roster-stale')
    assert.deepEqual((await read('zzz')).snapshots, [grant.snapshot])
  }
})

test('dual host: roster, check-in and pending verification share the sync lock but not local reads', async t => {
  const { service, sync, details, read, finish, calls, mock, genshin } = dualSetup(t)
  const sr = await sync('starrail'), zzz = await sync('zzz')
  service.config.games = { zzz: true }
  service.config.enabled = true
  mock.binding = () => recordReply({ list: [] })
  const blocked = async () => {
    const count = calls.length
    const manual = await service.routeCheckin(checkinRequest(service, ['zzz']))
    assert.equal(manual.error?.code, 'busy')
    assert.equal(manual.started, false)
    const scheduled = service.run('schedule')
    assert.equal(scheduled.error?.code, 'busy')
    assert.equal(scheduled.started, false)
    assert.equal(service.state.runtime.scheduleLastAttemptDate, null)
    assert.equal((await sync('starrail')).error?.code, 'busy')
    assert.equal((await details(zzz)).error?.code, 'busy')
    assert.equal((await finish('starrail', sr)).error?.code, 'busy')
    assert.deepEqual((await read('zzz')).snapshots, [zzz.snapshot])
    assert.equal(calls.length, count)
  }
  service.runPromise = Promise.resolve()
  await blocked()
  service.runPromise = null
  service.rosterChallenge = { challengeId: 'genshin-only' }
  await blocked()
  assert.equal(service.rosterChallenge.challengeId, 'genshin-only')
  service.clearRosterChallenge()
  const entered = Promise.withResolvers(), wait = Promise.withResolvers(), agent = mock.agent
  mock.agent = () => { entered.resolve(); return wait.promise }
  const pending = details(zzz)
  await entered.promise
  mock.agent = agent
  await blocked()
  assert.equal((await genshin('characters')).error.code, 'busy')
  wait.resolve(recordReply(zzzDetailData(1001)))
  assert.equal((await pending).covered, 1)
  assert.equal((await finish('starrail', sr)).ok, true)
  assert.equal((await details(zzz)).error.code, 'roster-stale')
  assert.equal((await service.routeCheckin(checkinRequest(service, ['zzz']))).started, true)
  await service.runPromise
  assert.equal(service.state.runtime.scheduleLastAttemptDate, null)
  assert.equal(calls.length, 6)
})

async function pauseRequest(mock, method, start) {
  const entered = Promise.withResolvers(), wait = Promise.withResolvers()
  const original = mock[method]
  mock[method] = () => { entered.resolve(); return wait.promise }
  const pending = start()
  await entered.promise
  mock[method] = original
  return { pending, wait }
}

function dueSchedule(t, service, game, overrides = {}) {
  let now = Date.parse('2026-11-18T18:00:00Z')
  t.mock.method(Date, 'now', () => now)
  Object.assign(service.config, { enabled: true, games: { [game]: true }, timezone: 'UTC',
    windows: [{ start: '18:00', end: '18:01' }], runWhenMissed: false, ...overrides })
  const plan = service.scheduler.refresh()
  assert.equal(plan.targetAt.getTime(), now)
  service.scheduler.clearTimer()
  return ms => { now += ms }
}

test('dual host: a due timer waits for roster release without consuming an attempt or rearming in a loop', async t => {
  const { service, sync, read, mock, calls } = dualSetup(t)
  const advance = dueSchedule(t, service, 'zzz')
  const { pending, wait } = await pauseRequest(mock, 'starrail', () => sync('starrail'))
  mock.binding = () => recordReply({ list: [] })
  const fired = service.scheduler.fire()
  assert.deepEqual((await read('starrail')).snapshots, [])
  assert.equal(service.state.runtime.scheduleLastAttemptDate, null)
  assert.equal(service.scheduler.timer, null)
  assert.equal(calls.length, 2)
  advance(59_999)
  wait.reject(new Error('secret'))
  assert.equal((await pending).error?.code, 'request')
  await fired
  await service.runPromise
  assert.equal(calls.length, 3)
  assert.equal(service.state.runtime.scheduleLastAttemptDate, '2026-11-18')
  assert.equal(service.scheduler.getPlan().date, '2026-11-19')
})

async function fireDuringSync({ service, mock, sync }, advance, elapsed) {
  const { pending, wait } = await pauseRequest(mock, 'binding', () => sync('starrail'))
  const fired = service.scheduler.fire()
  assert.equal(service.state.runtime.scheduleLastAttemptDate, null)
  advance(elapsed)
  wait.resolve(recordReply({ list: [] }))
  await pending
  await fired
}

const twoWindows = { windows: [{ start: '18:00', end: '18:01' }, { start: '19:00', end: '19:01' }] }
for (const [when, elapsed, config, reason, target] of [
  ['at the exclusive end', 60_000, {}, 'passed', '2026-11-19T18:00:00Z'],
  ['before a later window', 65_000, twoWindows, 'window', '2026-11-18T19:00:00Z'],
  ['inside a different window', 3_600_000, twoWindows, 'inside', '2026-11-18T19:00:00Z'],
  ['after a clock rollback', -1, {}, 'window', '2026-11-18T18:00:00Z'],
]) {
  test(`dual host: deferred timer replans without an attempt when released ${when}`, async t => {
    const host = dualSetup(t)
    const { service, calls } = host
    const advance = dueSchedule(t, service, 'zzz', config)
    await fireDuringSync(host, advance, elapsed)
    assert.equal(service.state.runtime.scheduleLastAttemptDate, null)
    assert.equal(calls.length, 1)
    const plan = service.scheduler.getPlan()
    assert.equal(plan.reason, reason)
    assert.equal(plan.targetAt.getTime(), Date.parse(target))
  })
}

test('dual host: release outside the window schedules catch-up; the missed timer can itself wait', async t => {
  const host = dualSetup(t)
  const { service, mock, calls } = host
  const advance = dueSchedule(t, service, 'zzz', { runWhenMissed: true })
  mock.binding = () => recordReply({ list: [] })
  await fireDuringSync(host, advance, 65_000)
  assert.equal(service.state.runtime.scheduleLastAttemptDate, null)
  assert.equal(calls.length, 1)
  const plan = service.scheduler.getPlan()
  assert.equal(plan.reason, 'missed')
  const delay = plan.targetAt.getTime() - Date.now()
  assert.ok(delay >= 180_000 && delay < 600_000)
  service.scheduler.clearTimer()
  advance(delay)
  await fireDuringSync(host, advance, 5000)
  await service.runPromise
  assert.equal(service.state.runtime.scheduleLastAttemptDate, '2026-11-18')
  assert.equal(calls.length, 3)
})

test('dual host: a late timer still runs without a roster wait', async t => {
  const { service, mock, calls } = dualSetup(t)
  const advance = dueSchedule(t, service, 'zzz')
  mock.binding = () => recordReply({ list: [] })
  advance(65_000)
  await service.scheduler.fire()
  await service.runPromise
  assert.equal(service.state.runtime.scheduleLastAttemptDate, '2026-11-18')
  assert.equal(calls.length, 1)
})

for (const change of ['next day', 'logout', 'account replacement', 'new settings', 'dispose']) {
  test(`dual host: deferred timer does not run after ${change}`, async t => {
    const { service, sync, mock, calls } = dualSetup(t)
    const advance = dueSchedule(t, service, 'zzz')
    const { pending, wait } = await pauseRequest(mock, 'binding', () => sync('starrail'))
    const fired = service.scheduler.fire()
    if (change === 'next day') advance(24 * 60 * 60_000)
    if (change === 'logout') await signOut(service)
    if (change === 'account replacement') service.store.setAuth({ aid: '900001', cookies: { ltoken_v2: 'test-login', ltuid_v2: '900001' } })
    if (change === 'dispose') service.dispose()
    if (change === 'new settings') {
      const config = { windows: [{ start: '19:00', end: '19:30' }] }
      const result = await service.routeConfig(new Request('http://x', { method: 'POST',
        body: JSON.stringify({ config, configRevision: service.configRevision }) }))
      assert.equal(result.ok, true)
    }
    wait.resolve(recordReply({ list: [] }))
    await pending
    await fired
    assert.equal(service.state.runtime.scheduleLastAttemptDate, null)
    assert.equal(calls.length, 1)
  })
}

test('dual host: the 30 minute grant expires mid-flight and cannot be extended by advancing a cursor', async t => {
  const { sync, read, details, finish, calls, mock } = dualSetup(t)
  const start = Date.now()
  let now = start
  t.mock.method(Date, 'now', () => now)
  const sr = await sync('starrail'), zzz = await sync('zzz')
  now += 30 * 60_000 - 1
  const one = await details(zzz)
  assert.equal(one.covered, 1)
  const entered = Promise.withResolvers(), wait = Promise.withResolvers()
  mock.agent = () => { entered.resolve(); return wait.promise }
  const pending = details(one)
  await entered.promise
  now++
  wait.resolve(recordReply(zzzDetailData(1002)))
  const late = await pending
  assert.equal(late.error?.code, 'roster-stale')
  assert.equal((await details(one)).error.code, 'roster-stale')
  assert.equal((await finish('starrail', sr)).error?.code, 'roster-stale')
  now = start
  assert.equal((await finish('starrail', sr)).error?.code, 'roster-stale', 'a clock correction cannot revive an expired grant')
  assert.deepEqual((await read('zzz')).snapshots, [zzz.snapshot])
  assert.deepEqual((await read('starrail')).snapshots, [sr.snapshot])
  assert.equal(calls.length, 6)
})

test('dual host: a grant expiring at dispatch prevents the agent request', async t => {
  const { sync, details, calls } = dualSetup(t)
  let now = Date.now()
  t.mock.method(Date, 'now', () => now)
  const grant = await sync('zzz'), count = calls.length
  const result = await withRequestGuard(() => { now += 30 * 60_000; return true }, () => details(grant))
  assert.equal(result.error?.code, 'roster-stale')
  assert.equal(calls.length, count)
})

test('dual verification: grant expiring at widget dispatch never reclassifies a refusal as renewable stale', async t => {
  const { sync, details, calls, mock } = dualSetup(t)
  let now = Date.now(), dispatches = 0
  t.mock.method(Date, 'now', () => now)
  const grant = await sync('zzz')
  mock.agent = needWidget
  const result = await withRequestGuard(() => true, () => details(grant), () => {
    if (++dispatches === 2) now += 1800000
    return true
  })
  assert.equal(calls.length, 3)
  assert.equal(result.error.code, 'verification')
})

test('dual host: grant expiry cannot mask an agent failure as retryable stale', async t => {
  const { sync, details, read, calls, mock } = dualSetup(t)
  let now = Date.now()
  t.mock.method(Date, 'now', () => now)
  const codes = []
  for (const fail of [
    () => new Response(null, { status: 429 }),
    () => jsonResponse({ retcode: 1034 }),
    () => jsonResponse({ retcode: 10102 }),
    () => jsonResponse({ retcode: -100 }),
    () => { throw new Error('secret') },
  ]) {
    const grant = await sync('zzz'), count = calls.length
    mock.agent = () => { now += 30 * 60_000; return fail() }
    codes.push((await details(grant)).error?.code)
    assert.equal((await details(grant)).error?.code, 'roster-stale')
    assert.deepEqual((await read('zzz')).snapshots, [grant.snapshot])
    assert.equal(calls.length, count + 1)
  }
  assert.deepEqual(codes, ['rate-limit', 'verification', 'private', 'login', 'request'])
})

const dualFile = (service, game) => path.join(service.store.directory, `roster-${game}-900000.json`)

for (const game of ['starrail', 'zzz']) {
  test(`dual host: ${game} HTTP 206 record list does not replace the saved roster`, async t => {
    const { sync, mock, read, calls } = dualSetup(t)
    const original = await sync(game), count = calls.length
    const data = game === 'starrail' ? starRailData() : zzzListData()
    mock[game] = () => Response.json({ retcode: 0, data }, { status: 206 })
    assert.equal((await sync(game)).error?.code, 'request')
    assert.deepEqual((await read(game)).snapshots, [original.snapshot])
    assert.equal(calls.length, count + 2)
  })

  test(`dual host: ${game} HTTP 206 empty and subset bindings cannot prune profiles or revoke unrelated grants`, async t => {
    const { sync, mock, service, calls, details, finish } = dualSetup(t)
    const other = game === 'starrail' ? { ...dualRole, region: 'prod_qd_cn' } : { ...dualRole, game_uid: '999999999' }
    mock.binding = () => recordReply({ list: [dualRole, other] })
    await sync(game, dualTarget)
    const grant = await sync(game, { region: other.region, uid: other.game_uid })
    const file = dualFile(service, game), before = fs.readFileSync(file)
    for (const list of [[], [dualRole]]) {
      mock.binding = () => Response.json({ retcode: 0, data: { list } }, { status: 206 })
      const count = calls.length
      const result = await sync(game, list.length ? dualTarget : undefined)
      assert.equal(result.error?.code, 'request')
      assert.equal(result.error.bound, undefined)
      assert.deepEqual(fs.readFileSync(file), before)
      assert.equal(calls.length, count + 1)
    }
    assert.equal((game === 'starrail' ? await finish(game, grant) : await details(grant)).ok, true)
  })

  test(`dual host: ${game} binding challenges are never proof of unbinding`, async t => {
    const { service, mock, sync, recordCalls } = dualSetup(t)
    mock.binding = () => recordReply({ list: [dualRole], risk_code: '0', gt_result: { is_risk: 'false' } })
    assert.equal((await sync(game)).ok, true)
    const file = dualFile(service, game), before = fs.readFileSync(file)
    for (const data of [{ list: [], gt_result: { challenge: 'pending' } }, { list: [], is_risk: 1 },
      { list: [], risk_code: '1034' }, { list: [dualRole], gt_result: { verify_url: 'secret' } }]) {
      mock.binding = () => recordReply(data)
      const result = await sync(game)
      assert.equal(result.error?.code, 'binding-verification')
      assert.equal(result.error.bound, undefined)
      assert.deepEqual(fs.readFileSync(file), before)
      assert.equal(recordCalls.length, 1)
    }
  })

  test(`dual host: ${game} binding rate limits and no-role errors are not confirmed empty lists`, async t => {
    const { mock, sync, read, calls, details, finish } = dualSetup(t)
    const original = await sync(game), codes = []
    for (const reply of [
      new Response(null, { status: 429 }),
      Response.json({ retcode: 0, data: { list: [] } }, { status: 429 }),
      Response.json({ retcode: -1002, data: { list: [] } }), Response.json({ retcode: 1016 }),
      Response.json({ retcode: 1034 }, { status: 429 }),
      Response.json({ retcode: -1002, data: { is_risk: true } }),
      Response.json({ retcode: -100 }, { status: 429 }),
      Response.json({ retcode: 10102 }, { status: 429 }),
    ]) {
      const count = calls.length
      mock.binding = () => reply
      const failed = await sync(game)
      codes.push(failed.error.code)
      assert.equal(failed.error.bound, undefined)
      assert.equal(calls.length, count + 1)
      assert.deepEqual((await read(game)).snapshots, [original.snapshot])
    }
    assert.deepEqual(codes, ['rate-limit', 'rate-limit', 'no-role', 'no-role', 'binding-verification', 'binding-verification', 'login', 'private'])
    assert.equal((game === 'starrail' ? await finish(game, original) : await details(original)).ok, true)
  })
}

test('dual host: a failed binding query revokes only an explicitly selected target', async t => {
  const { sync, finish, mock, recordCalls } = dualSetup(t)
  const second = { ...dualTarget, region: 'prod_qd_cn' }
  for (const selection of [undefined, dualTarget]) {
    mock.binding = () => recordReply({ list: [dualRole, { ...dualRole, region: second.region }] })
    const a = await sync('starrail', dualTarget), b = await sync('starrail', second)
    mock.binding = () => { throw new Error('secret') }
    const failed = await sync('starrail', selection)
    assert.equal(failed.error.code, 'request')
    assert.equal(failed.error.bound, undefined)
    const first = await finish('starrail', a), other = await finish('starrail', b)
    assert.deepEqual([first.ok, other.ok], [!selection, true])
    if (selection) assert.equal(first.error.code, 'roster-stale')
  }
  assert.equal(recordCalls.length, 4)
})

test('dual host: a changed revision, owner or active login discards delayed binding, list and agent replies', async t => {
  const { sync, read, details, finish, service, mock, recordCalls } = dualSetup(t)
  const sr = await sync('starrail'), bind = mock.binding
  const delay = async (method, request, change, response) => {
    const entered = Promise.withResolvers(), wait = Promise.withResolvers(), saved = mock[method]
    mock[method] = () => { entered.resolve(); return wait.promise }
    const pending = request()
    await entered.promise
    await change()
    wait.resolve(response)
    const late = await pending
    assert.equal(late.error?.code, 'account-changed')
    assert.deepEqual(Object.keys(late.error).sort(), ['code', 'message'])
    mock[method] = saved
  }
  await delay('binding', () => sync('starrail'), () => { service.accountRevision = '10000000-0000-4000-8000-000000000001' }, bind('hkrpg_cn'))
  assert.equal(recordCalls.length, 1, 'no dispatch on behalf of the former revision')
  assert.equal((await finish('starrail', sr)).error.code, 'roster-stale')
  await delay('binding', () => sync('starrail'), () => service.clearAccountRuntime(), bind('hkrpg_cn'))
  assert.equal(recordCalls.length, 1, 'reset also cancels a sync before it has issued a grant')
  await delay('starrail', () => sync('starrail'), () => service.store.patchRuntime({ lastError: { code: 'LOGIN_EXPIRED' } }), recordReply(starRailData()))
  service.store.patchRuntime({ lastError: null })
  assert.deepEqual((await read('starrail')).snapshots, [sr.snapshot])
  const grant = await sync('zzz')
  const previous = service.state.auth
  await delay('agent', () => details(grant), () => service.store.setAuth({ aid: '900001', cookies: { ltoken_v2: 'test-login', ltuid_v2: '900001' } }), recordReply(zzzDetailData(1001)))
  assert.deepEqual((await read('zzz')).snapshots, [])
  service.store.setAuth(previous)
  assert.equal((await details(grant)).error.code, 'roster-stale')
  const resumed = await sync('zzz')
  service.clearAccountRuntime()
  assert.equal((await details(resumed)).error.code, 'roster-stale')
  await delay('zzz', () => sync('zzz'), () => signOut(service), recordReply(zzzListData()))
  assert.equal(fs.existsSync(dualFile(service, 'zzz')), false, 'late replies never recreate a deleted roster')
  assert.equal(fs.existsSync(dualFile(service, 'starrail')), false)
})

test('dual host: disposal during a binding read prevents even confirmed unbinding from pruning the archive', async t => {
  const { sync, service, mock, recordCalls } = dualSetup(t)
  await sync('starrail')
  const file = dualFile(service, 'starrail'), before = fs.readFileSync(file)
  const entered = Promise.withResolvers(), wait = Promise.withResolvers()
  mock.binding = () => { entered.resolve(); return wait.promise }
  const pending = sync('starrail')
  await entered.promise
  service.dispose()
  wait.resolve(recordReply({ list: [] }))
  assert.equal((await pending).error?.code, 'account-changed')
  assert.deepEqual(fs.readFileSync(file), before)
  assert.equal(recordCalls.length, 1)
})

test('dual host: confirmed unbinding revokes only affected grants and a restart restores data but no permissions', async t => {
  const { service, sync, mock, calls, finish, details } = dualSetup(t)
  service.store.setAuth({ ...service.state.auth, accountName: '测试' })
  const zzz = await sync('zzz')
  mock.binding = () => recordReply({ list: [dualRole, { ...dualRole, region: 'prod_qd_cn' }] })
  const sr = await sync('starrail', dualTarget), other = await sync('starrail', { ...dualTarget, region: 'prod_qd_cn' })
  mock.binding = () => recordReply({ list: [dualRole] })
  const changed = await sync('starrail', { ...dualTarget, region: 'prod_qd_cn' })
  assert.equal(changed.error.code, 'unbound')
  assert.equal((await finish('starrail', other)).error.code, 'roster-stale')
  const saved = await finish('starrail', sr), one = await details(zzz)
  assert.equal(saved.ok, true)
  assert.equal(one.covered, 1)
  const count = calls.length
  service.dispose()
  const ctx = createCtx(), restarted = new MysService(ctx, { enabled: false })
  t.after(() => restarted.dispose())
  const post = dualPost(ctx, restarted)
  assert.deepEqual((await post('starrail', 'snapshots', { action: 'read' })).snapshots, [saved.snapshot])
  assert.deepEqual((await post('zzz', 'snapshots', { action: 'read' })).snapshots, [zzz.snapshot])
  assert.equal((await post('zzz', 'details', ticket(one))).error.code, 'roster-stale')
  assert.equal(calls.length, count)
})

test('dual host: corruption and refused writes leave session-only results and never repair a damaged file', async t => {
  const { sync, read, details, finish, mock, service } = dualSetup(t)
  const file = dualFile(service, 'starrail')
  fs.writeFileSync(file, 'broken')
  assert.equal((await read('starrail')).error.code, 'roster-storage')
  mock.binding = () => recordReply({ list: [dualRole, { ...dualRole, region: 'prod_qd_cn' }] })
  const pick = await sync('starrail')
  assert.equal(pick.profile, null)
  assert.equal(pick.unsaved, true)
  const sr = await sync('starrail', dualTarget)
  assert.equal(sr.unsaved, true)
  const memory = await finish('starrail', sr)
  assert.equal(memory.unsaved, true)
  assert.equal(memory.snapshot.details.length, 2)
  assert.equal(fs.readFileSync(file, 'utf8'), 'broken')
  assert.equal((await finish('starrail', sr)).error.code, 'roster-stale')
  mock.binding = () => recordReply({ list: [dualRole] })
  const zzz = await sync('zzz'), last = await details(await details(zzz))
  const rename = t.mock.method(fs, 'renameSync', () => { throw new Error('secret') })
  const failed = await finish('zzz', last)
  rename.mock.restore()
  assert.equal(failed.unsaved, true)
  assert.equal(failed.snapshot.details.length, 2)
  assert.deepEqual((await read('zzz')).snapshots, [zzz.snapshot])
  assert.equal((await finish('zzz', last)).error.code, 'roster-stale')
  mock.binding = () => recordReply({ list: [] })
  const remove = t.mock.method(fs, 'rmSync', () => { throw new Error('secret') })
  const pruning = await sync('zzz')
  remove.mock.restore()
  assert.equal(pruning.error.code, 'roster-storage')
  assert.deepEqual(pruning.error.bound, [])
})

for (const blocked of ['genshin', 'starrail', 'zzz']) {
  test(`dual host: logout continues all independent cleanup after ${blocked} fails`, async t => {
    const { service, sync } = dualSetup(t)
    await sync('starrail')
    await sync('zzz')
    const files = { genshin: rosterFile(service), starrail: dualFile(service, 'starrail'), zzz: dualFile(service, 'zzz') }
    fs.writeFileSync(files.genshin, '{}')
    const remove = fs.rmSync
    t.mock.method(fs, 'rmSync', (file, ...args) => {
      if (file === files[blocked]) throw new Error('secret')
      return remove(file, ...args)
    })
    const logout = await signOut(service)
    assert.equal(logout.ok, true)
    assert.equal(logout.rosterWarning, true)
    assert.equal(service.accountSummary().state, 'anonymous')
    assert.doesNotMatch(JSON.stringify(logout), /secret/)
    for (const [game, file] of Object.entries(files)) assert.equal(fs.existsSync(file), game === blocked, game)
  })
}

function rosterSetup(t) {
  freshHome()
  const ctx = createCtx(), service = new MysService(ctx, { enabled: false })
  t.after(() => service.dispose())
  const route = ctx.routes.get(rosterUrl)
  assert.ok(route, 'roster endpoint registered')
  assert.deepEqual(route.methods, ['POST'])
  const calls = []
  const mock = { roles: [sky], record: () => jsonResponse({ retcode: 0, data: { list: [{ base: avatar }] } }) }
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    calls.push({ url, ...options })
    if (url.endsWith('/getUserGameRolesByCookie?game_biz=hk4e_cn')) return jsonResponse({ retcode: 0, data: { list: mock.roles } }, mock.headers)
    if (url === cardApi + 'createVerification?is_high=true') return mock.create?.() ?? jsonResponse({ retcode: 0, data: { gt: 'site-id', challenge: 'widget-id', new_captcha: 1, extra: 'secret' } })
    if (url === cardApi + 'verifyVerification') return mock.verify?.() ?? jsonResponse({ retcode: 0, data: { challenge: 'server-only' } })
    return mock.record()
  })
  service.store.setAuth({ aid: '900000', cookies: { ltuid_v2: '900000', ltoken_v2: 'test-login', ltmid_v2: 'mid', stoken_v2: 'must-not-send' } })
  const post = genshinPost(ctx, service)
  const sync = params => post('characters', params)
  const answer = (challenge, params = { action: 'solve', result: widgetResult }) =>
    post('captcha', { challengeId: challenge.challengeId, ...params })
  const snapshots = (data = {}) => post('snapshots', { action: 'read', ...data })
  const finish = ({ rosterId, cursor }) => snapshots({ action: 'finish', rosterId, cursor })
  return { calls, service, sync, mock, answer, post, snapshots, finish, details: ({ rosterId, cursor }) => post('details', { rosterId, cursor }) }
}

test('roster: one binding read and one list read; no check-in writes, credentials, or arbitrary icon hosts', async t => {
  const { calls, service, sync, mock } = rosterSetup(t)
  mock.roles = [{ ...sky, level: 59 }]
  mock.record = () => jsonResponse({ retcode: 0, data: { list: [{ base: avatar },
    { id: 42, name: '旅行者', icon: 'https://mihoyo.com.example.org/untrusted.png' }] } })
  const before = structuredClone(service.state)
  const result = await sync()
  assert.equal(result.ok, true)
  assert.deepEqual(result.characters[0], { id: '10000002', name: '神里绫华', icon, level: 90, rarity: 5, element: 'Cryo', constellation: 0, friendship: 10 })
  assert.equal(result.characters[1].icon, null)
  assert.equal(result.characters[1].constellation, null)
  assert.equal(result.profile.uid, sky.game_uid)
  assert.equal(result.profile.level, 59)
  assert.equal(result.accountRevision, service.accountRevision)
  assert.ok(result.syncedAt > 0)
  assert.doesNotMatch(JSON.stringify(result), /private|must-not-send|test-login|untrusted/)
  assert.deepEqual(service.state, before)
  assert.equal(calls.length, 2)
  assert.equal(calls[1].url, 'https://api-takumi-record.mihoyo.com/game_record/app/genshin/api/character/list')
  assert.equal(calls[1].method, 'POST')
  assert.deepEqual(JSON.parse(calls[1].body), { role_id: 100000001, server: 'cn_gf01' })
  for (const call of calls) {
    assert.match(call.headers.Cookie, /ltoken_v2=test-login/)
    assert.doesNotMatch(call.headers.Cookie, /must-not-send/)
    assert.equal(call.redirect, 'manual')
  }
})

test('roster: require bound UID and region and ask on multiple profiles', async t => {
  const { calls, sync, mock } = rosterSetup(t)
  mock.roles = []
  assert.equal((await sync()).error.code, 'no-role')
  mock.roles = [sky, tree]
  const pick = await sync()
  assert.equal(pick.profile, null)
  assert.equal(pick.profiles.length, 2)
  assert.equal((await sync({ uid: tree.game_uid, region: sky.region })).error.code, 'unbound')
  assert.equal(calls.length, 3)
  const result = await sync({ uid: tree.game_uid, region: tree.region })
  assert.equal(result.profile.uid, tree.game_uid)
  assert.deepEqual(JSON.parse(calls.at(-1).body), { role_id: 500000002, server: tree.region })
})

test('roster: verification at binding stops before requesting the record list', async t => {
  const { sync, mock, calls } = rosterSetup(t)
  mock.headers = [['x-rpc-aigis', 'sensitive-challenge']]
  const reply = await sync()
  assert.equal(reply.error.code, 'binding-verification')
  assert.doesNotMatch(JSON.stringify(reply), /sensitive-challenge/)
  assert.equal(calls.length, 1)
})

const needWidget = () => jsonResponse({ retcode: 1034, message: 'secret' })
test('roster: only manual verification resumes one list read, scoped to the original UID', async t => {
  const { sync, mock, calls, answer, service } = rosterSetup(t)
  mock.roles = [sky, tree]
  const success = mock.record
  mock.record = needWidget
  const before = structuredClone(service.state)
  const reply = await sync({ uid: tree.game_uid, region: tree.region })
  assert.ok(reply.challenge, 'returns a manual roster widget')
  assert.equal(reply.ok, true)
  assert.equal(reply.challenge.version, 'gt3')
  assert.equal(reply.challenge.config.captchaId, 'site-id')
  assert.equal(reply.challenge.config.newCaptcha, true)
  assert.ok(reply.challenge.expiresAt > Date.now())
  assert.equal(calls.length, 3)
  assert.doesNotMatch(JSON.stringify(service.statusPayload()), /widget-id|site-id/)
  assert.equal(service.communityCaptcha.view(), null)
  assert.equal((await answer(reply.challenge, { action: 'solve', result: widgetResult, uid: sky.game_uid })).error.code, 'bad-request')
  mock.record = success
  const result = await answer(reply.challenge)
  assert.equal(result.profile.uid, tree.game_uid)
  assert.equal(result.characters[0].name, avatar.name)
  assert.equal((await answer(reply.challenge)).error.code, 'challenge-used')
  assert.equal(calls.length, 5)
  assert.equal(calls[2].method, 'GET')
  assert.equal(calls[3].method, 'POST')
  assert.deepEqual(JSON.parse(calls[3].body), { geetest_challenge: 'widget-id', geetest_validate: 'user-validation', geetest_seccode: 'user-code' })
  for (const call of calls.slice(2, 4)) {
    assert.equal(call.headers['x-rpc-challenge_path'], calls[1].url)
    assert.equal(call.headers['x-rpc-challenge_game'], '2')
    assert.doesNotMatch(call.headers.Cookie, /must-not-send/)
  }
  assert.equal(calls[4].headers['x-rpc-challenge'], 'server-only')
  assert.equal(calls[4].body, calls[1].body)
  assert.equal(calls[4].url, calls[1].url)
  assert.doesNotMatch(JSON.stringify([reply, result]), /server-only|user-validation|secret|test-login/)
  assert.deepEqual(service.state, before)
})

test('roster: send only the three final values from the manual widget even if it refreshed', async t => {
  const { sync, mock, calls, answer } = rosterSetup(t)
  const success = mock.record
  mock.record = needWidget
  const { challenge } = await sync()
  mock.record = success
  const result = { geetest_challenge: 'refreshed-id', geetest_validate: 'manual-check', geetest_seccode: 'manual-check|widget', extra: 'ignore' }
  const reply = await answer(challenge, { action: 'solve', result })
  assert.equal(reply.ok, true)
  assert.equal(calls.length, 5)
  assert.equal(calls[3].url, cardApi + 'verifyVerification')
  assert.deepEqual(JSON.parse(calls[3].body), {
    geetest_challenge: 'refreshed-id', geetest_validate: 'manual-check', geetest_seccode: 'manual-check|widget',
  })
  assert.doesNotMatch(JSON.stringify([calls[4], reply]), /refreshed-id|manual-check/)
})

test('roster: cancelled, replaced, expired or invalid submissions never reach verification', async t => {
  const { sync, mock, calls, answer } = rosterSetup(t)
  mock.record = needWidget
  const { challenge } = await sync()
  assert.ok(challenge)
  assert.equal((await answer(challenge, { action: 'cancel' })).ok, true)
  assert.equal((await answer(challenge)).error.code, 'challenge-cancelled')
  const old = await sync(), fresh = await sync()
  assert.equal((await answer(old.challenge)).error.code, 'challenge-replaced')
  assert.equal((await answer(fresh.challenge, { action: 'solve', result: {} })).error.code, 'invalid-proof')
  const late = await sync()
  t.mock.method(Date, 'now', () => late.challenge.expiresAt + 1)
  assert.equal((await answer(late.challenge)).error.code, 'challenge-expired')
  assert.equal(calls.length, 12)
})

test('roster: server acceptance after the local deadline counts if submitted in time', async t => {
  const { sync, mock, calls, answer } = rosterSetup(t)
  const success = mock.record
  mock.record = needWidget
  const { challenge } = await sync()
  mock.record = success
  let now = challenge.expiresAt - 1000
  t.mock.method(Date, 'now', () => now)
  mock.verify = () => {
    now += 1500
    return jsonResponse({ retcode: 0, data: { challenge: 'server-only' } })
  }
  const result = await answer(challenge)
  assert.equal(result.ok, true)
  assert.equal(result.profile.uid, sky.game_uid)
  assert.equal(calls.length, 5)
  assert.equal((await answer(challenge)).ok, false)
  assert.equal(calls.length, 5)
})

test('roster: an early cleanup callback cannot discard a live verification; a real timeout is identified', async t => {
  const { sync, mock, calls, answer, service } = rosterSetup(t)
  const success = mock.record
  mock.record = needWidget
  const timers = []
  const schedule = globalThis.setTimeout
  t.mock.method(globalThis, 'setTimeout', (fn, ms, ...args) => {
    if (ms < 90000) return schedule(fn, ms, ...args)
    timers.push(fn)
    return { unref() {} }
  })
  const { challenge } = await sync()
  let now = challenge.expiresAt - 100000
  t.mock.method(Date, 'now', () => now)
  service.statusPayload()
  timers.shift()()
  mock.record = success
  assert.equal((await answer(challenge)).ok, true)
  mock.record = needWidget
  const fresh = await sync()
  now = fresh.challenge.expiresAt
  timers.at(-1)()
  assert.equal((await answer(fresh.challenge)).error.code, 'challenge-expired')
  assert.equal(calls.length, 8)
})

test('roster: fail closed on malformed widget, rejected proof or second challenge; no loop', async t => {
  const { sync, mock, calls, answer } = rosterSetup(t)
  mock.record = needWidget
  mock.create = () => jsonResponse({ retcode: 0, data: { gt: 'a', challenge: 'bad challenge' } })
  assert.equal((await sync()).error.code, 'widget-unavailable')
  delete mock.create
  mock.verify = () => jsonResponse({ retcode: 10306, data: { challenge: 'secret' } })
  const denied = await answer((await sync()).challenge)
  assert.equal(denied.error.code, 'verification-failed')
  assert.equal(denied.error.retcode, 10306)
  delete mock.verify
  assert.equal((await answer((await sync()).challenge)).error.code, 'verification')
  assert.equal(calls.length, 3 + 4 + 5)
})

test('roster: distinguish rejected, incomplete, and additional verification without leaking the response', async t => {
  const { sync, mock, calls, answer } = rosterSetup(t)
  mock.record = needWidget
  for (const [response, code] of [
    [() => jsonResponse({ retcode: 999999999, message: 'secret', data: { challenge: 'private' } }), 'verification-failed'],
    [() => jsonResponse({ retcode: 1034, data: {} }), 'verification-extra'],
    [() => jsonResponse({ retcode: 0, data: { challenge: 'private' } }, [['x-rpc-aigis', 'secret']]), 'verification-extra'],
    [() => new Response('secret', { status: 503 }), 'verification-http'],
    [() => new Response('secret', { status: 200 }), 'verification-response'],
    [() => jsonResponse({ retcode: 0, data: {} }), 'verification-ticket'],
    [() => jsonResponse({ retcode: 0, data: { challenge: 'private\r\n' } }), 'verification-ticket'],
    [() => jsonResponse({ retcode: 0, data: { success: false } }), 'verification-failed'],
  ]) {
    const { challenge } = await sync()
    mock.verify = response
    const before = calls.length
    const reply = await answer(challenge)
    assert.equal(reply.error.code, code)
    assert.equal(reply.error.retcode, undefined)
    assert.doesNotMatch(JSON.stringify(reply), /private|secret|user-validation|widget-id|test-login/)
    assert.equal(calls.length, before + 1)
  }
})

test('roster: report lost login during widget creation and verification without a retry', async t => {
  const { sync, mock, calls, answer } = rosterSetup(t)
  mock.record = needWidget
  mock.create = () => jsonResponse({ retcode: -100, message: 'secret' })
  assert.equal((await sync()).error.code, 'login')
  mock.verify = mock.create
  delete mock.create
  assert.equal((await answer((await sync()).challenge)).error.code, 'login')
  assert.equal(calls.length, 7)
})

test('roster: rely on explicit server acceptance, not whether the returned challenge string changed', async t => {
  const { sync, mock, calls, answer } = rosterSetup(t)
  const success = mock.record
  mock.record = needWidget
  mock.verify = () => jsonResponse({ retcode: 0, data: { success: false, challenge: 'not-accepted' } })
  assert.equal((await answer((await sync()).challenge)).error.code, 'verification-failed')
  assert.equal(calls.length, 4)
  const { challenge } = await sync()
  mock.verify = () => jsonResponse({ retcode: 0, data: { success: true, challenge: 'widget-id' } })
  mock.record = success
  assert.equal((await answer(challenge)).characters[0].name, avatar.name)
  assert.equal(calls.length, 9)
})

const equip = id => ({ base: { id, weapon_type: 1 }, skills: [
  { skill_type: 1, level: 6 }, { skill_type: 1, level: 8 }, { skill_type: 1, level: 13 }, { skill_type: 2, level: 1 }],
  weapon: { id: 321, name: '试作斩岩', level: 90, affix_level: 2, rarity: 4, icon, other: 'private' },
  relics: [{ pos: 2, set: { name: '角斗士' }, name: '羽毛', level: 20, rarity: 5,
    main_property: { property_type: 1, value: '311' }, sub_property_list: [{ property_type: 1, value: '5.8%' }] }] })
const detailRows = ids => jsonResponse({ retcode: 0, data: { list: ids.map(equip), property_map: { 1: { name: '攻击力' } } } })

const rosterFile = service => path.join(service.store.directory, 'roster-900000.json')
const rosterRows = ids => jsonResponse({ retcode: 0, data: { list: ids.map(id => ({ ...avatar, id })) } })

test('journal stats: numbered totals, localized labels and bonuses survive save, with no bonus key injection', async t => {
  const { service, sync, mock, details, finish, snapshots } = rosterSetup(t)
  mock.record = () => rosterRows([1])
  const list = await sync(), row = equip(1)
  row.base_properties = [{ property_type: 2000, base: '14,450', final: ' 32,680 ' },
    { property_type: '2001', base: 786, final: 1245 }, { property_type: 2002, base: '548', final: '612' }]
  row.extra_properties = [{ property_type: 28, final: '0' }, { property_type: 20, final: '78.2％' },
    { property_type: '22', final: '242.6%' }, { property_type: 23, final: '168.4 %' }]
  row.element_properties = [{ property_type: 42, final: '46.6%' }, { property_type: 30, final: '0%' },
    { property_type: 52, final: '15%' }, { property_type: 26, final: '0%' }, { property_type: 999999, final: '240' }]
  row.selected_properties = [{ name: 'CRIT Rate', final: '78.20%' }, { name: '护盾强效', final: '35%' }]
  mock.record = () => jsonResponse({ retcode: 0, data: { list: [row], property_map: { 2001: { name: 'ATK' }, 28: { filter_name: '元素精通' } } } })
  const batch = await details(list), panel = batch.details[0].panel
  assert.deepEqual(panel, { hp: 32680, baseHp: 14450, atk: 1245, baseAtk: 786, def: 612, baseDef: 548,
    em: 0, cr: 78.2, cd: 242.6, er: 168.4, level: null, constellation: null, element: null,
    bonuses: { Hydro: 46.6, physical: 0, HydroRes: 15, heal: 0, stamina: 240, shield: 35 } })
  assert.equal((await finish(batch)).unsaved, undefined)
  assert.deepEqual((await snapshots()).snapshots[0].details[0].panel, panel)
  const file = rosterFile(service), saved = JSON.parse(fs.readFileSync(file, 'utf8'))
  for (const bonuses of [{ Hydro: 20000 }, { healing: 1 }, [], { Hydro: '50%' }, { secret: 'temp' }, { stamina: -1 }]) {
    saved.snapshots[0].details[0].panel.bonuses = bonuses
    fs.writeFileSync(file, JSON.stringify(saved))
    assert.throws(() => service.rosterArchive.read('900000'), /invalid roster archive/)
  }
})

test('journal stats: never count equipment IDs, inconsistent names, units or duplicate conflicts as final stats', async t => {
  const { sync, mock, details } = rosterSetup(t)
  mock.record = () => rosterRows([1, 2])
  const list = await sync(), row = equip(1)
  row.base_properties = [{ property_type: 2, name: '生命值', final: '4780' }, { property_type: 5, name: '攻击力', final: '311' },
    { property_type: 2002, name: '生命值', final: '500' }, { property_type: 2000, final: '25,00' }]
  row.extra_properties = [{ property_type: 22, final: 0.5 }, { property_type: 20, final: '-95%' },
    { property_type: 23, final: '127%' }, { property_type: 28, final: '12%' }, { property_type: 42, final: '30%' }]
  row.selected_properties = [{ property_type: 42, final: '12%' }, { property_type: 23, final: '128%' }]
  mock.record = () => jsonResponse({ retcode: 0, data: { list: [row, { base: { id: 2 }, extra_properties: [{ name: 'Energy Recharge', final: '105%' }] }] } })
  const result = await details(list)
  assert.equal(result.ok, true)
  const panel = result.details[0].panel
  assert.equal(panel.cr, -95)
  for (const key of ['hp', 'atk', 'def', 'er', 'cd', 'em']) assert.equal(panel[key], null, key)
  assert.equal(panel.bonuses?.Hydro, undefined)
  assert.equal(result.details[1].panel.er, 105)
})

test('journal stats: panel-only refresh cannot erase previously synced gear and talents', async t => {
  const { sync, mock, details, finish, snapshots } = rosterSetup(t)
  const load = async row => {
    mock.record = () => rosterRows([1])
    const list = await sync()
    mock.record = () => jsonResponse({ retcode: 0, data: { list: [row] } })
    return finish(await details(list))
  }
  const stats = { base: { id: 1 }, extra_properties: [{ property_type: 23, final: '105%' }] }
  assert.equal((await load(stats)).snapshot.details[0].panel.er, 105)
  const saved = await load(equip(1)), partial = await load(stats)
  assert.equal(partial.retained, true)
  assert.deepEqual(partial.snapshot.details, saved.snapshot.details)
  assert.equal(partial.snapshot.previous, true)
  const empty = await load({ ...stats, relics: [] })
  assert.equal(empty.retained, true)
  assert.deepEqual((await snapshots()).snapshots[0].details, saved.snapshot.details)
  const unequipped = await load({ ...equip(1), relics: [] })
  assert.equal(unequipped.retained, false)
  assert.deepEqual(unequipped.snapshot.details[0].artifacts, [])
})

test('journal stats: reject flat/percent mismatches and conflicting artifact labels before scoring', async t => {
  const { sync, mock, details, finish, snapshots } = rosterSetup(t)
  mock.record = () => rosterRows([10000060])
  const list = await sync(), row = equip(10000060)
  const prop = (property_type, value, name) => ({ property_type, value, name })
  row.relics = [prop(6, '10'), prop(5, '10%'), prop(3, '10%', '防御力'), prop(9, '10%'), prop(20, '3.9%')]
    .map((last, i) => ({ pos: i + 1, rarity: 5, level: i === 0 ? 0 : 20, set: { name: '绝缘之旗印' },
      main_property: [prop(2, '4780'), prop(5, '311'), prop(3, '46.6%'), prop(42, '46.6%'), prop(22, '62.2%')][i],
      sub_property_list: [prop(28, '19'), prop(23, '5.2%'), prop(8, '16'), last] }))
  mock.record = () => jsonResponse({ retcode: 0, data: { list: [row], property_map: { 9: { name: '攻击力' } } } })
  const batch = await details(list), artifacts = batch.details[0].artifacts
  assert.deepEqual(artifacts.map(piece => piece.subs.at(-1)?.unverified), [true, true, true, true, undefined])
  assert.deepEqual(artifacts[0].subs[3], { name: '攻击力', value: '10', unverified: true })
  assert.deepEqual(artifacts[4].subs.at(-1), { name: '暴击率', value: '3.9%' })
  await finish(batch)
  assert.deepEqual((await snapshots()).snapshots[0].details[0].artifacts, artifacts)
})

test('journal stats: panel totals never become flat rolls; malformed substats stay missing after restore', async t => {
  const { service, sync, mock, details, finish, snapshots } = rosterSetup(t)
  mock.record = () => rosterRows([1])
  const list = await sync(), row = equip(1)
  row.relics = [2000, 2001, 2002].map((property_type, i) => ({ pos: i + 1, level: 0, rarity: 5,
    main_property: { property_type, name: ['生命值', '攻击力', '防御力'][i], final: ['717', '311', '10%'][i] },
    sub_property_list: [{ property_type: 23, value: '5.2%' }, { property_type: 22, value: '7%' },
      { property_type: 20, value: '3.5%' }, { property_type: 6, value: 'not-a-number' }] }))
  mock.record = () => jsonResponse({ retcode: 0, data: { list: [row], property_map: { 23: { filter_name: '充能效率' } } } })
  const batch = await details(list)
  for (const piece of batch.details[0].artifacts) {
    assert.equal(piece.main.unverified, true)
    assert.deepEqual(piece.subs[0], { name: '元素充能效率', value: '5.2%' })
    assert.equal(piece.subs[3], null)
  }
  assert.equal((await finish(batch)).unsaved, undefined)
  assert.deepEqual((await snapshots()).snapshots[0].details, batch.details)
  const file = rosterFile(service), saved = JSON.parse(fs.readFileSync(file, 'utf8'))
  saved.snapshots[0].details[0].artifacts[0].main.unverified = false
  fs.writeFileSync(file, JSON.stringify(saved))
  assert.throws(() => service.rosterArchive.read('900000'), /invalid roster archive/)
})

test('journal stats: Yelan + Aqua + Emblem basis is offline, same-batch and never persisted as actual stats', async t => {
  const { service, sync, mock, details, finish, snapshots } = rosterSetup(t)
  const id = 10000060
  const roster = level => jsonResponse({ retcode: 0, data: { list: [{ ...avatar, id, element: 'Hydro', level }] } })
  mock.record = () => roster(90)
  const list = await sync(), row = equip(id)
  row.base = { id, weapon_type: 12, element: 'Hydro', level: 90 }
  row.weapon = { id: 15508, name: '若水', level: 90, rarity: 5, affix_level: 1 }
  row.relics = [1, 2, 3, 4].map(pos => ({ pos, set: { name: '绝缘之旗印' }, main_property: { property_type: 42, value: '46.6%' } }))
  mock.record = () => jsonResponse({ retcode: 0, data: { list: [row] } })
  const result = await finish(await details(list)), view = result.snapshot.details[0]
  assert.equal(view.panel.hp, null)
  assert.equal(view.artifacts[3].main?.name, '水元素伤害加成')
  assert.ok(view.basis)
  const b = view.basis
  assert.deepEqual([Math.round(b.baseHp), Math.round(b.baseAtk), Math.round(b.baseDef)], [14450, 786, 548])
  assert.deepEqual([b.hp, b.cr, Math.round(b.cd * 10), b.er], [16, 24.2, 1382, 120])
  assert.deepEqual((await snapshots()).snapshots[0].details[0], view)
  assert.doesNotMatch(fs.readFileSync(rosterFile(service), 'utf8'), /"basis"|14450/)
  mock.record = () => roster(95)
  assert.deepEqual((await sync()).details[0].basis, b)
  const file = rosterFile(service), saved = JSON.parse(fs.readFileSync(file, 'utf8'))
  delete saved.snapshots[0].details[0].panel
  fs.writeFileSync(file, JSON.stringify(saved))
  const legacy = (await snapshots()).snapshots[0].details[0]
  assert.equal(legacy.basis, undefined, 'never borrow a later roster level for a same-batch estimate')
  assert.equal(legacy.panel, undefined)
  assert.ok(legacy.previewBasis?.baseHp > 14450, 'only a separate preview can use the updated level')
  assert.equal(legacy.previewBasis.element, 'Hydro')
  assert.deepEqual(JSON.parse(fs.readFileSync(file, 'utf8')), saved)
  assert.deepEqual((await sync()).details[0], legacy, 'list refresh and disk restore must show the same preview')
  saved.snapshots[0].previous = false
  fs.writeFileSync(file, JSON.stringify(saved))
  const current = (await snapshots()).snapshots[0].details[0]
  assert.equal(current.previewBasis, undefined)
  assert.deepEqual(current.basis, legacy.previewBasis)
})

test('journal stats: previous gear preview matches by ID and never assigns a later Traveler element', async () => {
  const { displayDetails } = await import('../lib/panel-basis.js')
  const id = '10000005', detail = { id, weapon: { name: '试作斩岩', level: 90, refinement: 1 }, artifacts: [] }
  const hero = { id, level: 90, element: 'Geo' }
  const view = (...characters) => displayDetails([detail], characters, true)[0]
  assert.equal(view({ ...hero, id: '10000007' }).previewBasis, undefined)
  assert.equal(view({ ...hero, level: null }).previewBasis, undefined)
  assert.equal(view(hero).previewBasis?.element, null)
  assert.equal(view(hero).basis, undefined)
  assert.equal(detail.previewBasis, undefined)
})

test('journal stats: stat curves honor ascension boundaries, high levels, unconditional effects and unknown weapons', async t => {
  const { sync, mock, details, finish } = rosterSetup(t)
  const syncAndReadBasis = async (id, level, weapon, type, set) => {
    mock.record = () => rosterRows([id])
    const list = await sync(), row = equip(id)
    row.base = { id, level, weapon_type: type }
    row.weapon = { name: weapon, level: 90, affix_level: 5 }
    row.relics = [1, 2].map(pos => ({ pos, set: { name: set } }))
    mock.record = () => jsonResponse({ retcode: 0, data: { list: [row] } })
    return (await finish(await details(list))).snapshot.details[0].basis
  }
  const capped = await syncAndReadBasis(10000060, 80, '若水', 12, '沉沦之心')
  assert.equal(capped?.beforeAscension, true)
  assert.deepEqual([Math.round(capped.baseHp), capped.hp, capped.Hydro], [12749, 32, 15])
  const max = await syncAndReadBasis(10000060, 100, '若水', 12, '千岩牢固')
  assert.deepEqual([Math.round(max.baseHp), Math.round(max.baseAtk), max.hp], [15477, 841, 52])
  const healer = await syncAndReadBasis(10000054, 90, '试作金珀', 10, '海染砗磲')
  assert.deepEqual([healer.cr, healer.heal, healer.Hydro], [-95, 40, 28.8])
  for (const weapon of ['未知武器', 'toString', '试作金珀']) assert.equal(await syncAndReadBasis(10000060, 90, weapon, 12, '绝缘之旗印'), undefined)
})

test('panel: preserve base, total, zero and same-batch context across a partial refresh and reject hidden fields', async t => {
  const { service, sync, mock, details, finish, snapshots } = rosterSetup(t)
  mock.record = () => rosterRows([1, 2])
  const list = await sync()
  const row = equip(1)
  Object.assign(row.base, { level: 90, element: 'Cryo', actived_constellation_num: 0 })
  row.base_properties = [{ property_type: 2001, base: '900', add: '1200', final: '2100', secret: 'private' },
    { name: '生命值上限', base: '11000', final: '18000' }, { name: '防御力', base: '600', final: '800' }]
  row.extra_properties = [{ name: '元素精通', final: '0' }, { name: '暴击率', final: '72.5%' },
    { name: '暴击伤害', final: '152.9%' }, { name: '元素充能效率', final: '123.4%' }]
  row.selected_properties = [{ name: '暴击率', final: '72.50%' }]
  mock.record = () => jsonResponse({ retcode: 0, data: { list: [row, equip(2)], property_map: { 1: { name: '攻击力' }, 2001: { name: '攻击力' } } } })
  const batch = await details(list)
  const panel = batch.details[0].panel
  assert.deepEqual(panel, { baseHp: 11000, hp: 18000, baseAtk: 900, atk: 2100, baseDef: 600, def: 800,
    em: 0, cr: 72.5, cd: 152.9, er: 123.4, level: 90, element: 'Cryo', constellation: 0 })
  assert.equal('panel' in batch.details[1], false)
  assert.equal((await finish(batch)).ok, true)
  mock.record = () => rosterRows([1, 2])
  const refreshed = await sync()
  mock.record = () => detailRows([1])
  assert.equal((await finish(await details(refreshed))).retained, true)
  assert.deepEqual((await snapshots()).snapshots[0].details, batch.details)
  const file = rosterFile(service), saved = JSON.parse(fs.readFileSync(file, 'utf8'))
  const stored = saved.snapshots[0].details[0]
  for (const fields of [{ cr: '50%' }, { er: -1 }, { element: 'Invalid' }, { secret: 'private' }]) {
    stored.panel = { ...panel, ...fields }
    fs.writeFileSync(file, JSON.stringify(saved))
    assert.throws(() => service.rosterArchive.read('900000'), /invalid roster archive/)
  }
})

test('panel: retain verified detail context for profile selection even if no totals were returned', async t => {
  const { sync, mock, details, finish, snapshots } = rosterSetup(t)
  mock.record = () => rosterRows([10000133])
  const list = await sync(), row = equip(10000133)
  Object.assign(row.base, { actived_constellation_num: 2, level: 90, element: 'Cryo' })
  mock.record = () => jsonResponse({ retcode: 0, data: { list: [row] } })
  const batch = await details(list)
  assert.equal(batch.details[0].panel?.constellation, 2)
  assert.equal(batch.details[0].panel.atk, null)
  assert.equal((await finish(batch)).ok, true)
  assert.deepEqual((await snapshots()).snapshots[0].details, batch.details)
})

test('panel: conflicting values, unknown units and malformed totals do not replace missing fields', async t => {
  const { sync, mock, details } = rosterSetup(t)
  mock.record = () => rosterRows([1])
  const list = await sync(), row = equip(1)
  row.base_properties = [{ name: '攻击力', add: '1000', final: '2100' }, { name: '生命值', base: '300%', final: '99e3' }]
  row.extra_properties = [{ name: '暴击率', final: '50' }, { name: '元素精通', final: '100' }, { name: '暴击伤害', final: '140%' }]
  row.element_properties = [{ name: '元素精通', final: '300' }, { name: '元素充能效率', final: '100%' }]
  row.selected_properties = [null, { name: '元素精通', final: '100' }]
  mock.record = () => jsonResponse({ retcode: 0, data: { list: [row] } })
  assert.deepEqual((await details(list)).details[0].panel, { baseAtk: null, atk: 2100, baseHp: null, hp: null, baseDef: null, def: null,
    cr: null, em: null, cd: 140, er: 100, level: null, element: null, constellation: null })
})

test('snapshots: logout cleans only owner temp files and continues after a removal fails', async t => {
  const { service, sync } = rosterSetup(t)
  await sync()
  const file = rosterFile(service)
  const suffix = '.01234567-89ab-4def-8123-456789abcdef.tmp'
  const tmp = file + suffix, blocked = file + suffix.replace('0123', 'abcd')
  const unrelated = [file.replace('900000', '9000001') + suffix, file + '.notes.tmp', tmp + '.bak']
  for (const name of [tmp, blocked, ...unrelated]) fs.writeFileSync(name, 'fixture')
  const remove = fs.rmSync
  const block = t.mock.method(fs, 'rmSync', (name, ...args) => {
    if (name === blocked) throw new Error('denied')
    return remove(name, ...args)
  })
  const reply = await signOut(service)
  block.mock.restore()
  assert.equal(fs.existsSync(tmp), false)
  assert.equal(fs.existsSync(file), false)
  assert.equal(reply.rosterWarning, true)
  assert.equal(service.state.auth, null)
  for (const name of [blocked, ...unrelated]) assert.equal(fs.existsSync(name), true)
})

test('snapshots: only confirmed empty bindings clear orphaned temporary snapshots', async t => {
  const { service, sync, mock } = rosterSetup(t)
  const tmp = rosterFile(service) + '.abcd1234-0123-4567-a123-001122334455.tmp'
  fs.writeFileSync(tmp, 'interrupted write')
  mock.roles = [{}]
  assert.equal((await sync()).ok, false)
  assert.equal(fs.existsSync(tmp), true)
  mock.roles = []
  assert.equal((await sync()).error.code, 'no-role')
  assert.equal(fs.existsSync(tmp), false)
})

test('snapshots: 8 MiB boundary counts UTF-8 bytes and preserves the prior file', async t => {
  const { service, sync } = rosterSetup(t)
  const { characters: [hero], profile } = await sync()
  const store = service.rosterArchive, owner = '900000', file = rosterFile(service)
  const profiles = Array.from({ length: 12 }, (_, i) => ({ ...profile, uid: String(100000001 + i) }))
  const snapshots = profiles.map(profile => ({ profile, syncedAt: 1, details: [], detailTime: null, previous: false,
    characters: Array.from({ length: 1024 }, (_, i) => ({ ...hero, id: String(i + 1), name: '甲'.repeat(80), icon })) }))
  const data = { version: 1, profiles, snapshots }
  let padding = 8388608 - Buffer.byteLength(JSON.stringify(data))
  for (const row of snapshots.flatMap(s => s.characters)) {
    const n = Math.min(440, padding)
    row.icon = icon.replace('.png', 'a'.repeat(n) + '.png')
    padding -= n
    if (!padding) break
  }
  assert.equal(padding, 0)
  store.write(owner, data)
  const exact = fs.readFileSync(file)
  assert.equal(exact.length, 8388608)
  assert.equal(store.read(owner).snapshots.length, 12)
  profiles[0] = { ...profile, nickname: profile.nickname + 'a' }
  assert.equal(Buffer.byteLength(JSON.stringify(data)), 8388609)
  assert.throws(() => store.write(owner, data), /oversize/)
  assert.ok(exact.equals(fs.readFileSync(file)))
  fs.appendFileSync(file, ' ')
  assert.throws(() => store.read(owner), /invalid archive file/)
})

test('snapshots: restart restores without network or reusable credentials', async t => {
  const { mock, calls, service, sync, details, finish, snapshots } = rosterSetup(t)
  assert.deepEqual((await snapshots()).snapshots, [])
  mock.roles = [{ ...sky, level: 58 }]
  const ids = Array.from({ length: 21 }, (_, i) => i + 1)
  mock.record = () => rosterRows(ids)
  const list = await sync()
  mock.record = () => detailRows(ids.slice(0, 20))
  const first = await details(list)
  assert.equal((await finish(first)).ok, false)
  mock.record = () => detailRows([21])
  const last = await details(first)
  assert.equal((await finish(last)).ok, true)
  assert.equal((await finish(last)).ok, false)
  const file = rosterFile(service), text = fs.readFileSync(file, 'utf8')
  assert.doesNotMatch(text, /private|test-login|must-not-send|rosterId|cursor|challenge|accountRevision|cookies/)
  assert.doesNotMatch(JSON.stringify(service.statusPayload()), /试作斩岩|神里绫华/)
  if (process.platform !== 'win32') assert.equal(fs.statSync(file).mode & 0o777, 0o600)
  // An unnamed legacy login triggers an unrelated account-card lookup on boot.
  service.store.setAuth({ ...service.state.auth, accountName: 'Offline fixture' })
  const before = calls.length
  service.dispose()
  t.mock.method(Date, 'now', () => list.syncedAt + 1800001)
  const ctx = createCtx(), again = new MysService(ctx, { enabled: false })
  t.after(() => again.dispose())
  const query = genshinPost(ctx, again)
  const result = await query('snapshots', { action: 'read' })
  assert.equal(result.accountRevision, again.accountRevision)
  const restored = result.snapshots[0]
  assert.deepEqual(restored.characters, list.characters)
  assert.equal(restored.profile.level, 58)
  assert.equal(restored.syncedAt, list.syncedAt)
  assert.equal(restored.detailTime, last.syncedAt)
  assert.equal(restored.details.length, 21)
  assert.deepEqual(restored.details[20], last.details[0])
  assert.equal(restored.cursor, undefined)
  assert.equal((await query('details', { rosterId: list.rosterId, cursor: last.cursor })).ok, false)
  assert.equal((await query('wishes', archive(list.rosterId))).ok, false)
  assert.equal(calls.length, before)
})

test('snapshots: stopped or partial update retains prior details and manual refresh filters old equipment', async t => {
  const { mock, sync, details, finish, snapshots } = rosterSetup(t)
  const read = async () => (await snapshots()).snapshots[0]
  mock.record = () => rosterRows([1, 2])
  const list = await sync()
  mock.record = () => detailRows([1, 2])
  const last = await details(list)
  assert.equal((await finish(last)).ok, true)
  const prior = await read()
  mock.record = () => detailRows([1])
  const stopped = await details(last)
  assert.deepEqual((await read()).details, prior.details)
  const partial = await details(stopped)
  assert.equal((await finish(stopped)).ok, false)
  assert.equal((await finish(partial)).retained, true)
  assert.deepEqual((await read()).details, prior.details)
  mock.record = () => { throw new Error('offline') }
  assert.equal((await details(partial)).ok, false)
  assert.deepEqual(await read(), prior)
  mock.record = () => rosterRows([2, 3])
  await sync()
  const current = await read()
  assert.deepEqual(current.details, [prior.details[1]])
  assert.equal(current.detailTime, prior.detailTime)
  assert.equal(current.previous, true)
})

test('snapshots: isolation by owner and server, confirmed unbinding, stale requests and logout', async t => {
  const { mock, sync, snapshots, service } = rosterSetup(t)
  const auth = service.state.auth
  mock.roles = [sky, tree]
  await sync({ uid: sky.game_uid, region: sky.region })
  mock.record = () => rosterRows([3])
  await sync({ uid: tree.game_uid, region: tree.region })
  const records = async () => (await snapshots()).snapshots.map(s => [s.profile.uid, s.characters[0].id])
  assert.deepEqual(await records(), [[tree.game_uid, '3'], [sky.game_uid, String(avatar.id)]])
  assert.equal((await snapshots({ uid: tree.game_uid })).ok, false)
  service.store.setAuth({ ...auth, aid: '800000' })
  assert.deepEqual(await records(), [])
  service.store.setAuth(auth)
  mock.roles = [sky]
  const missing = await sync({ uid: tree.game_uid, region: tree.region })
  assert.equal(missing.error.code, 'unbound')
  assert.deepEqual(missing.error.bound, [{ uid: sky.game_uid, region: sky.region }])
  assert.deepEqual(await records(), [[sky.game_uid, String(avatar.id)]])
  const accountRevision = service.accountRevision
  await signOut(service)
  assert.equal(fs.existsSync(rosterFile(service)), false)
  assert.equal((await snapshots({ accountRevision })).error.code, 'account-changed')
})

test('snapshots: live results survive storage faults without extending authorization or writing a mismatched list', async t => {
  const { service, mock, sync, post, details, finish, snapshots } = rosterSetup(t)
  const original = await sync()
  const before = await snapshots()
  mock.record = () => rosterRows([7])
  const rename = t.mock.method(fs, 'renameSync', () => { throw new Error('disk full') })
  const list = await sync()
  rename.mock.restore()
  assert.equal(list.unsaved, true)
  assert.equal(list.characters[0].id, '7')
  assert.equal((await post('wishes', archive(original.rosterId))).ok, false)
  const preview = await post('wishes', archive(list.rosterId))
  assert.equal(preview.ok, true)
  assert.equal((await post('wishes', { action: 'import', rosterId: list.rosterId, previewId: preview.previewId })).ok, true)
  mock.record = () => detailRows([7])
  const last = await details(list), current = await finish(last)
  assert.equal(current.unsaved, true)
  assert.equal(current.snapshot.details[0].id, '7')
  assert.equal((await finish(last)).ok, false)
  mock.record = () => detailRows([])
  const partial = await finish(await details(last))
  assert.equal(partial.retained, true)
  assert.equal(partial.unsaved, true)
  assert.deepEqual(partial.snapshot, current.snapshot)
  assert.deepEqual(await snapshots(), before)
  t.mock.method(Date, 'now', () => list.syncedAt + 1800000)
  assert.equal((await post('wishes', archive(list.rosterId))).error.code, 'roster-stale')
  assert.equal(service.statusPayload().login.state, 'active')
})

test('snapshots: archive failure is isolated from check-in, wishes and logout', async t => {
  const { service, sync, snapshots, mock, post } = rosterSetup(t)
  const list = await sync(), file = rosterFile(service)
  const { previewId } = await post('wishes', archive(list.rosterId))
  await post('wishes', { action: 'import', rosterId: list.rosterId, previewId })
  const rename = t.mock.method(fs, 'renameSync', () => { throw new Error('secret path') })
  mock.record = () => rosterRows([7])
  const live = await sync()
  rename.mock.restore()
  assert.equal(live.unsaved, true)
  assert.doesNotMatch(JSON.stringify(live), /secret path/)
  assert.deepEqual((await snapshots()).snapshots[0].characters, list.characters)
  const bad = JSON.parse(fs.readFileSync(file, 'utf8'))
  bad.snapshots[0].characters[0].icon = 'https://invalid.example/private.png'
  fs.writeFileSync(file, JSON.stringify(bad))
  assert.equal((await snapshots()).error.code, 'roster-storage')
  const corrupt = await sync()
  assert.equal(corrupt.unsaved, true)
  assert.equal((await post('wishes', archive(corrupt.rosterId))).ok, true)
  assert.equal(fs.readFileSync(file, 'utf8'), JSON.stringify(bad))
  assert.equal(service.statusPayload().login.state, 'active')
  const remove = fs.rmSync
  const block = t.mock.method(fs, 'rmSync', (name, ...args) => { if (name === file) throw new Error('denied'); return remove(name, ...args) })
  const result = await signOut(service)
  block.mock.restore()
  assert.equal(result.rosterWarning, true)
  assert.equal(service.state.auth, null)
  assert.equal(fs.existsSync(path.join(service.store.directory, 'wishes-900000.json')), false)
})

test('snapshots: failed pruning does not silently claim the removed server was cleared', async t => {
  const { service, sync, mock } = rosterSetup(t)
  await sync()
  mock.roles = [tree]
  const rename = t.mock.method(fs, 'renameSync', () => { throw new Error('disk full') })
  const result = await sync({ uid: sky.game_uid, region: sky.region })
  rename.mock.restore()
  assert.equal(result.error.code, 'roster-storage')
  assert.deepEqual(result.error.bound, [{ uid: tree.game_uid, region: tree.region }])
  assert.equal(fs.existsSync(rosterFile(service)), true)
})

test('snapshots: losing the disk list during a live update never overwrites the replacement archive', async t => {
  const { service, sync, mock, details, finish } = rosterSetup(t)
  const list = await sync()
  mock.record = () => detailRows([avatar.id])
  const last = await details(list)
  const file = rosterFile(service)
  const replacement = JSON.stringify({ version: 1, profiles: [], snapshots: [] })
  fs.writeFileSync(file, replacement)
  const live = await finish(last)
  assert.equal(live.unsaved, true)
  assert.deepEqual(live.snapshot.details, last.details)
  assert.equal(fs.readFileSync(file, 'utf8'), replacement)
  assert.equal((await finish(last)).error.code, 'roster-stale')
})

test('snapshots: retained gear is marked memory-only after its archive disappears', async t => {
  const { service, sync, mock, details, finish } = rosterSetup(t)
  const list = await sync()
  mock.record = () => detailRows([avatar.id])
  const first = await details(list)
  const saved = await finish(first)
  assert.equal(saved.unsaved, undefined)
  fs.writeFileSync(rosterFile(service), JSON.stringify({ version: 1, profiles: [], snapshots: [] }))
  mock.record = () => detailRows([])
  const partial = await finish(await details(first))
  assert.equal(partial.retained, true)
  assert.equal(partial.unsaved, true)
  assert.deepEqual(partial.snapshot, saved.snapshot)
})

test('snapshots: same timestamp is not proof of the same character list', async t => {
  const { service, sync, mock, details, finish } = rosterSetup(t)
  const list = await sync()
  mock.record = () => detailRows([avatar.id])
  const last = await details(list)
  const file = rosterFile(service), disk = JSON.parse(fs.readFileSync(file, 'utf8'))
  disk.snapshots[0].characters[0].id = '42'
  fs.writeFileSync(file, JSON.stringify(disk))
  const live = await finish(last)
  assert.equal(live.unsaved, true)
  assert.deepEqual(live.snapshot.details, last.details)
  assert.equal(fs.readFileSync(file, 'utf8'), JSON.stringify(disk))
})

test('snapshots: failed final write, stale confirmation and changed login cannot replace saved gear', async t => {
  const { service, sync, snapshots, mock, details, finish } = rosterSetup(t)
  const list = await sync()
  mock.record = () => detailRows([avatar.id])
  const first = await details(list)
  assert.equal((await finish(first)).retained, false)
  const previous = await snapshots()
  mock.record = () => jsonResponse({ retcode: 0, data: { list: [{ ...equip(avatar.id), weapon: { name: '新装备' } }] } })
  const next = await details(first)
  const rename = t.mock.method(fs, 'renameSync', () => { throw new Error('disk full') })
  const memory = await finish(next)
  rename.mock.restore()
  assert.equal(memory.unsaved, true)
  assert.equal(memory.snapshot.details[0].weapon.name, '新装备')
  assert.equal((await finish(next)).error.code, 'roster-stale')
  assert.deepEqual(await snapshots(), previous)
  const last = await details(next)
  const args = { action: 'finish', rosterId: last.rosterId, cursor: last.cursor }
  assert.equal((await snapshots({ ...args, details: [] })).error.code, 'bad-request')
  const auth = service.state.auth
  service.store.setAuth({ ...auth, aid: '800000' })
  assert.equal((await finish(last)).error.code, 'roster-stale')
  service.store.setAuth(auth)
  assert.deepEqual(await snapshots(), previous)
  assert.equal((await finish(last)).ok, false)
})

test('snapshots: verified list and details save only normalized results, not the widget or proof', async t => {
  const { mock, sync, answer, details, finish, service, snapshots } = rosterSetup(t)
  mock.record = needWidget
  const prompt = await sync()
  mock.record = () => rosterRows([9])
  const list = await answer(prompt.challenge)
  mock.record = needWidget
  const batch = await details(list)
  mock.record = () => detailRows([9])
  const result = await answer(batch.challenge)
  assert.equal((await finish(result)).ok, true)
  assert.equal((await snapshots()).snapshots[0].details[0].id, '9')
  assert.doesNotMatch(fs.readFileSync(rosterFile(service), 'utf8'), /server-only|widget-id|user-validation|user-code|challenge/)
})

test('details: normal, skill and burst survive passive entries and snapshot reload', async t => {
  const { sync, mock, details, finish, snapshots } = rosterSetup(t)
  mock.record = () => rosterRows([10000003, 10000004, 10000005])
  const list = await sync()
  mock.record = () => jsonResponse({ retcode: 0, data: { list: [equip(10000003),
    { ...equip(10000004), skills: [{ skill_type: '1', level: '1' }, { skill_type: 2, level: 1 },
      { skill_type: 1, level: 0 }, { skill_type: 1, level: 10 }] },
    { ...equip(10000005), skills: [{ skill_type: 2, level: 1 }] }] } })
  const batch = await details(list)
  const expected = [[6, 8, 13], [1, null, 10], [null, null, null]]
  assert.deepEqual(batch.details.map(d => d.talents), expected)
  assert.equal((await finish(batch)).ok, true)
  assert.deepEqual((await snapshots()).snapshots[0].details.map(d => d.talents), expected)
})

test('details: alternate sprints never take the burst slot for Ayaka and Mona', async t => {
  const { sync, mock, details } = rosterSetup(t)
  mock.record = () => rosterRows([10000002, 10000041])
  const list = await sync()
  const active = (skill_id, level) => ({ skill_type: 1, skill_id, level })
  mock.record = () => jsonResponse({ retcode: 0, data: { list: [
    { ...equip(10000002), skills: [active(10024, 9), active(10018, 10), active(99999, 1), active(10019, 13)] },
    { ...equip(10000041), skills: [active(10411, 1), active(10412, 7), active(10413, 1), active('10415', 8)] },
  ] } })
  assert.deepEqual((await details(list)).details.map(d => d.talents), [[9, 10, 13], [1, 7, 8]])
})

test('details: bounded batches are bound to the roster and cannot be replayed or redirected', async t => {
  const { calls, sync, mock, details, post, service } = rosterSetup(t)
  const ids = Array.from({ length: 21 }, (_, i) => i + 1)
  mock.record = () => jsonResponse({ retcode: 0, data: { list: ids.map(id => ({ ...avatar, id })) } })
  const before = structuredClone(service.state), list = await sync()
  assert.ok(list.rosterId && list.cursor)
  assert.equal(calls.length, 2)
  assert.equal((await post('details', { rosterId: list.rosterId, cursor: list.cursor, character_ids: [45] })).ok, false)
  mock.record = () => detailRows(ids.slice(0, 20))
  const first = await details(list)
  assert.equal(first.details.length, 20)
  assert.match(calls[2].url, /character\/detail$/)
  assert.deepEqual(JSON.parse(calls[2].body), { role_id: 100000001, server: 'cn_gf01', character_ids: ids.slice(0, 20) })
  assert.deepEqual(first.details[0].talents, [6, 8, 13])
  assert.equal(first.details[0].weapon.refinement, 2)
  assert.equal(first.details[0].artifacts[0].main.value, '311')
  assert.deepEqual(first.details[0].artifacts[0].subs, [{ name: '攻击力', value: '5.8%' }])
  assert.doesNotMatch(JSON.stringify(first), /private|test-login/)
  assert.equal((await details(list)).ok, false)
  assert.equal(first.done, false)
  assert.equal(first.covered, 20)
  assert.equal(first.total, 21)
  mock.record = () => detailRows([21])
  const last = await details(first)
  assert.equal(last.done, true)
  assert.equal(last.covered, 21)
  assert.deepEqual(JSON.parse(calls[3].body).character_ids, [21])
  assert.equal(calls.length, 4)
  assert.deepEqual(service.state, before)
  t.mock.method(Date, 'now', () => list.syncedAt + 1800001)
  assert.equal((await details(last)).error.code, 'roster-stale')
})

test('details: empty, partial, duplicate, unknown and replaced roster data are not full coverage', async t => {
  const { calls, sync, mock, details } = rosterSetup(t)
  mock.record = () => jsonResponse({ retcode: 0, data: { list: [] } })
  const empty = await sync()
  assert.equal(empty.cursor, null)
  assert.equal((await details(empty)).ok, false)
  mock.record = () => jsonResponse({ retcode: 0, data: { list: Array.from({ length: 20 }, (_, i) => ({ ...avatar, id: i + 1 })) } })
  const one = await sync(), two = await sync()
  assert.equal((await details(one)).error.code, 'roster-stale')
  assert.equal(calls.length, 6)
  for (const ids of [[2, 2], [44]]) {
    mock.record = () => detailRows(ids)
    assert.equal((await details(two)).error.code, 'invalid')
  }
  mock.record = () => detailRows([1])
  const result = await details(two)
  assert.equal(result.details.length, 1)
  assert.equal(result.done, true)
  assert.equal(result.partial, true)
  assert.equal(result.covered, 1)
})

test('details: manual verification resumes just the interrupted detail batch, not the roster', async t => {
  const { calls, sync, mock, details, answer } = rosterSetup(t)
  const roster = await sync()
  mock.record = needWidget
  const prompt = await details(roster)
  assert.equal(prompt.challenge.version, 'gt3')
  assert.equal(prompt.ids, undefined)
  assert.equal((await details(roster)).ok, false)
  mock.record = () => detailRows([avatar.id])
  const result = await answer(prompt.challenge)
  assert.equal(result.details.length, 1)
  assert.equal(calls[3].headers['x-rpc-challenge_path'], calls[1].url)
  assert.equal(calls[4].headers['x-rpc-challenge_path'], calls[1].url)
  assert.equal(calls[5].url, calls[2].url)
  assert.equal(calls[5].body, calls[2].body)
  assert.equal(calls[5].headers['x-rpc-challenge'], 'server-only')
  assert.equal((await answer(prompt.challenge)).ok, false)
  assert.equal(calls.length, 6)
})

test('details: logout discards a late batch', async t => {
  const { sync, mock, details, service } = rosterSetup(t)
  const roster = await sync(), entered = Promise.withResolvers(), reply = Promise.withResolvers()
  mock.record = () => { entered.resolve(); return reply.promise }
  const read = details(roster)
  await entered.promise
  await signOut(service)
  reply.resolve(detailRows([avatar.id]))
  assert.equal((await read).error.code, 'account-changed')
})

test('roster: solving a challenge after the window closes does not consume an attempt', async t => {
  const { sync, mock, calls, answer, service } = rosterSetup(t)
  const advance = dueSchedule(t, service, 'genshin')
  const success = mock.record
  mock.record = needWidget
  const { challenge } = await sync()
  mock.record = success
  mock.roles = []
  const fired = service.scheduler.fire()
  const { pending, wait } = await pauseRequest(mock, 'verify', () => answer(challenge))
  advance(65_000)
  wait.resolve(recordReply({ challenge: 'server-only' }))
  assert.equal((await pending).ok, true)
  await fired
  assert.equal(service.state.runtime.scheduleLastAttemptDate, null)
  assert.equal(calls.length, 5)
  assert.equal(service.scheduler.getPlan().reason, 'passed')
  assert.equal(service.scheduler.getPlan().date, '2026-11-19')
})

for (const action of ['solve', 'cancel', 'expire']) {
  test(`roster: a due timer waits through the manual challenge until ${action}`, async t => {
    const { sync, mock, calls, answer, service, snapshots } = rosterSetup(t)
    const advance = dueSchedule(t, service, 'genshin')
    const success = mock.record
    advance(-115_000)
    mock.record = needWidget
    const { challenge } = await sync()
    advance(115_000)
    mock.record = success
    mock.roles = []
    const fired = service.scheduler.fire()
    assert.equal((await snapshots()).ok, true)
    assert.equal(service.state.runtime.scheduleLastAttemptDate, null)
    assert.equal(service.scheduler.timer, null)
    if (action === 'solve') {
      const { pending, wait } = await pauseRequest(mock, 'verify', () => answer(challenge))
      assert.equal(service.state.runtime.scheduleLastAttemptDate, null)
      assert.equal(calls.length, 4)
      wait.resolve(recordReply({ challenge: 'server-only' }))
      assert.equal((await pending).ok, true)
    } else if (action === 'cancel') {
      assert.equal((await answer(challenge, { action })).cancelled, true)
    } else {
      advance(5000)
      assert.equal((await answer(challenge)).error.code, 'challenge-expired')
    }
    await fired
    await service.runPromise
    assert.equal(calls.length, action === 'solve' ? 6 : 4)
    assert.equal(service.state.runtime.scheduleLastAttemptDate, '2026-11-18')
    assert.equal(service.scheduler.getPlan().date, '2026-11-19')
  })
}

test('roster: a check-in starting during the manual step does not drop a user answer', async t => {
  const { sync, mock, calls, answer, service } = rosterSetup(t)
  const success = mock.record
  mock.record = needWidget
  const { challenge } = await sync()
  mock.record = success
  const checkin = service.runPromise = Promise.resolve()
  assert.equal((await sync()).error.code, 'busy')
  const resumed = await answer(challenge)
  assert.equal(resumed.ok, true)
  assert.equal(resumed.characters[0].name, avatar.name)
  assert.equal(service.runPromise, checkin)
  assert.equal(calls.length, 5)
})

test('roster: logout during verification cancels resumption and blocks duplicate submissions', async t => {
  const { sync, mock, calls, answer, service } = rosterSetup(t)
  const entered = Promise.withResolvers(), wait = Promise.withResolvers()
  mock.record = needWidget
  mock.verify = () => { entered.resolve(); return wait.promise }
  const { challenge } = await sync()
  assert.ok(challenge)
  const pending = answer(challenge)
  await entered.promise
  assert.equal((await answer(challenge)).ok, false)
  await signOut(service)
  wait.resolve(jsonResponse({ retcode: 0, data: { challenge: 'server-only' } }))
  assert.equal((await pending).error.code, 'account-changed')
  assert.equal(calls.length, 4)
})

test('roster: failures are not empty results, never retry or relay upstream details', async t => {
  const { sync, calls, mock } = rosterSetup(t)
  for (const [code, data, reason] of [[-999, null, 'verification'], [-100, null, 'login'], [10102, null, 'private'],
    [0, { list: [], is_risk: true }, 'verification'], [0, {}, 'invalid'], [0, { list: [{}] }, 'invalid']]) {
    mock.record = () => jsonResponse({ retcode: code, data, message: 'secret' })
    const result = await sync()
    assert.equal(result.error.code, reason)
    assert.doesNotMatch(JSON.stringify(result), /secret/)
  }
  mock.record = () => { throw new Error('secret') }
  assert.equal((await sync()).error.code, 'network')
  mock.record = () => jsonResponse({ retcode: 0, data: { avatars: [] } })
  assert.deepEqual((await sync()).characters, [])
  assert.equal(calls.length, 16)
})

test('roster: reject malformed, stale, overlapping and signed-out requests, discard late replies', async t => {
  const { service, calls, sync, mock } = rosterSetup(t)
  assert.equal((await sync({ uid: sky.game_uid })).error.code, 'bad-request')
  assert.equal((await sync({ url: 'https://example.org' })).error.code, 'bad-request')
  assert.equal((await sync({ accountRevision: '10000000-0000-4000-8000-000000000001' })).error.code, 'account-changed')
  assert.equal(calls.length, 0)
  const entered = Promise.withResolvers(), wait = Promise.withResolvers()
  mock.record = () => { entered.resolve(); return wait.promise }
  const pending = sync()
  await entered.promise
  assert.equal((await sync()).error.code, 'busy')
  await signOut(service)
  wait.resolve(jsonResponse({ retcode: 0, data: { avatars: [avatar] } }))
  const reply = await pending
  assert.equal(reply.error.code, 'account-changed')
  assert.equal(reply.characters, undefined)
  assert.equal((await sync()).error.code, 'login')
  assert.equal(calls.length, 2)
})

const wishTarget = { uid: sky.game_uid, region: sky.region }
const draw = { id: '9999999999999999998', item_id: '10000002', gacha_type: '400', uigf_gacha_type: '301', time: '2025-12-31 20:42:13', name: '神里绫华', rank_type: '5', extra: 'discard-secret' }
const archive = (rosterId, list = [draw]) => ({ action: 'preview', rosterId, version: 'v4.2', entry: { uid: sky.game_uid, timezone: 0, list } })
test('snapshots: an unexpired wish preview cannot extend roster authorization beyond 30 minutes', async t => {
  const { sync, post, snapshots } = rosterSetup(t)
  const { rosterId, syncedAt } = await sync()
  let now = syncedAt + 29 * 60000
  t.mock.method(Date, 'now', () => now)
  const preview = await post('wishes', archive(rosterId))
  assert.equal(preview.ok, true)
  now += 60001
  assert.equal((await post('wishes', { action: 'import', rosterId, previewId: preview.previewId })).ok, false)
  assert.deepEqual((await post('wishes', { action: 'list' })).profiles, [])
  assert.equal((await snapshots()).snapshots[0].syncedAt, syncedAt)
})

test('wishes: preview, confirm once, merge conflicts safely, isolate owners and preserve the archive after restart', async t => {
  const { sync, post, calls, service } = rosterSetup(t)
  const { rosterId } = await sync()
  const second = { ...draw, id: '9999999999999999999', rank_type: '4', gacha_type: '301' }
  const third = { ...draw, id: '13', rank_type: undefined, name: undefined, gacha_type: '302', uigf_gacha_type: '302' }
  const preview = await post('wishes', archive(rosterId, [draw, second, draw, third]))
  assert.deepEqual(preview.counts, { added: 3, duplicates: 1, conflicts: 0 })
  assert.deepEqual((await post('wishes', { action: 'list' })).profiles, [])
  const save = { action: 'import', rosterId, previewId: preview.previewId }
  assert.equal((await post('wishes', save)).ok, true)
  assert.equal((await post('wishes', save)).ok, false)
  const changed = await post('wishes', archive(rosterId, [{ ...draw, name: '不应覆盖' }, second]))
  assert.deepEqual(changed.counts, { added: 0, duplicates: 1, conflicts: 1 })
  const read = { action: 'read', ...wishTarget }
  const view = await post('wishes', read)
  assert.equal(view.rows[0].id, second.id)
  assert.equal(view.rows[1].name, draw.name)
  assert.equal(view.rows[0].time, '2026-01-01 04:42:13')
  assert.deepEqual(view.stats.pools, { 301: 2, 302: 1 })
  assert.equal(view.stats.unknown, 1)
  assert.equal(view.stats.latest.id, draw.id)
  assert.equal((await post('wishes', { ...read, pool: '301', star: '4' })).rows.length, 1)
  assert.doesNotMatch(JSON.stringify([view, preview]), /discard-secret|test-login/)
  assert.doesNotMatch(JSON.stringify([service.state, service.statusPayload()]), /9999999999999999998|神里绫华/)
  const auth = service.state.auth
  service.store.setAuth({ ...auth, aid: '800000' })
  assert.deepEqual((await post('wishes', { action: 'list' })).profiles, [])
  assert.equal((await post('wishes', read)).rows.length, 0)
  service.store.setAuth(auth)
  assert.equal(calls.length, 2)
  service.dispose()
  const ctx = createCtx(), again = new MysService(ctx, { enabled: false })
  t.after(() => again.dispose())
  const url = '/api/mys/genshin/wishes'
  const query = async () => (await ctx.routes.get(url).fetch(new Request('http://x' + url, { method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ ...read, accountRevision: again.accountRevision }) }))).json()
  assert.equal((await query()).stats.total, 3)
  assert.equal((await signOut(again, service.accountRevision)).error.code, 'account-changed')
  assert.equal((await again.routeLogout(new Request('http://x'))).ok, false)
  assert.equal((await query()).stats.total, 3)
  await signOut(again)
  again.store.setAuth(auth)
  assert.equal((await query()).stats.total, 0)
})

test('wishes: reject stale, mismatched, invalid and oversize data; never lose old rows on failed writes', async t => {
  const { sync, post, service } = rosterSetup(t)
  const { rosterId } = await sync()
  const a = archive(rosterId)
  for (const bad of [{ ...a, entry: { ...a.entry, uid: tree.game_uid } }, { ...a, version: 'v3.0' }, { ...a, rosterId: 'other' },
    archive(rosterId, [{ ...draw, id: 1 }]), archive(rosterId, [{ ...draw, time: '2025-02-29 15:07:06' }]),
    { ...a, padding: 'x'.repeat(11 * 1024 * 1024) }]) assert.equal((await post('wishes', bad)).ok, false)
  const approve = async data => post('wishes', { action: 'import', rosterId, previewId: (await post('wishes', data)).previewId })
  assert.equal((await approve(a)).ok, true)
  const rename = t.mock.method(fs, 'renameSync', () => { throw new Error('secret path') })
  const rejected = await approve(archive(rosterId, [{ ...draw, id: '42' }]))
  rename.mock.restore()
  assert.equal(rejected.error.code, 'wish-storage')
  assert.doesNotMatch(JSON.stringify(rejected), /secret path/)
  const read = () => post('wishes', { action: 'read', ...wishTarget })
  assert.equal((await read()).stats.total, 1)
  assert.equal((await post('wishes', { action: 'clear', ...wishTarget })).ok, true)
  assert.equal((await read()).stats.total, 0)
  assert.equal(service.state.auth.aid, '900000')
})

test('wishes: a normalized timestamp must be readable, file is private, and cleanup failure cannot block logout', async t => {
  const { sync, post, service } = rosterSetup(t)
  const { rosterId } = await sync()
  const rollover = archive(rosterId, [{ ...draw, time: '2099-12-31 22:00:00' }])
  assert.equal((await post('wishes', rollover)).ok, false)
  const { previewId } = await post('wishes', archive(rosterId))
  assert.equal((await post('wishes', { action: 'import', rosterId, previewId })).ok, true)
  const file = path.join(service.store.directory, 'wishes-900000.json')
  if (process.platform !== 'win32') {
    assert.equal(fs.statSync(file).mode & 0o777, 0o600)
    assert.equal(fs.statSync(service.store.directory).mode & 0o777, 0o700)
  }
  const rm = t.mock.method(fs, 'rmSync', () => { throw new Error('private path') })
  const result = await signOut(service)
  rm.mock.restore()
  assert.equal(result.ok, true)
  assert.equal(result.wishesWarning, true)
  assert.equal(service.state.auth, null)
  assert.doesNotMatch(JSON.stringify(result), /private path/)
})

test('theme pages: wish intervals use complete grouped pools before pagination or star filtering, and stop at unknown stars', async t => {
  const { sync, post, calls } = rosterSetup(t)
  const { rosterId } = await sync()
  const read = options => post('wishes', { action: 'read', ...wishTarget, ...options })
  assert.deepEqual((await read()).fiveIntervals, [])
  const row = (id, type, rank_type) => ({ ...draw, id: String(id), gacha_type: type, uigf_gacha_type: type === '400' ? '301' : type, rank_type })
  const { previewId } = await post('wishes', archive(rosterId, [
    row(48, '301', '5'), row(47, '302', '5'), row(46, '400', '3'), row(45, '302'), row(44, '400', '5'),
    row(43, '302', '5'), row(42, '302', '5'), row(41, '200', '5'),
    ...Array.from({ length: 26 }, (_, i) => row(40 - i, '200', '4')), row(14, '200', '5')
  ]))
  assert.equal((await post('wishes', { action: 'import', rosterId, previewId })).ok, true)
  const view = await read({ pool: '301', star: '3' })
  assert.deepEqual(view.rows.map(r => r.id), ['46'])
  assert.deepEqual(view.fiveIntervals.map(x => x.draws), [2, null])
  assert.deepEqual((await read({ pool: '302' })).fiveIntervals.map(x => x.draws), [null, 1, null])
  const second = await read({ page: 1 })
  assert.equal(second.page, 1)
  assert.deepEqual(second.fiveIntervals.map(x => [x.row.id, x.pool, x.draws]), [
    ['48', '301', 2], ['47', '302', null], ['44', '301', null], ['43', '302', 1], ['42', '302', null], ['41', '200', 27]
  ])
  assert.equal(calls.length, 2)
})

test('wishes: supported v4 files paginate without rounding record IDs or leaking other regions', async t => {
  const { sync, post } = rosterSetup(t)
  const { rosterId } = await sync()
  for (const version of ['v4.0', 'v4.1', 'v4.2']) {
    const data = { ...archive(rosterId, Array.from({ length: 26 }, (_, n) => ({ ...draw, id: String(n + 1) }))), version }
    const preview = await post('wishes', data)
    assert.equal(preview.ok, true)
    if (preview.counts.added) assert.equal((await post('wishes', { action: 'import', rosterId, previewId: preview.previewId })).ok, true)
  }
  assert.equal((await post('wishes', { action: 'read', ...wishTarget, page: 1 })).rows[0].id, '1')
  assert.equal((await post('wishes', { action: 'read', ...wishTarget, region: tree.region })).stats.total, 0)
})

test('appearance: owner POST and live status stay independent of check-in and account state', async t => {
  freshHome()
  const ctx = createCtx()
  let current = { theme: 'starlight', community: { enabled: true } }
  const editor = { async edit(entry, change) { current = change(current, {}) } }
  ctx.get = key => key === 'configEditor' ? editor : undefined
  ctx.fiber = { entry: {} }
  const service = new MysService(ctx, { ...current, theme: { get: () => current.theme } })
  t.after(() => service.dispose())
  assert.deepEqual(service.store.entryConfig, { community: { enabled: true } })
  const status = await service.routeStatus()
  assert.equal(status.config.community.enabled, true)
  assert.deepEqual(status.appearance, { theme: 'starlight', canEdit: true })

  const before = [service.accountRevision, service.configRevision, structuredClone(service.config)]
  const refresh = t.mock.method(service.scheduler, 'refresh')
  const invalidate = t.mock.method(service.communityCaptcha, 'invalidate')
  const commit = t.mock.method(service.store, 'commit')
  const path = '/api/mys/config/appearance'
  const route = ctx.routes.get(path)
  assert.deepEqual(route.methods, ['POST'])
  const post = body => new Request(`http://x${path}`, { method: 'POST', body })
  for (const body of ['{', `${' '.repeat(65536)}{"theme":"compact","expectedTheme":"starlight"}`]) {
    const result = await service.routeAppearance(post(body))
    assert.equal(result.error.code, 'bad-request')
    assert.deepEqual(result.appearance, status.appearance)
  }
  const response = await route.fetch(post(JSON.stringify({ theme: 'breeze', expectedTheme: 'starlight' })))
  assert.equal(response.headers.get('cache-control'), 'no-store')
  assert.deepEqual(await response.json(), { ok: true, appearance: { theme: 'breeze', canEdit: true } })
  assert.deepEqual((await service.routeStatus()).appearance, { theme: 'breeze', canEdit: true })
  current.theme = 'compact' // A native config edit while the service stays mounted.
  assert.deepEqual((await service.routeStatus()).appearance, { theme: 'compact', canEdit: true })
  assert.deepEqual([service.accountRevision, service.configRevision, service.config], before)
  assert.deepEqual([refresh, invalidate, commit].map(fn => fn.mock.callCount()), [0, 0, 0])
})

test('service wiring: routes, login, status', async (t) => {
  freshHome()
  const network = installFakeNetwork()
  t.after(() => network.restore())

  const ctx = createCtx()
  const service = new MysService(ctx, {})
  t.after(() => service.dispose())

  assert.deepEqual([...ctx.routes.keys()].sort(), [
    '/api/mys/community/captcha',
    '/api/mys/config/appearance',
    '/api/mys/config/checkin',
    '/api/mys/genshin/captcha',
    '/api/mys/genshin/characters',
    '/api/mys/genshin/details',
    '/api/mys/genshin/snapshots',
    '/api/mys/genshin/wishes',
    '/api/mys/login/cancel',
    '/api/mys/login/captcha-frame',
    '/api/mys/login/challenge',
    '/api/mys/login/send',
    '/api/mys/login/start',
    '/api/mys/login/state',
    '/api/mys/login/submit',
    '/api/mys/logout',
    '/api/mys/refresh',
    '/api/mys/run/checkin',
    '/api/mys/starrail/captcha',
    '/api/mys/starrail/characters',
    '/api/mys/starrail/snapshots',
    '/api/mys/status',
    '/api/mys/verify',
    '/api/mys/zzz/captcha',
    '/api/mys/zzz/characters',
    '/api/mys/zzz/details',
    '/api/mys/zzz/snapshots',
  ])

  const status = await service.routeStatus()
  assert.equal(status.ok, true)
  assert.equal(status.login.state, 'anonymous')
  assert.deepEqual(status.appearance, { theme: 'furina', canEdit: false })
  assert.equal(status.games.length, 6)
  assert.equal(status.config.windows[0].start, '18:00')

  const { started, confirmed } = await completeLogin(service)
  assert.equal(started.flow.status, 'phone-ready')
  assert.equal(started.flow.phoneMasked, '138****8000')
  assert.equal(confirmed.state, 'confirmed')

  const after = await service.routeStatus()
  assert.equal(after.login.state, 'active')
  assert.ok(after.login.accountName === null || after.login.accountName === '米游社昵称')
  // The numeric miHoYo UID, never the opaque `mid`.
  assert.equal(after.login.uid, '100200300')
  assert.ok(after.login.avatar === null || after.login.avatar === 'https://example.com/a.png')
  assert.equal(after.login.hasStoken, true)
  // The wire payload must never carry the cookie itself.
  assert.equal(JSON.stringify(after).includes('v2_ltoken'), false)

  // Every outbound call must carry the signed header set.
  const signed = network.calls.filter((call) => call.url.includes('/event/luna/') || call.url.includes('/binding/'))
  for (const call of signed) {
    assert.match(call.headers.DS, /^\d{10},[A-Za-z0-9]{6},[0-9a-f]{32}$/)
    assert.equal(call.headers['x-rpc-client_type'], '5')
    assert.equal(call.headers['x-rpc-app_version'], '2.109.0')
    assert.match(call.headers.Cookie, /ltoken_v2=v2_ltoken/)
  }
})

test('SMS login exchanges the root token before accepting a validated session', async (t) => {
  freshHome()
  const network = installFakeNetwork({ stokenOnly: true })
  t.after(() => network.restore())

  const ctx = createCtx()
  const service = new MysService(ctx, {})
  t.after(() => service.dispose())

  const { confirmed } = await completeLogin(service)
  assert.equal(confirmed.state, 'confirmed')

  assert.equal(network.calls.some((call) => call.url.includes('/app/loginByMobileCaptcha')), true)
  assert.equal(network.calls.some((call) => call.url.endsWith('/app/exchange') && JSON.parse(call.body).dst_token_type === 2), true)

  const after = await service.routeStatus()
  assert.equal(after.login.state, 'active')
  assert.equal(after.login.hasStoken, true)
  assert.notEqual(after.login.lastRefreshAt, null)
  assert.equal(service.state.auth.cookies.ltoken_v2, 'v2_ltoken')
  assert.equal(service.state.auth.cookies.cookie_token_v2, 'v2_cookie')
})

test('V2 ticket type determines the Cookie key even for opaque token values', async (t) => {
  freshHome()
  const network = installFakeNetwork({ stokenOnly: true, opaqueTokens: true })
  t.after(() => network.restore())

  const ctx = createCtx()
  const service = new MysService(ctx, {})
  t.after(() => service.dispose())

  const { confirmed } = await completeLogin(service)
  assert.equal(confirmed.state, 'confirmed')

  const cookies = service.state.auth.cookies
  assert.equal(cookies.ltoken_v2, 'opaque_ltoken')
  assert.equal(cookies.cookie_token_v2, 'opaque_cookie')
  assert.equal(cookies.ltuid_v2, '100200300')
  assert.equal(cookies.account_id_v2, '100200300')

  // The validation call also consumes V2 fields.
  const binding = network.calls.filter((call) => call.url.includes('/binding/api/getUserGameRolesByCookie')).at(-1)
  assert.match(binding.headers.Cookie, /ltuid_v2=100200300/)
  assert.match(binding.headers.Cookie, /ltoken_v2=opaque_ltoken/)
})

test('failed SMS send does not silently choose another login channel or retry', async (t) => {
  freshHome()
  const network = installFakeNetwork({ sendFails: true })
  t.after(() => network.restore())
  const service = new MysService(createCtx(), {})
  t.after(() => service.dispose())
  const start = await service.routeLoginStart(loginRequest('start', { phone: '13800138000' }))
  const sent = await service.routeLoginSend(loginRequest('send', { flowId: start.flow.flowId }))
  assert.equal(sent.ok, false)
  assert.equal(network.calls.length, 1)
  assert.equal(service.state.auth, null)
})

test('service runs one check-in per enabled game and records the result', async (t) => {
  freshHome()
  const network = installFakeNetwork()
  t.after(() => network.restore())

  const ctx = createCtx()
  const service = new MysService(ctx, {})
  t.after(() => service.dispose())

  // One game only, and a short gap, keeps the test fast.
  service.config = {
    ...service.config,
    games: { genshin: true, starrail: false, zzz: false, honkai3: false, tears: false, bh2: false },
    gapMs: { min: 500, max: 500 },
  }
  service.store.setConfig(service.config)

  await completeLogin(service)

  const runResult = await ctx.routes.get('/api/mys/run/checkin').fetch(checkinRequest(service)).then((response) => response.json())
  assert.equal(runResult.started, true)
  await service.runPromise

  const status = await service.routeStatus()
  assert.equal(status.lastResult.ok, true)
  assert.equal(status.lastResult.results.length, 1)
  assert.equal(status.lastResult.results[0].outcome, 'signed')
  assert.equal(status.lastResult.results[0].game, 'genshin')
  assert.equal(status.lastResult.results[0].uid, '100000001')
  assert.equal(status.lastResult.results[0].totalDays, 2)
  assert.deepEqual(status.lastResult.results[0].awards, [{ name: '原石', cnt: 20 }])
  assert.notEqual(status.schedule.lastRunDate, null)
  assert.equal(status.lastError, null)

  // The binding query is cached for the day: a second run must not repeat it.
  const before = network.calls.filter((call) => call.url.includes('/binding/')).length
  await ctx.routes.get('/api/mys/run/checkin').fetch(checkinRequest(service)).then((response) => response.json())
  await service.runPromise
  const after = network.calls.filter((call) => call.url.includes('/binding/')).length
  assert.equal(after, before)
})

test('service refuses manual runs while anonymous and applies config updates', async (t) => {
  freshHome()
  const network = installFakeNetwork()
  t.after(() => network.restore())

  const ctx = createCtx()
  const service = new MysService(ctx, {})
  t.after(() => service.dispose())

  const refused = await ctx.routes.get('/api/mys/run/checkin').fetch(checkinRequest(service, ['genshin', 'starrail', 'zzz', 'honkai3'])).then((response) => response.json())
  assert.equal(refused.started, false)
  assert.equal(refused.error.code, 'anonymous')

  const body = JSON.stringify({ configRevision: service.statusPayload().configRevision, config: { windows: [{ start: '09:00', end: '09:20' }], enabled: false } })
  const updated = await service.routeConfig(new Request('http://x/api/mys/config/checkin', { method: 'POST', body }))
  assert.equal(updated.ok, true)
  assert.equal(updated.config.windows[0].start, '09:00')
  assert.equal(updated.config.enabled, false)
  assert.equal(updated.status.schedule.targetAt, null)
})

test('expired session marks the banner and stops the run', async (t) => {
  freshHome()
  const network = installFakeNetwork()
  t.after(() => network.restore())

  const ctx = createCtx()
  const service = new MysService(ctx, {})
  t.after(() => service.dispose())

  await completeLogin(service)

  // Re-route the binding call to a login-expired answer.
  const base = globalThis.fetch
  globalThis.fetch = async (input, init) => {
    const url = String(input)
    if (url.includes('/binding/api/getUserGameRolesByCookie')) {
      return jsonResponse({ retcode: -100, message: '登录失效，请重新登录', data: null })
    }
    return base(input, init)
  }

  service.config = {
    ...service.config,
    games: { genshin: true, starrail: false, zzz: false, honkai3: false, tears: false, bh2: false },
  }
  service.store.setConfig(service.config)

  await ctx.routes.get('/api/mys/run/checkin').fetch(checkinRequest(service)).then((response) => response.json())
  await service.runPromise

  const status = await service.routeStatus()
  assert.equal(status.login.state, 'expired')
  assert.equal(status.lastError.code, 'LOGIN_EXPIRED')
  assert.equal(status.lastResult.ok, false)
  assert.equal(status.lastResult.results[0].outcome, 'expired')
})

test('stored 0.2.0 credentials get their missing V1 id aliases repaired on load', async (t) => {
  const home = freshHome()
  fs.mkdirSync(path.join(home, 'mys-checkin'), { recursive: true })
  fs.writeFileSync(path.join(home, 'mys-checkin', 'state.json'), JSON.stringify({
    version: 1,
    auth: {
      cookies: { stoken_v2: 'v2_s', ltoken: 'v1_l', ltuid_v2: '100200300', ltmid_v2: 'mid_9000' },
      mid: 'mid_9000',
      aid: '100200300',
      stuid: '100200300',
      accountName: 'veer',
      loginAt: 1,
      lastRefreshAt: null,
    },
    runtime: { lastError: { code: 'LOGIN_EXPIRED', message: 'stale -100', at: 1 }, log: [] },
  }))

  const ctx = createCtx()
  const service = new MysService(ctx, {})
  t.after(() => service.dispose())

  assert.equal(service.state.auth.cookies.ltuid, '100200300')
  assert.equal(service.state.auth.cookies.account_id, '100200300')
  // The -100 was caused by the missing alias, not by an expired session.
  assert.equal(service.state.runtime.lastError, null)
  assert.equal((await service.routeStatus()).login.state, 'active')
})

test('delete login clears the stored credentials', async (t) => {
  freshHome()
  const network = installFakeNetwork()
  t.after(() => network.restore())

  const ctx = createCtx()
  const service = new MysService(ctx, {})
  t.after(() => service.dispose())

  await completeLogin(service)
  assert.notEqual(service.state.auth, null)

  const deleted = await signOut(service)
  assert.equal(deleted.ok, true)
  assert.equal(service.state.auth, null)
  const status = await service.routeStatus()
  assert.equal(status.login.state, 'anonymous')
  assert.equal(status.login.hasStoken, false)
})
