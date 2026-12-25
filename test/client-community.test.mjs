import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { MysService } from '../lib/service.js'
import vm from 'node:vm'
import test from 'node:test'

// Actual callbacks and element descriptions, not a DOM, React renderer, or live Host.
const source = fs.readFileSync(new URL('../client.js', import.meta.url), 'utf8').replace(
  "      inject: ['slots', 'locale'],",
  `      units: { createCheckinPanel: typeof createCheckinPanel === 'function' && createCheckinPanel,
    createConfigSaveQueue: typeof createConfigSaveQueue === 'function' && createConfigSaveQueue,
    rateArtifact: typeof rateArtifact === 'function' && rateArtifact,
    artifactProfiles: typeof artifactProfiles === 'function' && artifactProfiles,
    weightRows: typeof weightRows !== 'undefined' && weightRows,
    projectPanel: typeof projectPanel === 'function' && projectPanel,
    segmentGain: typeof segmentGain === 'function' && segmentGain,
    artifactChoices: typeof artifactChoices === 'function' && artifactChoices }, inject: ['slots', 'locale'],`,
)
function harness({ respond = () => { throw new Error('Unexpected offline request') }, locale = 'zh', keepPanel = false } = {}) {
  let plugin, dictionaries, panel, verified
  const slots = new Map(), requests = [], timers = new Map(), imports = []
  let timerId = 0, hookIndex = 0, renderingBadge = false, badgeEffect
  const badgeState = []
  const viewStates = new Map()
  let state = null, viewKey, rosterEffect, wishEffect, restoreEffect
  const React = {
    createElement: (type, props, ...children) => ({ type, props: { ...props, children } }),
    useState(init) {
      const index = hookIndex++
      if (state) {
        const saved = state
        if (!(index in saved)) saved[index] = typeof init === 'function' ? init() : init
        return [saved[index], value => { saved[index] = typeof value === 'function' ? value(saved[index]) : value }]
      }
      if (renderingBadge) {
        if (!(index in badgeState)) badgeState[index] = typeof init === 'function' ? init() : init
        return [badgeState[index], (value) => { badgeState[index] = value }]
      }
      if (index === 2) return [verified ?? null, (value) => { verified = value }]
      const value = typeof init === 'function' ? init() : init
      // Share only the controller across two explicit element descriptions.
      return [keepPanel && value?.runNow && value?.refresh ? (panel ??= value) : value, () => {}]
    },
    useLayoutEffect: fn => React.useEffect(fn),
    useEffect: (fn) => {
      if (renderingBadge) badgeEffect ??= fn
      if (viewKey === rev1) rosterEffect = fn
      if (fn.name === 'restoreSnapshots') restoreEffect = fn
      if (viewKey === 'wishes') wishEffect = fn
    },
    useRef: (current) => state ? (state[hookIndex++] ??= { current }) : { current },
    useCallback: (fn) => fn, useMemo: (fn) => fn(),
  }
  vm.runInNewContext(source, {
    window: { __ModuleLoader__: { load: ({ factory }) => { plugin = factory((id) => {
      imports.push(id)
      if (id === 'react') return React
      throw new Error(`Unexpected browser dependency: ${id}`)
    }) } } },
    document: { baseURI: 'http://offline.invalid/' }, URL, Date, Intl, structuredClone,
    setTimeout: (fn, delay) => { timers.set(++timerId, { fn, delay }); return timerId },
    clearTimeout: (id) => timers.delete(id),
    fetch: async (url, init) => {
      const request = { path: new URL(url).pathname, method: init.method ?? 'GET', ...(init.body !== undefined && { body: JSON.parse(init.body) }) }
      if (new URL(url).search) request.query = new URL(url).search
      requests.push(request)
      const response = await respond(request)
      return { status: 200, text: async () => JSON.stringify(response) }
    },
  })
  plugin.apply({
    effect: (fn, name) => { if (name.endsWith('dictionaries')) fn() },
    locale: { register: (ns, values) => { dictionaries = values }, bind: () => (key) => dictionaries[locale][key] ?? key },
    slots: { inject: (name, fn) => fn(), register: (meta, fn) => slots.set(meta.name, fn) },
  })
  const t = (key) => dictionaries[locale][key] ?? key
  return {
    tree: (status) => { hookIndex = 0; return slots.get('main')({ t, __status: status }) }, t, requests, imports, ...plugin.units,
    render(key, fn) {
      hookIndex = 0
      viewKey = key
      if (!viewStates.has(key)) viewStates.set(key, [])
      state = viewStates.get(key)
      try { return fn() } finally { state = null; viewKey = undefined }
    },
    expireRoster(advance = () => {}) {
      const dispose = rosterEffect()
      const timer = [...timers.values()].find(item => item.delay > 100000 && item.delay <= 120000)
      assert.ok(timer)
      advance()
      timer.fn()
      dispose()
    },
    refreshPanel: () => panel.refresh(),
    loadWishes: () => wishEffect(),
    restore: () => restoreEffect?.(),
    badge() {
      const entry = slots.get('shell.overlay')({})
      renderingBadge = true; hookIndex = 0
      try { return entry.type(entry.props) } finally { renderingBadge = false }
    },
    async tickBadge() {
      badgeEffect()
      const [id, { fn }] = timers.entries().next().value
      timers.delete(id)
      await fn()
    },
    tickSave() {
      assert.equal(timers.size, 1)
      const [id, { fn, delay }] = timers.entries().next().value
      timers.delete(id)
      assert.equal(delay, 650)
      return fn()
    },
  }
}
function nodes(value) {
  if (Array.isArray(value)) return value.flatMap(nodes)
  if (!value || typeof value !== 'object') return []
  return [value, ...nodes(value.props?.children)]
}
function text(value) {
  if (Array.isArray(value)) return value.map(text).join(' ')
  if (!value || typeof value !== 'object') return String(value ?? '')
  return [value.props?.title, value.props?.desc, text(value.props?.children)].filter(Boolean).join(' ')
}
function config(gameIds = ['genshin'], dabieye = true) {
  return { enabled: false, windows: [], games: { genshin: gameIds.includes('genshin'), starrail: gameIds.includes('starrail') }, community: { enabled: dabieye, client: {} } }
}
const rev1 = '10000000-0000-4000-8000-000000000001'
const rev2 = '10000000-0000-4000-8000-000000000002'
const rev3 = '10000000-0000-4000-8000-000000000003'
const savePath = '/api/mys/config/checkin'
function fixture(saved = config(), configRevision = rev1, accountRevision = rev1) {
  return {
    ok: true, checkinProtocol: 1, configRevision, accountRevision, running: false, login: { state: 'active' }, config: saved,
    games: [{ id: 'genshin', label: '原神', enabled: saved.games.genshin }, { id: 'starrail', label: '星穹铁道', enabled: saved.games.starrail }],
    community: { enabled: saved.community.enabled, capability: { available: true, reason: null }, lastResult: null, lastError: null, balance: null, balanceError: null },
  }
}
const runPath = '/api/mys/run/checkin'
function launch(tree, h) {
  const button = nodes(tree).find((node) => node.type?.name === 'Button' && [h.t('runNow'), h.t('running')].includes(text(node)))
  assert.ok(button, 'the panel describes the manual check-in button')
  return button
}
function communityCheckbox(tree, h) {
  return nodes(tree).find((node) => node.type === 'input' && node.props.type === 'checkbox' && node.props['aria-label'] === h.t('dabieye'))
}
const writes = (h) => h.requests.filter((item) => item.method === 'POST')
function deferred() { return Promise.withResolvers() }

async function rosterWidget(reply, ttl = 120000) {
  const profile = { uid: '100000001', regionName: '天空岛', region: 'cn_gf01' }
  const challenge = { challengeId: rev3, version: 'gt3', expiresAt: Date.now() + ttl, config: { captchaId: 'site', challenge: 'widget-id' } }
  const status = fixture()
  const base = { ok: true, accountRevision: rev1, profile, profiles: [profile] }
  const h = harness({ respond: ({ path }) => path.endsWith('/characters') ? { ...base, challenge } : reply })
  const main = () => h.render('section', () => h.tree(status))
  const button = (view, key) => nodes(view).find(n => n.type?.name === 'Button' && text(n) === h.t(key))
  button(main(), 'rosterTab').props.onClick()
  const render = () => {
    const entry = nodes(main()).find(n => n.type?.name === 'GenshinRoster')
    return h.render(entry.props.key, () => entry.type(entry.props))
  }
  await button(render(), 'rosterSync').props.onClick()
  const widget = () => nodes(render()).find(n => n.type?.name === 'CaptchaFrame')
  return { h, render, base, widget, status, control: key => button(render(), key) }
}

test('Genshin: render official widget, wait for manual action, then apply returned roster once', async () => {
  const response = deferred()
  const { h, render, base, widget, control, status } = await rosterWidget(response.promise)
  const frame = widget()
  assert.ok(frame, 'inline captcha frame')
  assert.match(text(render()), /天空岛.*人工验证.*自动继续/)
  assert.equal(control('rosterSync').props.disabled, true)
  status.running = true
  assert.ok(!text(render()).includes(h.t('rosterWait')), 'do not ask users to wait while the challenge clock runs')
  assert.equal(h.requests.length, 1)
  const result = { geetest_challenge: 'widget-id', geetest_validate: 'manual', geetest_seccode: 'proof' }
  await frame.props.onResult(rev2, result)
  assert.equal(h.requests.length, 1)
  const solved = frame.props.onResult(rev3, result)
  await frame.props.onResult(rev3, result)
  assert.equal(widget(), undefined)
  assert.match(text(render()), /正在核验/)
  assert.deepEqual(h.requests[1], { path: '/api/mys/genshin/captcha', method: 'POST', body: { accountRevision: rev1, challengeId: rev3, action: 'solve', result } })
  response.resolve({ ...base, characters: [{ id: '1', name: '琴' }], syncedAt: 123 })
  await solved
  control('gsCharacters').props.onClick()
  assert.match(text(render()), /上次同步.*琴/)
  assert.doesNotMatch(text(render()), /proof|manual|widget-id/)
  assert.equal(h.requests.length, 2)
})

test('Genshin: cancel discards late callbacks; widget load errors allow local reload', async () => {
  const { h, control, widget, render } = await rosterWidget({ ok: true, cancelled: true })
  const initial = widget()
  assert.ok(initial)
  initial.props.onError()
  assert.equal(widget(), undefined)
  control('communityVerifyReload').props.onClick()
  const frame = widget()
  assert.ok(frame)
  await control('communityVerifyCancel').props.onClick()
  await frame.props.onResult(rev3, {})
  assert.equal(widget(), undefined)
  assert.match(text(render()), /已取消/)
  assert.equal(control('rosterSync').props.disabled, false)
  assert.deepEqual(h.requests.map(r => r.body.action), [undefined, 'cancel'])
})

test('Genshin: the same sync handler cannot replace a live verification before React renders', async () => {
  const status = fixture()
  const h = harness({ respond: () => ({ ok: true, accountRevision: rev1, profiles: [{ uid: '100000001' }], profile: { uid: '100000001' },
    challenge: { challengeId: rev3, version: 'gt3', expiresAt: Date.now() + 120000 } }) })
  const main = () => h.render('section', () => h.tree(status))
  const button = (view, key) => nodes(view).find(n => n.type?.name === 'Button' && text(n) === h.t(key))
  button(main(), 'rosterTab').props.onClick()
  const entry = nodes(main()).find(n => n.type?.name === 'GenshinRoster')
  const sync = button(h.render(entry.props.key, () => entry.type(entry.props)), 'rosterSync').props.onClick
  await Promise.all([sync(), sync()])
  await sync()
  assert.equal(h.requests.length, 1)
})

test('Genshin: distinguish used, replaced, missing and timed-out challenges without echoing errors', async () => {
  for (const [code, hint] of [['challenge-used', /已提交/], ['challenge-replaced', /新的同步/], ['challenge-stale', /找不到/], ['challenge-expired', /提交.*过期/]]) {
    const { render, widget, h } = await rosterWidget({ ok: false, error: { code, message: 'sensitive' } })
    await widget().props.onResult(rev3, {})
    assert.match(text(render()), hint)
    assert.doesNotMatch(text(render()), /sensitive/)
    assert.equal(h.requests.length, 2)
  }
})

test('Genshin: early timer wake-up does not close a live widget', async () => {
  const { h, widget } = await rosterWidget(null)
  assert.ok(widget())
  h.expireRoster()
  assert.ok(widget())
})

test('Genshin: expiry while waiting closes the widget and drops a late callback', async t => {
  const { h, render, widget, control } = await rosterWidget(null)
  const frame = widget()
  const now = Date.now()
  let clock = now
  t.mock.method(Date, 'now', () => clock)
  h.expireRoster(() => { clock = now + 120001 })
  await frame.props.onResult(rev3, {})
  assert.equal(widget(), undefined)
  assert.match(text(render()), /已过期/)
  assert.equal(control('rosterSync').props.disabled, false)
  assert.equal(h.requests.length, 1)
})

test('Genshin: expired verification and rejected answers stop without another sync', async () => {
  const late = await rosterWidget(null, -1000)
  assert.match(text(late.render()), /已过期/)
  assert.equal(late.widget(), undefined)
  assert.equal(late.h.requests.length, 1)
  const failed = await rosterWidget({ ok: false, error: { code: 'verification-failed', message: 'secret' } })
  await failed.widget().props.onResult(rev3, {})
  assert.match(text(failed.render()), /验证未通过/)
  assert.doesNotMatch(text(failed.render()), /secret/)
  assert.equal(failed.widget(), undefined)
  assert.equal(failed.h.requests.length, 2)
})

test('Genshin: distinguish verification outcomes, displaying only a safe service code', async () => {
  for (const [code, hint, retcode] of [
    ['verification-failed', /米游社.*10306/, 10306], ['invalid-proof', /控件.*不完整/],
    ['verification-extra', /额外验证/], ['verification-ticket', /凭证/],
    ['verification-http', /服务.*异常/], ['verification-response', /响应格式/],
    ['verification-failed', /验证未通过/, 'secret'],
  ]) {
    const { render, widget, h } = await rosterWidget({ ok: false, error: { code, retcode, message: 'secret' } })
    await widget().props.onResult(rev3, {})
    assert.match(text(render()), hint)
    assert.doesNotMatch(text(render()), /secret|widget-id/)
    assert.equal(h.requests.length, 2)
  }
})

function gameView(respond, status = fixture(), locale = 'zh') {
  const h = harness({ locale, respond: r => r.method === 'GET' ? status : respond(r) })
  const main = () => h.render('section', () => h.tree(status))
  nodes(main()).find(n => n.type?.name === 'Button' && text(n) === h.t('rosterTab')).props.onClick()
  function render() {
    const entry = nodes(main()).find(n => n.type?.name === 'GenshinRoster')
    return h.render(entry.props.key, () => entry.type(entry.props))
  }
  const find = label => nodes(render()).find(n => n.props['aria-label'] === label || (n.props.onClick && text(n) === label))
  const click = label => find(label).props.onClick()
  const change = (label, value) => find(label).props.onChange({ target: { value } })
  return { h, render, find, click, change, status }
}
const gsProfile = { uid: '100000001', region: 'cn_gf01', level: 59, nickname: '旅人' }
const gsList = { ok: true, accountRevision: rev1, profile: gsProfile, profiles: [gsProfile], syncedAt: 123, rosterId: rev2, cursor: rev3,
  characters: [{ id: '1', name: '琴', level: 90, rarity: 5, element: 'Anemo' }, { id: '2', name: '安柏', level: 40, rarity: 4, element: 'Pyro' }] }

test('Genshin: five pages, overview drill-down, sort and failed re-sync keep the same snapshot', async () => {
  const replies = [gsList, { ok: false, error: { code: 'login' } }]
  const { render, click, change, h } = gameView(() => { if (!replies.length) throw new TypeError('offline'); return replies.shift() })
  assert.match(text(render()), /概览.*角色.*武器.*圣遗物.*祈愿/)
  assert.equal(h.requests.length, 0)
  await click('同步角色')
  assert.match(text(render()), /冒险等级 59/)
  click('火 · 1')
  assert.match(text(render()), /安柏/)
  assert.doesNotMatch(text(render()), /琴/)
  change('按元素筛选', '')
  change('按星级筛选', '5')
  assert.doesNotMatch(text(render()), /安柏/)
  change('按星级筛选', '')
  change('按等级筛选', '90')
  assert.doesNotMatch(text(render()), /安柏/)
  change('按等级筛选', '')
  change('角色排序', 'level')
  assert.match(text(render()), /琴.*安柏/)
  assert.equal(h.requests.length, 1)
  await click('更新角色')
  assert.match(text(render()), /登录已失效.*上次同步.*琴/)
  await click('更新角色')
  assert.match(text(render()), /网络请求失败.*琴/)
})

const gsDetail = id => ({ id, talents: [1, 8, 9], weapon: { name: '试作斩岩', type: 1, level: 90, refinement: 2, rarity: 4 },
  artifacts: [{ name: '羽毛', set: '角斗士', pos: 2, main: { name: '攻击力', value: '311' }, subs: [{ name: '暴击率', value: '7.0%' }] }] })
const batch = (id, done) => ({ ok: true, accountRevision: rev1, rosterId: rev2, cursor: rev1, syncedAt: 123, details: [gsDetail(id)], done })
const savedRoster = { profile: gsProfile, characters: gsList.characters, syncedAt: 123, detailTime: 456, details: [gsDetail('1'), gsDetail('2')], previous: false }
const finished = { ok: true, accountRevision: rev1, snapshot: savedRoster, retained: false }
const loadSaved = { ok: true, accountRevision: rev1, profiles: [gsProfile], snapshots: [savedRoster] }
const otherServer = { uid: '500000002', region: 'cn_qd01', nickname: '小号' }
const bothServers = { ...loadSaved, profiles: [gsProfile, otherServer], snapshots: [savedRoster,
  { profile: otherServer, characters: [{ id: '3', name: '可莉' }], syncedAt: 88, details: [], detailTime: null }] }
const settle = () => new Promise(resolve => setImmediate(resolve))

test('snapshots: restore once per account, browse both servers offline without reviving update permissions', async () => {
  const { h, render, click, change, find } = gameView(() => bothServers)
  render(); h.restore(); await settle()
  assert.match(text(render()), /更新角色.*更新详情.*本地.*冒险等级 59/)
  assert.equal(find('更新详情').props.disabled, true)
  click('武器')
  assert.match(text(render()), /试作斩岩/)
  click('圣遗物')
  assert.match(text(render()), /羽毛/)
  change('原神区服', otherServer.uid)
  assert.doesNotMatch(text(render()), /羽毛/)
  click('角色')
  assert.match(text(render()), /可莉/)
  h.restore(); await settle()
  assert.deepEqual(h.requests.map(r => r.path), ['/api/mys/genshin/snapshots'])
  assert.deepEqual(h.requests[0].body, { action: 'read', accountRevision: rev1 })
})

test('snapshots: restore blocks early sync and leaves both servers available after a failed update', async () => {
  const delayed = deferred()
  const { h, render, click, change, find } = gameView(r => r.body.action === 'read' ? delayed.promise : { ok: false, error: { code: 'network' } })
  const early = find('同步角色').props.onClick
  h.restore()
  assert.equal(find('同步角色').props.disabled, true)
  await early()
  assert.equal(h.requests.length, 1)
  delayed.resolve(bothServers); await settle()
  assert.equal(find('更新角色').props.disabled, false)
  await click('更新角色'); click('角色')
  assert.match(text(render()), /琴/)
  change('原神区服', otherServer.uid)
  assert.match(text(render()), /可莉/)
  assert.equal(h.requests.length, 2)
})

test('snapshots: late restore cannot cross an account switch', async () => {
  const delayed = deferred()
  const { h, render, status } = gameView(() => delayed.promise)
  render(); const dispose = h.restore()
  dispose(); status.accountRevision = rev2
  delayed.resolve(bothServers); await settle()
  assert.doesNotMatch(text(render()), /小号|旅人|100000001/)
})

test('snapshots: show unsaved gear after a failed restore, then clear warning when storage recovers', async () => {
  const replies = [{ ok: false, error: { code: 'roster-storage' } }, { ...gsList, unsaved: true },
    batch('1', true), { ...finished, unsaved: true }, gsList]
  const { h, render, click, find } = gameView(() => replies.shift())
  render(); h.restore(); await settle()
  assert.equal(find('同步角色').props.disabled, false)
  await click('同步角色')
  assert.match(text(render()), /未保存.*冒险等级 59/)
  assert.equal(find('更新详情').props.disabled, false)
  await click('更新详情'); click('武器')
  assert.match(text(render()), /未保存.*试作斩岩/)
  click('角色'); assert.match(text(render()), /未保存.*琴/)
  await click('更新角色')
  assert.doesNotMatch(text(render()), /未保存/)
})

test('snapshots: confirmed unbinding removes just one server; unrelated failures retain the other', async () => {
  const replies = [bothServers,
    { ok: false, error: { code: 'unbound', bound: [{ uid: otherServer.uid, region: otherServer.region }] } },
    { ok: false, error: { code: 'no-role' } }]
  const { h, render, click } = gameView(() => replies.shift())
  render(); h.restore(); await settle(); click('角色')
  await click('更新角色')
  assert.match(text(render()), /小号.*可莉/)
  assert.doesNotMatch(text(render()), /琴|安柏/)
  await click('更新角色')
  assert.match(text(render()), /可莉/)
})

test('snapshots: stop before final reply skips finish and preserves saved details', async () => {
  const delayed = deferred()
  const { h, click, render } = gameView(r => r.body.action === 'read' ? loadSaved : r.path.endsWith('characters') ? { ...gsList, details: savedRoster.details, detailTime: 456, previous: true } : delayed.promise)
  render(); h.restore(); await settle()
  await click('更新角色'); click('武器')
  const run = click('更新详情')
  click('停止')
  delayed.resolve(batch('1', true)); await run
  assert.equal(h.requests.filter(r => r.body.action === 'finish').length, 0)
  assert.match(text(render()), /已停止.*试作斩岩/)
})

test('snapshots: failed refresh keeps equipment when final save fails or the roster expires', async () => {
  for (const code of ['roster-storage', 'roster-stale']) {
    const replies = [loadSaved, { ...gsList, details: savedRoster.details, detailTime: 456, previous: true }, batch('1', true), { ok: false, error: { code } }]
    const { h, click, render } = gameView(() => replies.shift())
    render(); h.restore(); await settle()
    await click('更新角色'); click('武器'); await click('更新详情')
    assert.match(text(render()), code === 'roster-storage' ? /无法读写.*上次详情.*装备者：安柏/ : /过期.*上次详情.*装备者：安柏/)
  }
})

const prop = (name, value) => ({ name, value })
const flower = (crit, em, set = '绝缘之旗印') => ({ name: '明威之镡', pos: 1, set, level: 20, rarity: 5,
  main: prop('生命值', '4780'), subs: [prop('暴击率', `${crit}%`), prop('暴击伤害', '21%'), prop('元素精通', `${em}`), prop('攻击力', '19')] })
const fourPieces = () => [flower(3.5, 21), ...[2, 3, 5].map(pos => ({ pos, name: `部位${pos}`, set: '绝缘之旗印' })), { pos: 4, set: '乐团' }]

test('artifact rating: score by play style, distinguish flat stats and round before grading', () => {
  const { rateArtifact } = harness()
  assert.equal(typeof rateArtifact, 'function')
  const piece = flower(10.5, 21), rating = rateArtifact(piece, 'burst')
  assert.equal(rating.cv, 42)
  assert.equal(rating.score, 42)
  assert.equal(rating.grade, 'SS')
  assert.equal(rateArtifact(piece, 'bloom').score, 7)
  assert.equal(rateArtifact(piece, '').score, null)
  for (const [crit, grade] of [[12, 'SSS'], [9.5, 'SS'], [7, 'S'], [3.5, 'A'], [3.4, 'B']]) {
    assert.equal(rateArtifact(flower(crit, 19), 'burst').grade, grade)
  }
  piece.subs[2] = prop('攻击力', '4.96%')
  assert.equal(rateArtifact(piece, 'burst').score, 47)
  piece.subs[2] = prop('元素充能效率', '5.5%')
  assert.equal(rateArtifact(piece, 'burst').score, 47.9)
  assert.equal(rateArtifact({ ...piece, pos: 3, main: prop('元素精通', '187') }, 'bloom').score, 40)
  assert.equal(rateArtifact({ ...piece, pos: 3, main: prop('元素精通', '187') }, 'support').score, 2.6)
  assert.equal(rateArtifact(flower(7, 63), 'bloom').grade, 'B')
  assert.equal(rateArtifact(flower(7, 62), 'bloom').grade, 'C')
})

test('artifact rating: round half-tenths before assigning the grade without promoting just below it', () => {
  const { rateArtifact } = harness()
  const piece = { ...flower(3.5, 21), subs: [prop('暴击率', '3.5%'), prop('暴击伤害', '7.8%'), prop('元素充能效率', '5%'), prop('攻击力', '24.8%')] }
  assert.equal(rateArtifact(piece, 'burst').score, 45)
  assert.equal(rateArtifact(piece, 'burst').grade, 'SSS')
  piece.subs[1].value = '7.7999%'
  assert.equal(rateArtifact(piece, 'burst').score, 44.9)
})

test('artifact rating: unknown level or rarity never validates a partial set of substats', () => {
  const { rateArtifact } = harness(), piece = flower(10.5, 19)
  piece.subs.pop()
  assert.equal(rateArtifact({ ...piece, level: 0 }, 'burst').score, 42)
  for (const fields of [{ level: null }, { rarity: null, level: 4 }, { level: null, rarity: null }]) {
    assert.equal(rateArtifact({ ...piece, ...fields }, 'burst').score, null)
  }
})

test('artifact rating: missing, duplicate, malformed or incomplete stats cannot earn a grade', () => {
  const { rateArtifact } = harness(), piece = flower(7, 19)
  assert.equal(typeof rateArtifact, 'function')
  for (const subs of [[], piece.subs.slice(0, 3), ...[prop('暴击率', '7'), prop('?', '19'), prop('暴击伤害', '12%'),
    prop('暴击率', '-1%')].map(stat => [stat, ...piece.subs.slice(1)])]) {
    assert.equal(rateArtifact({ ...piece, subs }, 'burst').score, null)
  }
  assert.equal(rateArtifact({ ...piece, main: null }, 'burst').grade, null)
})

test('artifact rating: slot-specific mains and fractional flat substats cannot silently lose percent units', () => {
  const { rateArtifact, artifactChoices } = harness()
  const heroes = [{ id: '1' }, { id: '2' }]
  const sands = (crit, main, last) => {
    const item = { ...flower(crit, 19), pos: 3, main }
    item.subs[3] = last
    return item
  }
  for (const [main, last] of [[prop('攻击力', '46.6'), prop('攻击力', '19')], [prop('防御力', '58'), prop('攻击力', '19')],
    [prop('元素充能效率', '51.8%'), prop('攻击力', '5.8')], [prop('攻击力', '46.6'), prop('防御力', '19')]]) {
    const details = new Map(heroes.map((h, i) => [h.id, { artifacts: [sands(i ? 10.5 : 3.5, main, last)] }]))
    const [candidate] = artifactChoices(heroes, details, heroes[0], 3, 'burst', false).choices
    assert.equal(candidate.recommend, false)
    assert.equal(candidate.rating.score, null)
  }
  for (const [pos, main] of [[1, prop('生命值', '46.6%')], [2, prop('攻击力', '46.6%')], [3, prop('生命值', '46')],
    [4, prop('防御力', '58.3')], [5, prop('攻击力', '46')]]) {
    assert.equal(rateArtifact({ ...flower(7, 21), main, pos }, 'burst').score, null)
  }
  assert.equal(rateArtifact(sands(7, prop('攻击力', '46.6%'), prop('攻击力', '19')), 'burst').score, 35)
})

test('artifact choices: score for the target, never recommend a lost set bonus, worse or different main or a tie', () => {
  const { artifactChoices } = harness()
  assert.equal(typeof artifactChoices, 'function')
  const heroes = ['1', '3', '2', '4'].map(id => ({ id })), worn = fourPieces(), alt = flower(10.5, 19, '饰金之梦')
  const details = new Map([['1', { artifacts: worn }], ['2', { artifacts: [alt] }], ['3', { artifacts: [flower(7, 63)] }]])
  const list = (mode = 'burst', lock = false) => artifactChoices(heroes, details, heroes[0], 1, mode, lock).choices
  assert.equal(list().length, 2)
  assert.equal(list()[0].owner.id, '3')
  assert.equal(list()[1].loss, 4)
  assert.equal(list()[1].recommend, false)
  assert.equal(list()[0].recommend, true)
  assert.equal(list('bloom')[0].owner.id, '3')
  assert.equal(list('burst', true).length, 1)
  worn[4].set = worn[0].set
  assert.equal(list('burst', true)[0].recommend, true)
  worn.splice(2)
  const alternative = () => list().find(c => c.owner.id === '2')
  assert.equal(alternative().loss, 2)
  assert.equal(alternative().recommend, false)
  alt.set = null
  assert.equal(alternative().recommend, false)
  alt.set = worn[0].set
  alt.main = prop('生命值', '4000')
  assert.equal(alternative().recommend, false)
  worn.push({ ...flower(3.5, 21), pos: 3, main: prop('元素充能效率', '51.8%') })
  details.get('2').artifacts.push({ ...alt, pos: 3, main: prop('攻击力', '46.6%') })
  const [different] = artifactChoices(heroes, details, heroes[0], 3, 'burst', false).choices
  assert.equal(different.diff, 14)
  assert.equal(different.recommend, false)
  Object.assign(alt, flower(3.5, 21))
  assert.equal(list()[1].recommend, false)
  Object.assign(alt, flower(7, 63))
  assert.equal(list()[0].owner.id, '2')
})

test('artifact choices: an unknown set cannot break four untouched pieces or earn a recommendation', () => {
  const { artifactChoices } = harness(), heroes = [{ id: '1' }, { id: '2' }]
  const worn = [flower(3.5, 21, 'B'), ...[2, 3, 4, 5].map(pos => ({ pos, set: 'A' }))]
  const details = new Map([['1', { artifacts: worn }], ['2', { artifacts: [flower(10.5, 21, null)] }]])
  const locked = () => artifactChoices(heroes, details, heroes[0], 1, 'burst', true).choices
  assert.equal(locked().length, 1)
  assert.equal(locked()[0].recommend, false)
  worn[0].set = 'A'
  assert.equal(locked().length, 1)
  worn[4].set = 'B'
  assert.equal(locked().length, 0)
})

async function artifactView(onlyRisk = false) {
  const characters = [{ id: '10000052', name: '雷电将军' }, { id: '10000023', name: '香菱' }, { id: '10000065', name: '久岐忍' }]
  const pieces = [fourPieces(), [flower(10.5, 19)], [{ ...flower(7, 84, '饰金之梦'), name: '梦中的铁花' }]]
  if (onlyRisk) pieces[1] = []
  const snapshot = { ...savedRoster, previous: true, characters,
    details: characters.map(({ id }, i) => ({ ...gsDetail(id), artifacts: pieces[i] })) }
  const view = gameView(() => ({ ...bothServers, snapshots: [snapshot, bothServers.snapshots[1]] }))
  view.render(); view.h.restore(); await settle()
  return view
}

test('artifact panel: explicitly keep the current artifact when the only alternative breaks a set', async () => {
  const { click, render } = await artifactView(true)
  click('圣遗物'); click('替换推荐：雷电将军 · 生之花')
  assert.match(text(render()), /建议保留.*拆掉.*4 件套/)
  assert.doesNotMatch(text(render()), /推荐替换/)
})

test('artifact panel: list opens a comparison beyond filters, changes play style, protects sets and returns offline', async () => {
  const { render, click, change, find, h } = await artifactView()
  const before = h.requests.length
  click('圣遗物'); change('套装', '绝缘之旗印')
  assert.match(text(render()), /替换推荐/)
  assert.doesNotMatch(text(render()), /梦中的铁花/)
  click('替换推荐：雷电将军 · 生之花')
  assert.match(text(render()), /上次详情.*自动推荐.*爆发输出.*评级说明/)
  assert.match(text(render()), /当前.*雷电将军.*候选.*香菱.*双暴分.*\+14\.0.*评分建议/)
  assert.match(text(render()), /缺少面板，请更新详情/)
  assert.match(text(render()), /梦中的铁花/)
  click('超绽放')
  assert.match(text(render()), /候选.*久岐忍.*元素精通.*\+63.*拆掉.*4 件套/)
  click('选择候选：香菱')
  assert.match(text(render()), /候选.*香菱.*建议保留/)
  click('保留四件套')
  assert.doesNotMatch(text(render()), /久岐忍/)
  click('死之羽')
  assert.match(text(render()), /没有同部位候选/)
  click('重置')
  assert.equal(find('爆发输出').props['aria-pressed'], true)
  assert.equal(find('生之花').props['aria-pressed'], true)
  assert.equal(find('保留四件套').props['aria-pressed'], false)
  click('返回圣遗物')
  assert.equal(find('套装').props.value, '绝缘之旗印')
  assert.equal(h.requests.length, before)
})

test('artifact panel: detail entry, incomplete data and server changes cannot carry recommendations across views', async () => {
  const { render, click, change, find, h } = await artifactView()
  click('圣遗物'); click('装备者：雷电将军')
  assert.match(text(render()), /天赋.*替换推荐/)
  click('替换推荐：雷电将军 · 死之羽')
  assert.equal(find('死之羽').props['aria-pressed'], true)
  for (const pos of ['生之花', '死之羽', '时之沙', '空之杯', '理之冠']) click(pos)
  assert.match(text(render()), /数据不足/)
  click('返回角色详情'); assert.match(text(render()), /天赋.*明威之镡/)
  click('替换推荐：雷电将军 · 生之花'); click('概览'); click('角色')
  assert.doesNotMatch(text(render()), /保留四件套/)
  click('替换推荐：雷电将军 · 生之花'); change('原神区服', otherServer.uid)
  assert.doesNotMatch(text(render()), /保留四件套|雷电将军|久岐忍/)
  assert.equal(h.requests.length, 1)
})

test('artifact panel: no candidates does not hide unreported equipment or round away source values', async () => {
  const piece = flower(7, 21)
  piece.subs[3] = prop('攻击力', '4.96%')
  const details = [{ ...gsDetail('1'), artifacts: [piece] }, { ...gsDetail('2'), artifacts: null }]
  const { render, click, h } = gameView(() => ({ ...loadSaved, snapshots: [{ ...savedRoster, details }] }))
  render(); h.restore(); await settle(); click('圣遗物'); click('替换推荐：琴 · 生之花')
  assert.match(text(render()), /接口未提供 1 名角色的相关数据/)
  assert.match(text(render()), /4\.96%/)
  assert.match(text(render()), /没有同部位候选/)
})

test('artifact profiles: every ID, name and ten weights match the pinned upstream catalog', () => {
  // miao-plugin aeeb694f: join character/data.json and artifact/artis-mark.js by exact name,
  // then hash compact UTF-8 JSON [id, name, ten weights] rows in ascending ID order.
  const { weightRows } = harness()
  const rows = weightRows.map(([id, name, weights]) => [id, name, weights]).sort(([a], [b]) => Number(a) - Number(b))
  assert.equal(createHash('sha256').update(JSON.stringify(rows)).digest('hex'),
    '8b78fa9e9ef9613e474e6e276827737999505f2a9cbd8d02815d7abab8086e11')
})

test('artifact profiles: every catalog ID and elemental form has bilingual, distinct, role-specific builds', () => {
  const { artifactProfiles, weightRows, t } = harness(), en = harness({ locale: 'en' }).t
  assert.equal(weightRows.length, 125)
  const ids = Array.from({ length: 150 }, (_, i) => i + 1).filter(n =>
    ![1, 4, 5, 7, 8, 9, 10, 11, 12, 13, 17, 18, 19, 28, 40, 117, 118, 134, 135, 138, 139, 141, 142, 144, 145, 146].includes(n))
  const forms = ['Pyro', 'Anemo', 'Hydro', 'Electro', 'Dendro', 'Cryo', 'Geo']
  const heroes = ids.map(i => ({ id: String(10000000 + i) }))
  for (const id of ['10000005', '10000007', '10000117', '10000118']) {
    heroes.push(...forms.map(element => ({ id, element })))
    assert.equal(artifactProfiles({ id }).length, 0)
  }
  const models = []
  for (const hero of heroes) {
    const options = artifactProfiles(hero)
    assert.ok(options.length >= 2, hero.id)
    assert.equal(new Set(options.map(p => p.id)).size, options.length, hero.id)
    assert.equal(new Set(options.map(p => JSON.stringify([p.weights, p.mains, p.set, p.model]))).size, options.length, hero.id)
    for (const p of options) {
      if (p.model) models.push(`${hero.id}:${p.model}`)
      assert.ok(Object.values(p.weights).some(w => w === 100), hero.id)
      for (const key of [p.label, p.reason, p.mains, p.set, p.condition]) {
        assert.ok(key && t(key) !== key && en(key) !== key && t(key) !== en(key), `${hero.id}:${key}`)
      }
    }
  }
  assert.deepEqual(models.sort(), ['10000120:flins', '10000122:nefer', '10000126:zibai', '10000133:sandrone', '10000150:odetteIce', '10000150:odetteWind'])
  assert.equal(artifactProfiles({ id: '10000075', name: '自定义' })[0].id, 'attack')
  assert.equal(artifactProfiles({ id: '99999999', name: '雷电将军' }).length, 0)
  for (const [id, names] of [[52, '爆发输出,超绽放,超激化'], [65, '超绽放,治疗辅助'], [30, '护盾辅助,爆发输出'],
    [119, '月绽放辅助,月绽放输出'], [150, '星扩散,星超导']]) {
    assert.equal(artifactProfiles({ id: String(10000000 + id) }).map(p => t(p.label)).join(','), names)
  }
})

test('artifact profiles: single-stat supports score their main, not the same main on a damage build', () => {
  const { artifactProfiles, rateArtifact } = harness()
  for (const [id, stat, full] of [[34, '防御力', 58.3], [67, '元素充能效率', 51.8], [131, '攻击力', 46.6], [140, '生命值', 46.6]]) {
    const [support, alternate] = artifactProfiles({ id: String(10000000 + id) })
    const sands = { pos: 3, level: 20, rarity: 5, main: prop(stat, `${full}%`),
      subs: [prop('生命值', '239'), prop('攻击力', '16'), prop('防御力', '19'), prop('元素精通', '40')] }
    assert.equal(rateArtifact(sands, support).score, 40, stat)
    const low = { ...sands, level: 0, main: prop(stat, `${full / 5}%`) }
    assert.equal(rateArtifact(low, support).score, 8)
    if (id !== 140) assert.equal(rateArtifact(sands, alternate).score, rateArtifact(low, alternate).score)
  }
})

test('artifact profiles: exclusive modifiers use target detail only and do not mutate defaults or alternate modes', () => {
  const { artifactProfiles, rateArtifact } = harness()
  const profiles = (id, constellation, name) => artifactProfiles({ id: String(10000000 + id), constellation: 6 },
    { panel: { constellation }, weapon: name ? { name } : null })
  assert.equal(profiles(133, 2)[0].weights.atk, 100)
  assert.equal(profiles(133, 0)[0].weights.atk, 85)
  assert.equal(profiles(133, null)[0].weights.atk, 85)
  assert.equal(profiles(120, 0, '血染荒城')[0].weights.er, 45)
  assert.equal(profiles(120, 0)[0].weights.er, 50)
  assert.equal(profiles(119, 0)[0].weights.cr ?? 0, 0)
  assert.equal(profiles(119, 0)[1].weights.atk, 50)
  assert.equal(profiles(119, 0)[1].weights.cd, 100)
  assert.equal(profiles(119, 0, '西风秘典')[0].weights.cr, 100)
  assert.equal(profiles(119, 0, '西风的回忆')[0].weights.cr ?? 0, 0)
  const raiden = profiles(52, 0)
  assert.equal(raiden[0].id, 'burst')
  assert.equal(rateArtifact(flower(10.5, 63), raiden[0]).score, 42)
  assert.equal(rateArtifact(flower(10.5, 63), raiden[1]).score, 21)
  assert.equal(rateArtifact(flower(10.5, 63), raiden[2]).score, 63)
})

const basePanel = { baseHp: 12000, hp: 18000, baseAtk: 900, atk: 1800, baseDef: 800, def: 1800,
  em: 0, cr: 65, cd: 200, er: 150, level: 90, constellation: 0, element: 'Cryo' }

function modelFixture(id, changes = {}) {
  const [name, element, weapon] = { 133: ['桑多涅', 'Cryo', '西风大剑'], 120: ['菲林斯', 'Electro', '西风长枪'],
    122: ['奈芙尔', 'Dendro', '西风秘典'], 126: ['兹白', 'Geo', '西风剑'], 150: ['奥黛塔', 'Cryo', '西风剑'] }[id]
  const hero = { id: String(10000000 + id), name, element, level: 90, constellation: 0 }
  const panel = { ...basePanel, element, ...changes }
  return { hero, detail: { id: hero.id, talents: [9, 9, 9], panel, weapon: { name: weapon }, artifacts: [] } }
}

test('artifact projection: only apply raw differences, not total ATK percentages or rounded score rolls', () => {
  const { projectPanel, rateArtifact } = harness()
  const sample = (atk, flat, cr, er) => rateArtifact({ ...flower(7, 21), subs: [prop('攻击力', atk), prop('攻击力', flat),
    prop('暴击率', cr), prop('元素充能效率', er)] }, 'attack')
  const old = sample('5%', '15', '4%', '12%'), next = sample('15%', '30', '10%', '6%')
  const panel = { ...basePanel, atk: 2100, cr: 98 }
  assert.deepEqual({ ...projectPanel(panel, old, next) }, { ...panel, atk: 2205, cr: 104, er: 144 })
  assert.equal(projectPanel({ ...panel, baseAtk: null }, old, next).atk, null)
  assert.equal(projectPanel({ ...panel, baseAtk: null }, old, old).atk, 2100)
  assert.equal(panel.atk, 2100)
  const main = (name, value) => rateArtifact({ ...flower(7, 21), pos: 4, main: prop(name, value) }, 'attack')
  const out = projectPanel(panel, main('防御力', '50%'), main('生命值', '40%'))
  assert.equal(out.def, 1400)
  assert.equal(out.hp, 22800)
})

test('artifact gain: six direct hits match hand-calculated ratios, cap conversions and reject unsupported contexts', () => {
  const { artifactProfiles, segmentGain } = harness()
  for (const [id, index, start, end, expected] of [
    [133, 0, {}, { atk: 1900 }, 7.8], [120, 0, { em: 144 }, { atk: 1900 }, 7.8],
    [122, 0, { em: 600 }, { em: 650 }, 13.2], [126, 0, {}, { def: 1900 }, 6.2],
    [150, 0, {}, { atk: 1900 }, 7.6], [150, 1, {}, { atk: 1900, em: 50 }, 17.5],
    [133, 0, { atk: 2000 }, { atk: 2100 }, 5], [126, 0, { cr: 98 }, { cr: 104 }, 1.4],
  ]) {
    const { hero, detail } = modelFixture(id, start), profile = artifactProfiles(hero, detail)[index]
    const estimate = (patch = {}) => segmentGain(profile, hero, detail, { ...detail.panel, ...patch })
    assert.equal(estimate(end).gain, expected, `${id} ${index}`)
    assert.equal(estimate().gain, 0)
    assert.equal(estimate({ cd: null }).gain, null)
    assert.equal(estimate({ em: -1 }).gain, null)
    assert.equal(estimate({ er: 188 }).gain, 0)
    detail.talents = [null, null, null]
    assert.equal(estimate(end).gain, null)
    detail.talents = [9, 9, 9]
    hero.constellation = 1
    assert.equal(estimate(end).reason, 'artConflict')
    detail.panel.constellation = 1
    assert.equal(estimate(end).reason, 'artConditions')
  }
  const { hero, detail } = modelFixture(133, { em: 90 })
  const profile = artifactProfiles(hero, detail)[0]
  assert.equal(segmentGain(profile, hero, detail, { ...detail.panel, atk: 1900 }).reason, 'artConversion')
  detail.panel.em = 144
  const counted = segmentGain(profile, hero, detail, { ...detail.panel, atk: 1900 })
  assert.equal(counted.panel.em, 152)
  assert.equal(counted.gain, 7.8)
  detail.weapon.name = '未核实的武器'
  assert.equal(segmentGain(profile, hero, detail, detail.panel).reason, 'artConversion')
  const nefer = modelFixture(122)
  assert.equal(segmentGain(artifactProfiles(nefer.hero, nefer.detail)[0], nefer.hero, nefer.detail, { ...nefer.detail.panel, em: 40 }).gain, null)
})

test('artifact tiers: dynamic outranks higher scores, only verified positive gains and recharge pass', () => {
  const { artifactChoices, artifactProfiles } = harness(), { hero, detail } = modelFixture(150, { cr: 105, em: 100 })
  const piece = (cr, cd, er = 10) => ({ ...flower(cr, 21), subs: [prop('暴击率', `${cr}%`), prop('暴击伤害', `${cd}%`),
    prop('元素充能效率', `${er}%`), prop('元素精通', '21')] })
  detail.artifacts = [piece(7, 21)]
  const heroes = [hero, { id: '2' }, { id: '3' }, { id: '4' }, { id: '5' }]
  const details = new Map([[hero.id, detail], ['2', { artifacts: [piece(17, 10)] }], ['3', { artifacts: [piece(10, 21.01)] }],
    ['4', { artifacts: [piece(7, 30, 5)] }], ['5', { artifacts: [piece(12, 25)] }]])
  const list = er => artifactChoices(heroes, details, hero, 1, artifactProfiles(hero, detail)[0], false, er).choices
  assert.equal(Array.from(list(''), c => c.owner.id).join(), '4,5,3,2')
  assert.equal(list()[0].tier, 'dynamic')
  assert.equal(list()[0].gain, 3)
  assert.equal(list()[2].gain, 0)
  assert.equal(list()[2].recommend, false)
  assert.ok(list()[3].gain < 0 && list()[3].diff > 0 && !list()[3].recommend)
  for (const v of ['99', '501', '-1', '1e2', 'xx']) assert.ok(list(v).every(c => !c.recommend && c.reason === 'artErInvalid'))
  assert.equal(list('100')[0].owner.id, '4')
  assert.equal(list('150')[0].owner.id, '5')
  assert.equal(list('500')[0].reason, 'artErLow')
  detail.panel.er = null
  assert.ok(list('120').every(c => !c.recommend && c.reason === 'artErUnknown'))
  detail.panel.cr = null
  assert.equal(list()[0].tier, 'score')
  detail.panel.constellation = 1
  assert.ok(list().every(c => c.tier === 'compare' && c.gain == null))
  delete detail.panel
  assert.equal(list()[0].tier, 'score')
  assert.ok(list('100').every(c => !c.recommend))
})

test('artifact tiers: set gains, unverified passives and damaged records never become score suggestions', () => {
  const { artifactChoices, artifactProfiles } = harness(), { hero, detail } = modelFixture(126, { em: 100 })
  const current = flower(3.5, 21, 'A'), piece = flower(10.5, 21, 'B')
  detail.artifacts = [current, { pos: 2, set: 'B' }]
  const heroes = [hero, { id: '1' }], details = new Map([[hero.id, detail], ['1', { artifacts: [piece] }]])
  const first = mode => artifactChoices(heroes, details, hero, 1, mode ?? artifactProfiles(hero, detail)[0], false).choices[0]
  assert.equal(first().tier, 'compare')
  assert.equal(first().reason, 'artNewSet')
  assert.equal(first().gain, null)
  assert.equal(first('attack').tier, 'compare')
  piece.set = 'C'
  assert.equal(first().tier, 'dynamic')
  assert.equal(first('attack').tier, 'score')
  detail.weapon.name = '未知转化'
  assert.equal(first().tier, 'compare')
  piece.subs.pop()
  assert.equal(first().gain, null)
  assert.equal(first().recommend, false)
})

function conversionCase() {
  const { artifactProfiles, artifactChoices } = harness(), { hero, detail } = modelFixture(133, { em: 165 })
  const current = flower(3.5, 21), next = flower(7, 21)
  current.subs[3] = prop('攻击力', '5%')
  next.subs[3] = prop('攻击力', '15%')
  detail.artifacts = [current]
  const details = new Map([[hero.id, detail], ['1', { artifacts: [next] }]])
  const first = (i = 0, limit = '') => artifactChoices([hero, { id: '1' }], details, hero, 1,
    artifactProfiles(hero, detail)[i], false, limit).choices[0]
  return { hero, detail, first, current, next }
}

test('artifact tiers: missing fields cannot turn an unverified conversion into a score suggestion', () => {
  const { detail, first } = conversionCase()
  detail.panel.em = 90
  assert.equal(first().tier, 'compare')
  detail.panel.cd = null
  assert.equal(first().reason, 'artConversion')
  assert.equal(first().tier, 'compare')
  detail.weapon.name = '未知转化'
  delete detail.panel
  assert.equal(first().tier, 'compare')
})

test('artifact projection: same gear projects the same ATK to EM change across models and partial panels', () => {
  const { detail, first } = conversionCase()
  assert.ok(Math.abs(first().panel.em - 172.2) < 1e-9)
  assert.equal(first(1).panel.em, first().panel.em)
  detail.talents[0] = null
  assert.equal(first().panel.em, first(1).panel.em)
  assert.equal(first().tier, 'compare')
  detail.talents[0] = 9
  detail.panel.cd = null
  assert.ok(Math.abs(first().panel.em - 172.2) < 1e-9)
  assert.equal(first().tier, 'score')
  detail.panel.em = 90
  assert.equal(first().panel?.em ?? null, null)
})

test('artifact tiers: decimal recharge threshold equality passes, but slightly higher targets still fail', () => {
  const { detail, first, current, next } = conversionCase()
  detail.panel.er = 110.1
  current.subs[3] = prop('元素充能效率', '4.5%')
  next.subs[3] = prop('元素充能效率', '5.8%')
  assert.equal(first(0, '111.4').tier, 'dynamic')
  assert.equal(first(0, '111.40001').reason, 'artErLow')
})

test('artifact tiers: no ATK cannot establish whether the shown EM includes a passive', () => {
  const { detail, first } = conversionCase()
  detail.panel.atk = null
  for (const em of [165, 210]) {
    detail.panel.em = em
    assert.equal(first().panel.em, null)
    assert.equal(first().reason, 'artConversion')
    assert.equal(first().tier, 'compare')
  }
})

test('artifact tiers: missing panel cannot bypass known model restrictions', () => {
  const { hero, detail, first } = conversionCase()
  delete detail.panel
  detail.talents = [1, 1, 1]
  assert.equal(first().tier, 'score')
  hero.level = 20
  assert.equal(first().tier, 'compare')
  hero.level = 90
  hero.element = 'Anemo'
  assert.equal(first().reason, 'artConditions')
})

test('artifact tiers: require current list context for modeled estimates', () => {
  const { hero, detail, first } = conversionCase()
  hero.constellation = null
  assert.equal(first().gain, null)
  detail.previous = true
  hero.constellation = 2
  delete detail.panel
  assert.equal(first().tier, 'compare')
})

test('artifact panel: a legacy Traveler must not borrow a later roster element', async () => {
  const hero = { id: '10000005', name: '旅行者', element: 'Geo' }
  const snapshot = { ...savedRoster, previous: true, characters: [hero], details: [gsDetail(hero.id)] }
  const { render, click, h, find } = gameView(() => ({ ...loadSaved, snapshots: [snapshot] }))
  render(); h.restore(); await settle(); click('圣遗物'); click('替换推荐：旅行者 · 死之羽')
  assert.equal(find('玩法')?.props.value, '')
})

test('artifact tiers: reject implausible stats instead of presenting extreme gains', () => {
  const { next, first } = conversionCase()
  next.subs[3] = prop('攻击力', '999999%')
  assert.equal(first().tier, 'compare')
  assert.equal(first().rating.score, null)
})

test('artifact panel: real stat deltas, overflow, recharge safety, mode changes and reset are local', async () => {
  const { hero, detail } = modelFixture(150, { cr: 98, em: 100 })
  const old = flower(3.5, 21), next = flower(9.5, 21)
  old.subs[3] = prop('元素充能效率', '12%')
  next.subs[3] = prop('元素充能效率', '6%')
  detail.artifacts = [old]
  const snapshot = { ...savedRoster, characters: [hero, { name: '安柏', id: '2' }], details: [detail, { id: '2', artifacts: [next] }] }
  const response = () => ({ ...loadSaved, snapshots: [snapshot] })
  const { render, h, click, change, find } = gameView(response)
  render(); h.restore(); await settle()
  const before = h.requests.length
  click('圣遗物'); click('替换推荐：奥黛塔 · 生之花')
  assert.match(text(render()), /自动推荐.*星扩散.*喵喵.*沙 \/ 杯 \/ 冠|自动推荐.*星扩散.*沙 \/ 杯 \/ 冠.*喵喵/)
  assert.match(text(render()), /面板变化.*有效暴击率.*98\.0%.*100\.0%.*溢出.*4\.0%/)
  assert.match(text(render()), /动态推荐.*破晓终奏.*星扩散.*预计单段收益.*\+1\.4%/)
  assert.match(text(render()), /充能下降.*循环/)
  change('最低充能效率', '160')
  assert.match(text(render()), /仅对比.*充能未达标/)
  assert.doesNotMatch(text(render()), /动态推荐/)
  click('死之羽'); assert.equal(find('最低充能效率').props.value, '160')
  click('生之花'); change('最低充能效率', '999')
  assert.equal(find('最低充能效率').props['aria-invalid'], true)
  click('星超导')
  assert.equal(find('最低充能效率').props.value, '')
  assert.match(text(render()), /手动选择.*星超导.*破晓终奏.*星超导/)
  assert.doesNotMatch(text(render()), /破晓终奏 · 星扩散/)
  change('最低充能效率', '140'); click('重置')
  assert.equal(find('最低充能效率').props.value, '')
  assert.equal(find('星扩散').props['aria-pressed'], true)
  assert.equal(h.requests.length, before)
  const en = gameView(response, fixture(), 'en')
  en.render(); en.h.restore(); await settle(); en.click('Artifacts'); en.click('Compare upgrades: 奥黛塔 · Flower')
  assert.match(text(en.render()), /Effective CRIT Rate.*Dynamic upgrade.*Stellar Swirl.*Estimated hit gain.*\+1\.4%/)
  assert.doesNotMatch(text(en.render()), /art[A-Z]|hit_odette/)
})

test('artifact panel: Kazuha defaults to EM support rather than Hyperbloom', async () => {
  const hero = { id: '10000047', name: '枫原万叶' }
  const snapshot = { ...savedRoster, characters: [hero], details: [gsDetail(hero.id)] }
  const { render, click, h, find } = gameView(() => ({ ...loadSaved, snapshots: [snapshot] }))
  render(); h.restore(); await settle(); click('圣遗物'); click('替换推荐：枫原万叶 · 死之羽')
  assert.equal(find('精通辅助').props['aria-pressed'], true)
  assert.equal(h.rateArtifact(flower(7, 60), 'support').score, 20)
})

test('artifact panel: no default for an unknown hero, manual scoring works and reset clears it', async () => {
  const details = savedRoster.details.map(d => ({ ...d, artifacts: [{ ...flower(7, 21), pos: 2, main: prop('攻击力', '311'),
    subs: [prop('暴击率', '7%'), prop('暴击伤害', '21%'), prop('元素精通', '21'), prop('防御力', '19')] }] }))
  const characters = savedRoster.characters.map(c => c.id === '1' ? { ...c, name: '未知角色' } : c)
  const { render, click, h, change, find } = gameView(() => ({ ...loadSaved, snapshots: [{ ...savedRoster, details, characters }] }))
  render(); h.restore(); await settle(); click('圣遗物')
  assert.match(text(render()), /替换推荐/)
  click('替换推荐：未知角色 · 死之羽')
  assert.equal(find('玩法').props.value, '')
  assert.doesNotMatch(text(render()), /推荐替换/)
  change('玩法', 'attack'); assert.match(text(render()), /建议保留/)
  click('生之花'); assert.match(text(render()), /未装备/)
  click('重置'); assert.equal(find('玩法').props.value, '')
})

test('Genshin: two steps, equipment filters and owner jump use the same detail batches', async () => {
  const replies = [gsList, batch('1', false), batch('2', true), finished]
  const { h, click, change, render } = gameView(() => replies.shift())
  await click('同步角色')
  click('武器')
  assert.equal(h.requests.length, 1)
  await click('更新详情')
  assert.equal(h.requests.length, 4)
  assert.deepEqual(h.requests[3].body, { accountRevision: rev1, action: 'finish', rosterId: rev2, cursor: rev1 })
  assert.deepEqual(h.requests[1].body, { accountRevision: rev1, rosterId: rev2, cursor: rev3 })
  assert.equal(h.requests[2].body.cursor, rev1)
  assert.equal(text(render()).match(/试作斩岩/g).length, 2)
  change('搜索武器', '西风')
  assert.doesNotMatch(text(render()), /试作斩岩/)
  click('圣遗物')
  assert.match(text(render()), /羽毛.*311.*7.0%/)
  change('部位', '1')
  assert.doesNotMatch(text(render()), /羽毛/)
  change('部位', '2')
  click('装备者：琴')
  assert.match(text(render()), /琴.*天赋.*1 \/ 8 \/ 9.*试作斩岩.*羽毛/)
  assert.equal(h.requests.length, 4)
})

test('Genshin: stopping detail sync discards the late batch and never requests another', async () => {
  const delayed = deferred()
  const { click, h, render } = gameView(r => r.path.endsWith('/characters') ? gsList : delayed.promise)
  await click('同步角色')
  const work = click('更新详情')
  click('停止')
  delayed.resolve(batch('1', false))
  await work
  click('武器')
  assert.doesNotMatch(text(render()), /试作斩岩/)
  assert.equal(h.requests.length, 2)
})

test('Genshin: manual approval resumes only one batch and pauses before the next', async () => {
  const replies = [gsList, { ...gsList, challenge: { version: 'gt3', expiresAt: Date.now() + 60000, challengeId: rev3 } }, batch('1', false), batch('2', true), finished]
  const { click, h, render } = gameView(() => replies.shift())
  await click('同步角色')
  await click('更新详情')
  assert.match(text(render()), /详情同步需要人工验证.*仅恢复本批/)
  click('武器')
  await nodes(render()).find(n => n.type?.name === 'CaptchaFrame').props.onResult(rev3, {})
  assert.equal(h.requests.length, 3)
  assert.match(text(render()), /1\s*\/\s*2.*试作斩岩/)
  await click('继续同步')
  assert.equal(h.requests.length, 5)
  assert.equal(h.requests[4].body.action, 'finish')
})

test('Genshin: a partial result pauses without mixing in-progress and saved equipment', async () => {
  const replies = [gsList, batch('1', false), batch('2', true), finished, { ...gsList, details: savedRoster.details, detailTime: 456, previous: true }, { ...batch('2', false), partial: true }]
  const { click, h, render } = gameView(() => replies.shift())
  await click('同步角色')
  assert.match(text(render()), /详情 0 \/ 2/)
  await click('更新详情')
  click('武器')
  await click('更新角色')
  assert.match(text(render()), /上次详情.*2 \/ 2/)
  await click('更新详情')
  assert.equal(h.requests.length, 6)
  assert.match(text(render()), /继续同步.*本轮.*1 \/ 2.*上次详情.*2 \/ 2.*装备者：琴.*装备者：安柏/)
})

test('Genshin: preview selects only this UID and game, rejects oversize or unrelated files without uploading', async () => {
  const { h, click, render } = gameView(r => r.path.endsWith('/characters') ? gsList :
    { ok: true, counts: { added: 1, conflicts: 0, duplicates: 0 }, previewId: rev1 })
  await click('同步角色')
  click('祈愿')
  function wishes() {
    const node = nodes(render()).find(n => n.type?.name === 'WishPanel')
    assert.ok(node)
    return h.render('wishes', () => node.type(node.props))
  }
  const select = async (obj, size = 123) => nodes(wishes()).find(n => n.props.type === 'file').props.onChange({
    target: { files: [{ size, text: async () => JSON.stringify(obj) }] },
  })
  const file = { info: { version: 'v4.2' }, hk4e: [{ uid: '500000002', list: ['other'] }], hkrpg: ['other'] }
  await select(file)
  assert.match(text(wishes()), /UID/)
  file.hk4e.push({ uid: 100000001, timezone: 8, list: [{ id: '1', private: 'other' }] })
  await select(file, 10485761)
  assert.match(text(wishes()), /10 MiB/)
  assert.equal(h.requests.length, 1)
  await select(file)
  assert.equal(h.requests[1].body.action, 'preview')
  assert.doesNotMatch(JSON.stringify(h.requests[1]), /other|500000002|hkrpg/)
  assert.match(text(wishes()), /新增 1/)
  assert.equal(h.requests.length, 2)
})

test('Genshin: an unsynced server never defaults to another archive when viewing or clearing wishes', async () => {
  const other = { uid: '500000002', region: 'cn_qd01' }
  const { h, click, change, render } = gameView(r => r.path.endsWith('/characters')
    ? { ok: true, profiles: [gsProfile, other], profile: null, accountRevision: rev1 }
    : { ok: true, profiles: [gsProfile], stats: { total: 1, pools: {} }, rows: [] })
  await click('同步角色')
  change('原神区服', other.uid)
  click('祈愿')
  const wishes = () => {
    const node = nodes(render()).find(n => n.type?.name === 'WishPanel')
    return h.render('wishes', () => node.type(node.props))
  }
  wishes(); h.loadWishes()
  await new Promise(resolve => setImmediate(resolve))
  assert.deepEqual(h.requests[1].body, { ...other, accountRevision: rev1, action: 'read', page: 0 })
  nodes(wishes()).find(n => text(n) === '清除此区服' && n.props.onClick).props.onClick()
  assert.match(text(wishes()), /500000002/)
  await nodes(wishes()).find(n => text(n) === '确认清除' && n.props.onClick).props.onClick()
  assert.deepEqual(h.requests[2].body, { ...other, accountRevision: rev1, action: 'clear' })
})

test('snapshots: restored server does not hide wishes of an unbound UID or authorize imports there', async () => {
  const historical = { region: 'cn_qd01', uid: '500000002' }
  const { h, click, render } = gameView(r => {
    if (r.body.action === 'read' && r.path.endsWith('/snapshots')) return loadSaved
    if (r.path.endsWith('/characters')) return gsList
    if (r.body.action === 'list') return { ok: true, profiles: [historical, gsProfile] }
    return { ok: true, stats: { total: 1, pools: {} }, rows: [] }
  })
  render(); h.restore(); await settle(); await click('更新角色'); click('祈愿')
  const wishes = () => {
    const node = nodes(render()).find(n => n.type?.name === 'WishPanel')
    return h.render('wishes', () => node.type(node.props))
  }
  const press = label => nodes(wishes()).find(n => text(n) === label && n.props.onClick).props.onClick()
  wishes(); h.loadWishes(); await settle()
  assert.equal(h.requests.at(-1).body.uid, gsProfile.uid)
  await press('选择本地档案')
  const picker = nodes(wishes()).find(n => n.props['aria-label'] === '本地祈愿档案')
  assert.equal(picker.props.value, 'cn_gf01:100000001')
  await picker.props.onChange({ target: { value: 'cn_qd01:500000002' } })
  await settle()
  assert.equal(h.requests.at(-1).body.uid, historical.uid)
  assert.equal(nodes(wishes()).some(n => n.props.type === 'file'), false)
  await press('清除此区服')
  assert.match(text(wishes()), /500000002/)
  await press('确认清除')
  assert.deepEqual(h.requests.find(r => r.body.action === 'clear').body, { action: 'clear', accountRevision: rev1, ...historical })
})

test('Genshin: distinguish absent equipment from empty slots and stale filters', async () => {
  const details = [{ id: '1', talents: [1, 2, 3], weapon: null, artifacts: null }, { id: '2', talents: [1, 2, 3], weapon: null, artifacts: [] }]
  const replies = [gsList, { ...batch('1', true), details }, { ...finished, snapshot: { ...savedRoster, details } }]
  const { click, render } = gameView(() => replies.shift())
  await click('同步角色')
  click('武器')
  assert.doesNotMatch(text(render()), /0 \/ 0/)
  await click('更新详情')
  assert.match(text(render()), /接口未提供/)
  assert.doesNotMatch(text(render()), /没有这类装备/)
  click('圣遗物')
  assert.match(text(render()), /接口未提供/)
})

test('Genshin: manual sync, local filters, same-profile stale data and account isolation', async () => {
  const profile = { uid: '100000001', region: 'cn_gf01', regionName: '天空岛', nickname: '旅人' }
  const second = { uid: '500000002', region: 'cn_qd01', regionName: '世界树', nickname: '旅行者' }
  const profiles = [profile, second]
  const characters = [
    { id: '1', name: '琴', level: 80, constellation: 0, friendship: 5, rarity: 5, element: 'Anemo' },
    { id: '2', name: '可莉', level: 90, constellation: 1, friendship: 8, rarity: 5, element: 'Pyro' },
  ]
  const status = fixture()
  const replies = [
    { ok: true, accountRevision: rev1, profiles, profile: null },
    { ok: true, accountRevision: rev1, profiles, profile: second, syncedAt: 123, characters },
    { ok: false, error: { code: 'verification', message: 'do not echo' } },
    { ok: false, error: { code: 'private' } },
  ]
  const h = harness({ respond: ({ method }) => method === 'GET' ? status : replies.shift() })
  const main = () => h.render('section', () => h.tree(status))
  const button = (view, label) => nodes(view).find(n => text(n) === label && n.type?.name === 'Button')
  const open = button(main(), '原神')
  assert.ok(open, 'roster tab')
  open.props.onClick()
  const roster = () => {
    const entry = nodes(main()).find(n => n.type?.name === 'GenshinRoster')
    return h.render(entry.props.key, () => entry.type(entry.props))
  }
  const change = (label, value) => nodes(roster()).find(n => n.props['aria-label'] === label).props.onChange({ target: { value } })
  const sync = () => (button(roster(), '同步角色') ?? button(roster(), '更新角色')).props.onClick()
  assert.ok(!nodes(main()).some(n => n.props.id === 'mys-settings'))
  assert.match(text(roster()), /同步角色/)
  assert.equal(h.requests.length, 0)
  await sync()
  assert.deepEqual(writes(h)[0], { path: '/api/mys/genshin/characters', method: 'POST', body: { accountRevision: rev1 } })
  assert.match(text(roster()), /世界树/)
  change('原神区服', second.uid)
  await sync()
  button(roster(), '角色').props.onClick()
  assert.deepEqual(writes(h)[1].body, { accountRevision: rev1, uid: second.uid, region: second.region })
  assert.match(text(roster()), /琴.*0 命.*好感 5/)
  change('搜索角色', '琴')
  assert.doesNotMatch(text(roster()), /可莉/)
  change('按元素筛选', 'Pyro')
  assert.match(text(roster()), /没有匹配/)
  change('搜索角色', '')
  assert.match(text(roster()), /可莉/)
  assert.equal(h.requests.length, 2)
  await sync()
  assert.match(text(roster()), /验证.*上次.*可莉/)
  assert.doesNotMatch(text(roster()), /do not echo/)
  await sync()
  assert.match(text(roster()), /战绩不可见.*上次同步.*可莉/)
  button(main(), '每日签到').props.onClick()
  assert.ok(launch(main(), h))
  button(main(), '原神').props.onClick()
  assert.match(text(roster()), /可莉/)
  change('原神区服', profile.uid)
  assert.doesNotMatch(text(roster()), /可莉|验证/)
  change('原神区服', second.uid)
  assert.match(text(roster()), /可莉/)
  status.accountRevision = rev2
  assert.doesNotMatch(text(roster()), /500000002/)
})

test('Genshin: account and coin summary belongs only to daily check-in', () => {
  const h = harness(), status = fixture()
  status.login.accountName = '旅行者测试'
  status.community.balance = { totalPoints: 1234, day: '2020-01-01' }
  const main = () => h.render('section', () => h.tree(status))
  const press = key => nodes(main()).find(n => n.type?.name === 'Button' && text(n) === h.t(key)).props.onClick()
  assert.match(text(main()), /旅行者测试.*已登录.*米游币余额.*1234/)
  press('rosterTab')
  assert.equal(nodes(main()).some(n => n.props.className === 'mys-overview'), false)
  assert.doesNotMatch(text(main()), /旅行者测试|已登录|米游币余额/)
  press('checkinTab')
  assert.match(text(main()), /旅行者测试.*已登录.*米游币余额.*1234/)
})

test('Genshin: show why sync is disabled and offer SMS login if only the record session expired', async () => {
  const status = fixture()
  status.running = true
  status.login.hasStoken = true
  const h = harness({ respond: ({ method }) => method === 'GET' ? status : { ok: false, error: { code: 'login' } } })
  const main = () => h.render('section', () => h.tree(status))
  nodes(main()).find(n => n.type?.name === 'Button' && text(n) === '原神').props.onClick()
  function roster() {
    const entry = nodes(main()).find(n => n.type?.name === 'GenshinRoster')
    return h.render(entry.props.key, () => entry.type(entry.props))
  }
  assert.match(text(roster()), /正在签到/)
  status.running = false
  await nodes(roster()).find(n => n.type?.name === 'Button' && text(n) === '同步角色').props.onClick()
  const login = nodes(roster()).find(n => n.type?.name === 'Button' && text(n) === h.t('relogin'))
  assert.equal(typeof login?.props.onClick, 'function')
  assert.equal(writes(h).length, 1)
})

test('Genshin: switching views during a pending save keeps failure feedback visible', async () => {
  const status = fixture()
  const h = harness({ respond: ({ method }) => method === 'GET' ? status : { ok: false, error: { code: 'config-conflict' } } })
  const main = () => h.render('section', () => h.tree(status))
  communityCheckbox(main(), h).props.onChange({ target: { checked: false } })
  nodes(main()).find(n => n.type?.name === 'Button' && text(n) === '原神').props.onClick()
  await h.tickSave()
  assert.ok(text(main()).includes(h.t('saveConflict')))
})

test('Genshin: logout unmounts old roster even when status refresh is offline', async () => {
  const before = fixture(), after = fixture(config(), rev1, rev2)
  after.login = { state: 'anonymous' }
  const h = harness({ respond: request => {
    if (request.path === '/api/mys/logout') return { ok: true, status: after, wishesWarning: true, rosterWarning: true }
    throw new Error('offline')
  } })
  const main = () => h.render('section', () => h.tree(before))
  const press = key => nodes(main()).find(n => n.type?.name === 'Button' && text(n) === h.t(key)).props.onClick()
  press('deleteLogin')
  assert.match(text(main()), /所有区服.*角色.*祈愿记录/)
  press('deleteConfirm')
  await new Promise(resolve => setImmediate(resolve))
  assert.deepEqual(h.requests.find(r => r.path.endsWith('/logout')).body, { accountRevision: rev1 })
  assert.match(text(main()), /角色.*清理失败/)
  assert.match(text(main()), /祈愿.*清理失败/)
  press('rosterTab')
  assert.equal(nodes(main()).some(n => n.type?.name === 'GenshinRoster'), false)
  assert.match(text(main()), /请先登录米游社/)
  assert.equal(nodes(main()).some(n => n.props.className === 'mys-overview'), false)
  assert.ok(nodes(main()).some(n => n.type?.name === 'Button' && text(n) === h.t('login')))
})

test('Genshin: a late settings reply cannot restore the previous account after SMS confirmation', async () => {
  const stale = deferred(), next = fixture(config(), rev1, rev2)
  const h = harness({ respond: ({ method }) => method === 'GET' ? next : stale.promise })
  const panel = h.createCheckinPanel({ initialStatus: fixture(), changed() {} })
  panel.patchDraft(draft => ({ ...draft, enabled: true }))
  const saving = h.tickSave()
  await new Promise(resolve => setImmediate(resolve))
  panel.accountConfirmed(next)
  assert.equal(panel.view().status.accountRevision, rev2)
  stale.resolve({ ok: true, status: fixture({ ...config(), enabled: true }, rev3, rev1) })
  await saving
  assert.equal(panel.view().status.accountRevision, rev2)
  assert.equal(panel.view().targets.accountRevision, rev2)
})

test('Genshin: signed out users see a localized login prompt without a request', () => {
  const h = harness({ locale: 'en' }), status = fixture()
  status.login = { state: 'anonymous' }
  const main = () => h.render('section', () => h.tree(status))
  const open = nodes(main()).find(n => n.type?.name === 'Button' && text(n) === 'Genshin Impact')
  assert.ok(open)
  open.props.onClick()
  assert.match(text(main()), /Overview.*Characters.*Weapons.*Artifacts.*Wishes/)
  assert.match(text(main()), /[Ss]ign in.*characters/)
  assert.equal(h.requests.length, 0)
})

test('targets and plan are visible before results; only advanced settings and diagnostics start closed', () => {
  const h = harness(), status = fixture()
  status.config.windows = [{ start: '09:00', end: '10:00' }]
  status.lastResult = { at: 123, date: '1970-01-01', reason: 'manual', results: [
    { game: 'genshin', label: '原神', outcome: 'signed', uid: '123456', totalDays: 2 },
    { game: 'starrail', label: '星穹铁道', outcome: 'error' },
  ] }
  status.lastError = { code: 'CAPTCHA', message: 'synthetic verification required' }
  const all = nodes(h.tree(status))
  const disclosures = all.filter((node) => node.type === 'details')
  const settings = disclosures.find((node) => text(node).includes(h.t('advanced')))
  const target = communityCheckbox(all, h)
  const start = all.find((node) => node.props?.type === 'time' && node.props.value === '09:00')
  assert.ok(target && start && !disclosures.some((node) => nodes(node).includes(target) || nodes(node).includes(start)))
  const account = disclosures.find((node) => nodes(node).some((item) => item.type?.name === 'Button' && text(item) === h.t('verify')))
  assert.ok(settings && account && settings !== account, 'settings and diagnostics have separate disclosures')
  assert.ok(!settings.props.open && !account.props.open)
  const tables = all.filter((node) => node.type === 'table')
  assert.equal(tables.length, 1, 'game results share one table')
  assert.match(text(tables[0]), /原神.*成功.*星穹铁道.*失败/)
  assert.ok(all.indexOf(target) < all.indexOf(start) && all.indexOf(start) < all.indexOf(tables[0]))
  assert.ok(all.indexOf(start) < all.indexOf(launch(all, h)) && all.indexOf(launch(all, h)) < all.indexOf(tables[0]))
  assert.ok(all.indexOf(tables[0]) < all.indexOf(account))
  const switches = all.filter((node) => node.type?.name === 'Switch' && node.props.label === h.t('enabled'))
  assert.equal(switches.length, 1)
  assert.ok(all.indexOf(switches[0]) < all.indexOf(tables[0]))
  assert.ok(!all.some((node) => node.type?.name === 'Button' && [h.t('taskPause'), h.t('taskResume')].includes(text(node))))
  const warning = all.find((node) => node.props?.['data-tone'] === 'warn' && text(node).includes(h.t('bannerCaptcha')))
  assert.ok(warning && all.indexOf(warning) < all.indexOf(tables[0]))
})

test('Dabieye is a row in the shared table even if no game has a result', () => {
  const h = harness(), status = fixture()
  status.community.lastResult = { at: Date.parse('2020-11-18T20:00:00Z'), day: '2020-11-19', ok: true, results: [{ gid: '5', label: '大别野', outcome: 'success' }] }
  for (const lastResult of [null, { at: 123, date: '1970-01-01', results: [{ game: 'genshin', label: '原神', outcome: 'signed' }] }]) {
    const view = h.tree({ ...status, lastResult })
    const tables = nodes(view).filter((node) => node.type === 'table')
    assert.equal(tables.length, 1)
    const body = nodes(tables[0]).find((node) => node.type === 'tbody')
    const item = nodes(body).find((node) => node.type?.name === 'CommunityResults')
    assert.ok(item, 'the community component is a child of the same table body')
    const row = item.type(item.props)
    assert.equal(row.type, 'tr')
    assert.match(text(row), /大别野.*2020-11-19 04:00:00.*历史记录.*接口已接受.*积分到账未独立验证/)
    assert.doesNotMatch(text(row), /米游币余额/)
    assert.match(text(body), lastResult === null ? /尚无游戏签到记录/ : /原神.*成功/)
  }
})

test('a newer Dabieye attempt supersedes yesterday’s success, even after interruption', () => {
  const h = harness(), status = fixture()
  status.community.lastResult = { at: Date.parse('2020-11-17T20:00:00Z'), day: '2020-11-18', ok: true, results: [{ gid: '5', outcome: 'success' }] }
  status.community.uncertainAttempt = { gid: '5', at: Date.parse('2020-11-18T20:00:00Z'), day: '2020-11-19' }
  for (const running of [false, true]) {
    status.community.running = running
    const entry = nodes(h.tree(status)).find((node) => node.type?.name === 'CommunityResults')
    const row = entry.type(entry.props)
    const badge = nodes(row).find((node) => node.type === 'span' && node.props['data-outcome'])
    assert.equal(badge.props['data-outcome'], running ? 'running' : 'unknown')
    assert.match(text(row), /2020-11-19 04:00:00/)
    assert.doesNotMatch(text(row), /接口已接受|积分到账未独立验证|2020-11-18/)
    // A combined run can still be in the game phase with a previous unresolved marker.
    assert.match(text(row), /先在米游社 App 核对/)
    if (running) {
      assert.equal(text(badge), '任务进行中')
      assert.match(text(row), /尚未确认/)
      assert.doesNotMatch(text(row), /结果不明|签到中/)
    }
  }
})

test('window editing explains automatic end-time adjustment in both languages', () => {
  for (const [locale, hint] of [['zh', /结束时间.*1 分钟/], ['en', /end time.*1 minute/]]) {
    const h = harness({ locale, keepPanel: true })
    const status = fixture({ ...config(), windows: [{ start: '09:00', end: '10:00' }] })
    const tree = h.tree(status)
    const times = (view) => nodes(view).filter((n) => n.props.type === 'time')
    times(tree)[0].props.onChange({ target: { value: '11:00' } })
    assert.equal(times(h.tree())[1].props.value, '11:01')
    assert.match(text(tree), hint)
  }
})

test('balance verification after an accepted Dabieye sign does not replace the sign outcome', () => {
  const h = harness(), status = fixture()
  status.community.lastResult = { ok: false, results: [{ gid: '5', outcome: 'success' }] }
  status.community.lastError = { code: 'captcha', message: 'synthetic verification' }
  const item = nodes(h.tree(status)).find((node) => node.type?.name === 'CommunityResults')
  assert.match(text(item.type(item.props)), /接口已接受.*余额.*人工验证.*积分到账未独立验证/)
})

test('an automatic plan is not shown as the next run while signed out or without targets', () => {
  const h = harness()
  const status = fixture({ ...config(), enabled: true })
  status.login = { state: 'anonymous' }
  status.schedule = { targetAt: Date.now() + 3600000, reason: 'window' }
  assert.match(text(h.tree(status)), /待登录/)
  assert.doesNotMatch(text(h.tree(status)), /下次执行/)
  const empty = fixture({ ...config([], false), enabled: true })
  assert.match(text(h.tree(empty)), /未选项目/)
})

test('the no-target hint focuses the visible targets without writing', () => {
  const h = harness()
  const all = nodes(h.tree(fixture(config([], false))))
  const button = all.find((node) => node.type?.name === 'Button' && text(node) === '查看签到项目')
  assert.ok(button)
  const group = all.find((node) => node.props.id === button.props['aria-controls'])
  assert.ok(group && communityCheckbox(group, h))
  assert.equal(group.props.tabIndex, -1)
  let focused = false
  group.props.ref.current = { focus: () => { focused = true } }
  button.props.onClick()
  assert.equal(focused, true)
  assert.deepEqual(writes(h), [])
})

test('game choices and their results use matching offline icons and preserve their labels', () => {
  const h = harness(), status = fixture()
  const ids = ['genshin', 'starrail', 'zzz', 'honkai3', 'tears', 'bh2']
  status.games = ids.map((id) => ({ id, label: `game-${id}` }))
  status.lastResult = { results: ids.map((game) => ({ game, outcome: 'signed' })) }
  const all = nodes(h.tree(status))
  function icon(parent) {
    const entry = nodes(parent).find((node) => node.type?.name === 'GameIcon')
    assert.ok(entry, 'a local game image accompanies each name')
    const img = entry.type(entry.props)
    assert.equal(img.props.alt, '')
    assert.match(img.props.src, /^data:image\//)
    return img.props.src
  }
  const sources = ids.map((id) => {
    const choice = all.find((n) => n.type === 'label' && text(n).includes(`game-${id}`))
    const result = all.find((n) => n.type === 'th' && text(n).trim() === id)
    assert.equal(icon(choice), icon(result))
    return icon(choice)
  })
  assert.equal(new Set(sources).size, ids.length)
  assert.deepEqual(h.requests, [])
})

test('visible account balance distinguishes missing, zero, stale and failed readings', () => {
  const h = harness(), status = fixture()
  const day = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Shanghai' }).format(new Date())
  const summary = () => text(nodes(h.tree(status)).find((n) => n.props.className === 'mys-overview'))
  assert.match(summary(), /尚无积分查询快照/)
  status.community.balance = { day, totalPoints: 0 }
  assert.match(summary(), /米游币余额.*0/)
  assert.doesNotMatch(summary(), /历史积分快照/)
  status.community.balanceError = { message: 'offline' }
  assert.match(summary(), /历史积分快照/)
  status.community.balanceError = null
  status.community.balance = { day: '2020-01-01', totalPoints: 57 }
  assert.match(summary(), /57.*历史积分快照/)
})

test('projects share one group and disable the sole manual action at the moment of edit', async () => {
  const h = harness({ keepPanel: true }), status = fixture()
  status.lastError = { code: 'RUN_FAILED', message: 'synthetic failure' }
  const tree = h.tree(status)
  const card = nodes(tree).find((node) => node.props?.title === '签到项目')
  assert.ok(card, '签到项目 card is visible')
  const rows = nodes(card).filter((node) => node.type === 'label' && node.props.className === 'mys-row')
  assert.deepEqual(rows.map((row) => {
    const control = nodes(row).find((node) => node.type === 'input' && node.props.type === 'checkbox')
    return control?.props['aria-label']
  }), ['原神', '星穹铁道', '大别野（米游币）'])
  const dabieye = communityCheckbox(card, h)
  assert.equal(dabieye.props.checked, true)
  const button = launch(tree, h)
  assert.equal(button.props.disabled, false)
  dabieye.props.onChange({ target: { checked: false } })
  assert.equal(communityCheckbox(h.tree(), h).props.checked, false)
  communityCheckbox(h.tree(), h).props.onChange({ target: { checked: true } })
  assert.equal(communityCheckbox(h.tree(), h).props.checked, true)
  await button.props.onClick()
  assert.deepEqual(writes(h), [], 'the pre-render click closure cannot bypass the debounce guard')
  const buttons = nodes(tree).filter((node) => node.type?.name === 'Button')
  assert.deepEqual(buttons.map(text).filter((label) => /立即.*签到|重试签到/.test(label)), ['立即签到'])
  assert.doesNotMatch(text(tree), /签到分区|立即社区签到/)
  assert.match(text(tree), /检测接口与登录/)
  const en = harness({ locale: 'en' })
  assert.match(text(en.tree(status)), /Check-in targets.*Dabieye \(coins\)/)
  assert.equal(text(launch(en.tree(status), en)), 'Check in now')
})

for (const [gameIds, dabieye] of [[['genshin'], true], [['genshin'], false], [[], true]]) {
  test(`manual button sends exactly one confirmed snapshot (${gameIds.length} games, community=${dabieye})`, async () => {
    const status = fixture(config(gameIds, dabieye))
    const h = harness({ respond: ({ method }) => method === 'GET' ? status : { ok: true, started: true } })
    const button = launch(h.tree(status), h)
    assert.equal(button.props.disabled, false)
    await button.props.onClick()
    assert.deepEqual(writes(h), [{ path: runPath, method: 'POST', body: { gameIds, dabieye, accountRevision: rev1 } }])
  })
}

test('an enabled button captured before a status refresh cannot post targets it did not show', async () => {
  const original = fixture(config(['genshin'], false)), fresh = fixture(config(['starrail'], true))
  const h = harness({ keepPanel: true, respond: ({ method }) => method === 'GET' ? fresh : { ok: true, started: true } })
  const stale = launch(h.tree(original), h)
  assert.equal(stale.props.disabled, false)
  await h.refreshPanel()
  await stale.props.onClick()
  assert.deepEqual(writes(h), [], 'stale button must not post the new, unseen target set')

  const updated = h.tree()
  assert.match(text(updated), /查看更新后的签到项目.*再次点击/)
  const current = launch(updated, h)
  assert.equal(current.props.disabled, false)
  await current.props.onClick()
  assert.deepEqual(writes(h), [{ path: runPath, method: 'POST', body: { gameIds: ['starrail'], dabieye: true, accountRevision: rev1 } }])
})

test('empty, loading, and Host-busy panels never send a check-in even if callback is invoked', async () => {
  for (const [status, hint] of [[fixture(config([], false)), /至少.*签到项目/], [null, /加载/], [{ ...fixture(), running: true }, /签到.*进行/]]) {
    const h = harness()
    const tree = h.tree(status)
    const button = launch(tree, h)
    assert.equal(button.props.disabled, true)
    assert.match(text(tree), hint)
    await button.props.onClick()
    assert.deepEqual(writes(h), [])
  }
})

test('old account can repair community credentials by SMS, and unified run still dispatches games', async () => {
  const status = fixture()
  status.community.capability = { available: false, reason: 'missing-mid' }
  const h = harness({ respond: ({ method }) => method === 'GET' ? status : { ok: true, started: true } })
  const tree = h.tree(status)
  assert.match(text(tree), /V2 社区凭据.*不影响游戏登录/)
  const repair = nodes(tree).find((node) => node.type?.name === 'Button' && text(node) === '重新登录')
  assert.equal(typeof repair?.props.onClick, 'function')
  repair.props.onClick()
  assert.equal(h.requests.length, 0, 'opening SMS repair sends nothing')
  await launch(tree, h).props.onClick()
  assert.deepEqual(writes(h), [{ path: runPath, method: 'POST', body: { gameIds: ['genshin'], dabieye: true, accountRevision: rev1 } }])
})

test('the Dabieye reward note shows the current account balance without replacing its acceptance caveat', () => {
  const h = harness(), status = fixture(), now = Date.now()
  const day = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now)
  status.community.lastResult = { at: now, day, ok: true, results: [{ gid: '5', outcome: 'success' }] }
  const notes = () => {
    const item = nodes(h.tree(status)).find((node) => node.type?.name === 'CommunityResults')
    return text(nodes(item.type(item.props)).filter((node) => node.type === 'td')[1])
  }
  assert.doesNotMatch(notes(), /米游币余额/)
  status.community.balance = { totalPoints: 1698, at: now, day }
  assert.match(notes(), /米游币余额：1698.*积分到账未独立验证/)
  assert.doesNotMatch(notes(), /历史|本次赚取/)
  status.community.balance.totalPoints = 0
  assert.match(notes(), /米游币余额：0/)
})

test('the historical coin balance stays labeled separately from acceptance, with query detail in the log', () => {
  const h = harness(), status = fixture()
  status.community.lastResult = { at: 123, ok: true, results: [{ gid: '5', label: '大别野', outcome: 'success', message: '合成结果' }] }
  status.community.balanceError = { message: '合成查询错误' }
  status.community.balance = { totalPoints: 1234, todayReceived: 10, todayRemaining: 0, at: 123, day: '2000-01-01' }
  const view = h.tree(status)
  const element = nodes(view).find((node) => ['CommunityResults', 'CommunityCard'].includes(node.type?.name))
  assert.ok(element, 'community result description is present')
  const content = text(element.type({ ...element.props, config: status.config }))
  assert.match(content, /接口已接受.*积分到账未独立验证/)
  const coins = nodes(view).find((node) => node.type?.name === 'CoinSnapshot')
  const snapshot = text(coins.type(coins.props))
  assert.match(content, /米游币余额：1234.*历史积分快照/)
  assert.doesNotMatch(content, /本次赚取|合成查询错误/)
  assert.match(snapshot, /积分查询失败/)
  assert.match(snapshot, /历史.*快照/)
  assert.match(snapshot, /1234/)
  assert.doesNotMatch(snapshot, /本次赚取|每日上限|今日余额|签到分区/)
})

test('save queue serializes requests and coalesces queued submissions to the latest snapshot', async () => {
  const h = harness(), a = deferred(), c = deferred(), startedA = deferred(), startedC = deferred(), sent = []
  assert.equal(typeof h.createConfigSaveQueue, 'function', 'config queue is independently testable')
  const queue = h.createConfigSaveQueue({ initial: fixture(), changed() {}, save(next, revision) {
    sent.push({ next, revision })
    const first = sent.length === 1
    if (first) startedA.resolve()
    else startedC.resolve()
    return first ? a.promise : c.promise
  } })
  const first = queue.submit(config(['genshin'], false))
  await startedA.promise
  void queue.submit(config([], false))
  void queue.submit(config(['starrail'], true))
  assert.equal(sent.length, 1)
  assert.equal(sent[0].revision, rev1)
  a.resolve(fixture(config(['genshin'], false), rev2))
  await startedC.promise
  assert.equal(sent.length, 2)
  assert.deepEqual(sent[1], { next: config(['starrail'], true), revision: rev2 })
  assert.equal(queue.view().pending, true)
  c.resolve(fixture(config(['starrail'], false), rev3))
  await first
  assert.equal(queue.view().pending, false)
  assert.deepEqual(queue.view().confirmed.config, config(['starrail'], false))
})

test('new debounce immediately blocks run through superseded success, failed save and polling; recovery uses normalized confirmation', async () => {
  const a = deferred(), b = deferred(), c = deferred(), startedA = deferred(), status = fixture()
  let saves = 0
  const h = harness({ respond(request) {
    if (request.path === savePath) {
      if (saves === 0) startedA.resolve()
      return [a.promise, b.promise, c.promise][saves++]
    }
    if (request.path === runPath) return { ok: true, started: true }
    return saves < 2 ? status : fixture(config(['genshin', 'starrail'], true), rev2)
  } })
  assert.equal(typeof h.createCheckinPanel, 'function', 'panel request controller is present')
  const panel = h.createCheckinPanel({ initialStatus: status, changed() {} })
  const edit = (key, value) => panel.patchDraft((next) => { next.games[key] = value; return next })
  edit('starrail', true)
  const saveA = h.tickSave()
  await startedA.promise
  edit('genshin', false)
  assert.equal(panel.view().runBlocked, 'saving')
  a.resolve({ ok: true, status: fixture(config(['genshin', 'starrail'], true), rev2) }); await saveA
  assert.equal(panel.view().runBlocked, 'saving', 'A does not unlock while B is still in debounce')
  assert.equal(panel.view().draft.games.genshin, false)
  await panel.runNow(panel.view().targets)
  const saveB = h.tickSave()
  b.resolve({ ok: false, error: { code: 'save-refused', message: 'synthetic save rejection' } }); await saveB
  await panel.refresh()
  assert.equal(panel.view().runBlocked, 'saveFail')
  assert.equal(panel.view().draft.games.genshin, true, 'failed full draft is discarded')
  await panel.runNow(panel.view().targets)
  assert.equal(writes(h).filter((r) => r.path === runPath).length, 0)
  edit('starrail', true)
  const saveC = h.tickSave()
  c.resolve({ ok: true, status: fixture(config(['starrail'], false), rev3) }); await saveC
  assert.deepEqual(writes(h).filter((r) => r.path === savePath).map((r) => r.body.configRevision), [rev1, rev2, rev2])
  assert.equal(panel.view().draft.community.enabled, false)
  await panel.runNow(panel.view().targets)
  assert.deepEqual(writes(h).filter((r) => r.path === runPath), [{ path: runPath, method: 'POST', body: { gameIds: ['starrail'], dabieye: false, accountRevision: rev1 } }])
})

test('status GET started before save cannot resurrect the old confirmed selection after save', async () => {
  const old = deferred(), original = fixture(), updated = fixture(config(['starrail'], false), rev2)
  let reads = 0
  const h = harness({ respond(request) {
    if (request.path.endsWith('/status')) return ++reads === 1 ? old.promise : updated
    if (request.path === savePath) return { ok: true, config: updated.config, status: updated }
    return { ok: true, started: true }
  } })
  assert.equal(typeof h.createCheckinPanel, 'function', 'panel request controller is present')
  const panel = h.createCheckinPanel({ initialStatus: original, changed() {} })
  const stale = panel.refresh()
  panel.patchDraft(() => updated.config)
  await h.tickSave()
  old.resolve(original); await stale
  assert.equal(panel.view().draft.games.genshin, false)
  await panel.runNow(panel.view().targets)
  assert.deepEqual(writes(h).filter((r) => r.path === runPath), [{ path: runPath, method: 'POST', body: { gameIds: ['starrail'], dabieye: false, accountRevision: rev1 } }])
})

test('targets-changed enters refresh, prevents duplicates, and never retries the rejected write', async () => {
  const status = fixture(), start = deferred(), refresh = deferred(), refreshStarted = deferred()
  const h = harness({ respond: ({ method }) => {
    if (method !== 'GET') return start.promise
    refreshStarted.resolve()
    return refresh.promise
  } })
  assert.equal(typeof h.createCheckinPanel, 'function', 'panel request controller is present')
  const panel = h.createCheckinPanel({ initialStatus: status, changed() {} })
  const first = panel.runNow(panel.view().targets)
  assert.equal(panel.view().runBlocked, 'runBusy')
  await panel.runNow(panel.view().targets)
  start.resolve({ ok: false, started: false, error: { code: 'targets-changed', message: '已保存的签到项目已变更，请刷新后再试' } })
  await refreshStarted.promise
  assert.equal(panel.view().runIssue, 'targetsChanged')
  await panel.runNow(panel.view().targets)
  assert.deepEqual(h.requests.map((r) => r.path), [runPath, '/api/mys/status'])
  refresh.resolve(fixture(config([], false))); await first
  assert.equal(panel.view().runBlocked, 'noTargets')
  assert.equal(writes(h).length, 1)
})

test('failed status read blocks stale targets until a successful read', async () => {
  const status = fixture()
  let online = false
  const h = harness({ respond() {
    if (!online) throw new Error('Synthetic Host outage')
    return status
  } })
  assert.equal(typeof h.createCheckinPanel, 'function', 'panel request controller is present')
  const panel = h.createCheckinPanel({ initialStatus: status, changed() {} })
  await panel.refresh()
  assert.equal(panel.view().runBlocked, 'runOffline')
  await panel.runNow(panel.view().targets)
  assert.deepEqual(writes(h), [])
  online = true
  await panel.refresh()
  assert.equal(panel.view().runBlocked, null)
})

const legacyStatus = { ...fixture(), checkinProtocol: undefined, configRevision: undefined, accountRevision: undefined,
  config: { ...config(), community: { enabled: true, gids: ['2'] } } }

test('legacy Host status with gid 2 disables settings and action, including direct invocation of old callbacks', async () => {
  const status = fixture()
  const h = harness({ keepPanel: true, respond: () => legacyStatus })
  const old = h.tree(status), staleButton = launch(old, h)
  const staleSwitch = communityCheckbox(old, h)
  await h.refreshPanel()
  const legacy = h.tree()
  assert.match(text(legacy), /宿主端.*不兼容/)
  assert.equal(launch(legacy, h).props.disabled, true)
  for (const control of nodes(legacy).filter((node) => node.type === 'input' || node.type?.name === 'Switch')) assert.equal(control.props.disabled, true)
  staleSwitch.props.onChange({ target: { checked: false } })
  await staleButton.props.onClick()
  assert.deepEqual(writes(h), [])
})

test('a Host rollback after a compatible read never receives a legacy config write or replay', async () => {
  const h = harness({ keepPanel: true, respond: ({ method, path }) => method === 'GET' ? legacyStatus
    : path === savePath ? { error: 'not found' } : { ok: true, config: legacyStatus.config } })
  const tree = h.tree(fixture())
  communityCheckbox(tree, h).props.onChange({ target: { checked: false } })
  await h.tickSave()
  assert.deepEqual(writes(h).map((r) => r.path), [savePath])
  assert.equal(launch(h.tree(), h).props.disabled, true)
  assert.match(text(h.tree()), /宿主端.*不兼容/)
})

test('a competing save seen mid-edit cannot rebase or replay a stale draft; review latest before running', async () => {
  const status = fixture(), current = fixture(config(['genshin'], false), rev2)
  const h = harness({ keepPanel: true, respond: ({ method, body }) => method === 'GET' ? current
    : body.configRevision === rev1 ? { ok: false, error: { code: 'config-conflict' } } : { ok: true, status, config: status.config } })
  const first = h.tree(status), old = launch(first, h)
  nodes(first).find((node) => node.type === 'label' && node.props?.children?.[0] === h.t('timezone')).props.children[1].props.onChange({ target: { value: 'UTC' } })
  await h.refreshPanel()
  await h.tickSave()
  assert.deepEqual(writes(h).map(({ path, body }) => [path, body.configRevision, body.config.community.enabled]), [[savePath, rev1, true]])
  assert.match(text(h.tree()), /已放弃.*重新应用/)
  assert.equal(communityCheckbox(h.tree(), h).props.checked, false)
  await old.props.onClick()
  assert.equal(writes(h).length, 1)
  assert.equal(launch(h.tree(), h).props.disabled, true)
})

test('unchanged targets do not let a stale account render dispatch; fresh click binds new account', async () => {
  const old = fixture(), newer = fixture(old.config, rev1, rev2)
  const h = harness({ keepPanel: true, respond: ({ method }) => method === 'GET' ? newer : { ok: true, started: true } })
  const stale = launch(h.tree(old), h)
  await h.refreshPanel()
  await stale.props.onClick()
  assert.deepEqual(writes(h), [])
  assert.match(text(h.tree()), /登录账号.*变更.*再次点击/)
  await launch(h.tree(), h).props.onClick()
  assert.deepEqual(writes(h).map(({ body }) => body), [{ gameIds: ['genshin'], dabieye: true, accountRevision: rev2 }])
})

test('independent records show business date and time, and account coins have their own heading', () => {
  const h = harness(), status = fixture(), at = Date.parse('2020-11-18T20:00:00Z')
  status.timezone = 'UTC'
  status.lastResult = { at, date: '2020-11-18', ok: true, results: [] }
  status.community.lastResult = { at, day: '2020-11-19', ok: true, results: [] }
  const view = h.tree(status)
  assert.ok(nodes(view).find((node) => node.type === 'h2' && text(node) === '最近签到'))
  assert.match(text(view), /游戏：.*2020.11.18.*20:00:00.*UTC.*历史记录/)
  const item = nodes(view).find((node) => node.type?.name === 'CommunityResults')
  const community = item.type(item.props)
  assert.match(text(community), /大别野.*2020.11.19.*04:00:00.*Asia\/Shanghai.*历史记录/)
  assert.match(text(view), /分别记录.*不一定.*同一轮/)
  const snapshot = nodes(view).find((node) => node.type?.name === 'CoinSnapshot')
  assert.ok(nodes(snapshot.type(snapshot.props)).find((node) => node.type === 'h4' && text(node) === '账号米游币快照'))
})

test('the coin snapshot appears once inside the collapsed account diagnostics log section', () => {
  const h = harness(), status = fixture()
  status.community.balance = { totalPoints: 1698, todayReceived: 30, todayRemaining: 0, at: 123, day: '1970-01-01' }
  const all = nodes(h.tree(status))
  const snapshots = all.filter((node) => node.type?.name === 'CoinSnapshot')
  assert.equal(snapshots.length, 1)
  const logs = all.find((node) => node.props?.title === h.t('logs'))
  assert.ok(nodes(logs).includes(snapshots[0]))
  const diagnostics = all.find((node) => node.type === 'details' && nodes(node).includes(logs))
  assert.ok(diagnostics && !diagnostics.props.open)
  assert.match(text(snapshots[0].type(snapshots[0].props)), /1698.*30.*剩余.*0.*查询时间/)
})

test('both game CAPTCHA codes and skipped-only community verification offer manual App guidance', () => {
  const h = harness()
  for (const code of ['CAPTCHA', 'CAPTCHA_REQUIRED']) {
    const status = fixture()
    status.lastError = { code, message: 'stop' }
    status.community.lastError = { code: 'captcha', message: 'also stop' }
    status.community.lastResult = { ok: false, results: [{ gid: '5', outcome: 'skipped' }] }
    const view = h.tree(status)
    assert.match(text(view), /米游社 App.*手动.*验证/)
    const item = nodes(view).find((node) => node.type?.name === 'CommunityResults')
    const community = item.type(item.props)
    assert.match(text(community), /米游社 App.*手动处理/)
    assert.equal(nodes(community).find((node) => node.type === 'span' && text(node) === '未执行')?.props['data-outcome'], 'skipped')
    status.community.lastError = null
    status.community.lastResult.results[0].outcome = 'captcha'
    assert.match(text(item.type(item.props)), /米游社 App.*手动处理/)
    status.community.lastResult.results[0].outcome = 'unknown'
    assert.match(text(item.type(item.props)), /结果不明.*先在米游社 App 核对/)
  }
})

for (const [reachable, sessionValid, expected] of [[null, undefined, /尚未登录，无法检测/], [false, null, /网络不可达/], [true, true, /接口可用，登录有效/], [true, false, /接口可用，但登录无效/]]) {
  test(`read-only verification is categorized by reachable=${reachable}, sessionValid=${sessionValid}`, async () => {
    const h = harness({ respond: () => ({ ok: true, reachable, sessionValid, message: 'synthetic check' }) })
    const status = fixture()
    await nodes(h.tree(status)).find((node) => node.type?.name === 'Button' && text(node) === '检测接口与登录').props.onClick()
    assert.match(text(h.tree(status)), expected)
  })
}

test('check-in controls stay local and use installed theme tokens, with target heading and description association', () => {
  const h = harness()
  assert.deepEqual(h.imports, ['react'])
  const view = h.tree(fixture()), card = nodes(view).find((node) => node.props?.title === '签到项目')
  const wrapper = card.type(card.props)
  for (const key of ['aria-labelledby', 'aria-describedby']) assert.ok(nodes(wrapper).find((node) => node.props?.id && node.props.id === wrapper.props[key]))
  assert.match(source, /var\(--dsw-alias-switch-thumb\)/)
  assert.match(source, /var\(--ds-font-family-code\)/)
  assert.match(source, /var\(--dsw-alias-state-warn-label\)/)
  assert.doesNotMatch(source, /--dsw-alias-state-warning-primary|--dsw-font-mono/)
})

test('real Host stops a competing client observed during debounce, refreshes authoritative scope, and never retries', async (t) => {
  const oldHome = process.env.DSH_HOME
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'mys-client-conflict-'))
  process.env.DSH_HOME = home
  const originalFetch = globalThis.fetch
  let externalCalls = 0
  globalThis.fetch = async () => { externalCalls++; throw new Error('External requests are forbidden') }
  const routes = new Map()
  const service = new MysService({ timeout: () => () => {}, connection: { fetch: { register(route) {
    routes.set(route.path, route)
    return () => routes.delete(route.path)
  } } } })
  t.after(() => {
    service.dispose()
    globalThis.fetch = originalFetch
    if (oldHome === undefined) delete process.env.DSH_HOME
    else process.env.DSH_HOME = oldHome
    assert.equal(externalCalls, 0)
  })
  const respond = async ({ method, path, body }) => {
    assert.ok(routes.has(path), `Unregistered Host route: ${path}`)
    return (await routes.get(path).fetch(new Request(`http://offline.invalid${path}`, {
      method, ...(method === 'POST' && { body: JSON.stringify(body), headers: { 'content-type': 'application/json' } }),
    }))).json()
  }
  const original = await respond({ method: 'GET', path: '/api/mys/status' })
  const enabled = await respond({ method: 'POST', path: savePath, body: { config: { community: { enabled: true } }, configRevision: original.configRevision } })
  assert.equal(enabled.ok, true)
  const a = harness({ respond, keepPanel: true }), b = harness({ respond, keepPanel: true })
  const aRendered = a.tree(enabled.status), bRendered = b.tree(enabled.status)
  nodes(aRendered).find((node) => node.type === 'label' && node.props?.children?.[0] === a.t('timezone')).props.children[1].props.onChange({ target: { value: 'UTC' } })
  communityCheckbox(bRendered, b).props.onChange({ target: { checked: false } })
  await b.tickSave()
  await a.refreshPanel()
  await a.tickSave()
  assert.match(text(a.tree()), /已放弃.*重新应用/)
  assert.equal(communityCheckbox(a.tree(), a).props.checked, false)
  assert.equal(service.statusPayload().config.community.enabled, false)
  assert.deepEqual(writes(a).map((r) => r.path), [savePath])
  assert.equal(writes(a)[0].body.configRevision, enabled.status.configRevision)
  assert.equal(launch(a.tree(), a).props.disabled, true)
})


const communityCaptchaPath = '/api/mys/community/captcha'
const gt3Widget = { challengeId: rev2, version: 'gt3', config: { captchaId: 'test-site', challenge: 'test-challenge' }, expiresAt: Date.now() + 120000 }
const gt3Result = { geetest_challenge: 'test-challenge-final', geetest_validate: 'test-validate', geetest_seccode: 'test-validate|jordan' }
const communityWidget = (view) => nodes(view).find((node) => node.type?.name === 'CommunityCaptcha')

test('only a pending community challenge mounts the official verification control near results', () => {
  const h = harness(), status = fixture()
  assert.equal(communityWidget(h.tree(status)), undefined)
  status.community = { ...status.community, running: true, captcha: gt3Widget }
  status.running = true
  const tree = h.tree(status)
  const entry = communityWidget(tree)
  assert.ok(entry, 'pending community run should present a verification action')
  const view = entry.type(entry.props)
  assert.match(text(view), /大别野.*人工验证/)
  const frame = nodes(view).find((node) => node.type?.name === 'CaptchaFrame')
  assert.equal(frame?.props.challenge.challengeId, rev2)
  assert.match(text(h.tree(status)), /正在|进行中/)
  assert.equal(h.requests.length, 0, 'render does not submit any proof')
  assert.equal(communityWidget(h.tree(fixture())), undefined)
})

test('community proof is posted once and status is reread after submission', async () => {
  const h = harness({ respond: (request) => request.path === communityCaptchaPath ? { ok: true } : fixture() })
  const status = fixture()
  status.community.captcha = gt3Widget
  const entry = communityWidget(h.tree(status))
  assert.ok(entry)
  const frame = nodes(entry.type(entry.props)).find((node) => node.type?.name === 'CaptchaFrame')
  await frame.props.onResult(rev1, gt3Result)
  await Promise.all([frame.props.onResult(rev2, gt3Result), frame.props.onResult(rev2, gt3Result)])
  await frame.props.onResult(rev2, gt3Result)
  assert.deepEqual(h.requests, [
    { path: communityCaptchaPath, method: 'POST', body: { action: 'solve', challengeId: rev2, result: gt3Result } },
    { path: '/api/mys/status', method: 'GET' },
  ])
})

test('cancel posts no proof and ignores subsequent widget results for that challenge', async () => {
  const h = harness({ respond: (request) => request.path === communityCaptchaPath ? { ok: true } : fixture() })
  const status = fixture()
  status.community.captcha = gt3Widget
  const entry = communityWidget(h.tree(status))
  assert.ok(entry)
  const children = nodes(entry.type(entry.props))
  const frame = children.find((node) => node.type?.name === 'CaptchaFrame')
  const cancel = children.find((node) => node.type?.name === 'Button' && text(node) === '取消验证')
  assert.ok(cancel)
  await cancel.props.onClick()
  await frame.props.onResult(rev2, gt3Result)
  assert.deepEqual(writes(h), [{ path: communityCaptchaPath, method: 'POST', body: { action: 'cancel', challengeId: rev2 } }])
})


test('proof processing never presents a historical acceptance as the current outcome', () => {
  const h = harness(), status = fixture()
  status.community.verificationChecking = true
  status.community.lastResult = { ok: true, results: [{ gid: '5', outcome: 'success' }] }
  const row = nodes(h.tree(status)).find((node) => node.type?.name === 'CommunityResults')
  const description = text(row.type(row.props))
  assert.match(description, /正在核验/)
  assert.doesNotMatch(description, /接口已接受/)
})


test('MiHoYo Journal uses the same name in the sidebar, page heading and prompts in both languages', () => {
  for (const locale of ['zh', 'en']) {
    const h = harness({ locale })
    assert.equal(h.t('panel'), 'MiHoYo Journal')
    assert.equal(text(nodes(h.tree(fixture())).find(node => node.type === 'h1')).trim(), 'MiHoYo Journal')
    assert.match(h.t('badgeOpen'), /MiHoYo Journal/)
    assert.match(h.t('communityVerifyBadge'), /MiHoYo Journal/)
  }
})

test('a pending community challenge is discoverable outside the check-in panel', async () => {
  const h = harness({ respond: (req) => {
    assert.equal(req.query, '?purpose=attention')
    return { ok: true, lastError: null, communityVerificationExpiresAt: Date.now() + 60000 }
  } })
  assert.equal(h.badge(), null)
  await h.tickBadge()
  assert.match(text(h.badge()), /大别野.*侧栏.*MiHoYo Journal/)
})
