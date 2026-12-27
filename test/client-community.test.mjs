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
    createAppearanceQueue: typeof createAppearanceQueue === 'function' && createAppearanceQueue,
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
  const document = { baseURI: 'http://offline.invalid/' }
  const layout = new Map()
  const unmount = key => { layout.get(key)?.forEach(effect => effect.cleanup?.()); layout.delete(key); viewStates.delete(key) }
  let state = null, viewKey, rosterEffect, wishEffect, restoreEffect
  let rosterEffects = [], lastRosterEffects = []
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
    useLayoutEffect(fn, deps) {
      if (fn.name === 'restoreSnapshots') return React.useEffect(fn)
      if (!state || viewKey === 'appearance') return
      if (!layout.has(viewKey)) layout.set(viewKey, [])
      const effects = layout.get(viewKey), index = hookIndex++
      const previous = effects[index]
      if (previous && deps?.every((value, i) => Object.is(value, previous.deps[i]))) return
      previous?.cleanup?.()
      effects[index] = { deps, cleanup: fn() }
    },
    useEffect: (fn, deps) => {
      if (fn.name === 'disarmDelete') return React.useLayoutEffect(fn, deps)
      if (renderingBadge) badgeEffect ??= fn
      if (viewKey === rev1) {
        rosterEffect = fn
        if (fn.name !== 'restoreSnapshots') rosterEffects.push({ fn, deps })
      }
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
    document, URL, Date, Intl, structuredClone,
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
      if (key === rev1) rosterEffects = []
      if (!viewStates.has(key)) viewStates.set(key, [])
      state = viewStates.get(key)
      try { return fn() } finally { state = null; viewKey = undefined }
    },
    // Commit passive effects after the test has attached the rendered detail ref.
    flushRosterEffects() {
      rosterEffects.forEach(({ fn, deps }, i) => {
        const previous = lastRosterEffects[i]?.deps
        if (!previous || previous.length !== deps?.length || !deps.every((value, j) => Object.is(value, previous[j]))) fn()
      })
      lastRosterEffects = rosterEffects
    },
    expireRoster(advance = () => {}) {
      const dispose = rosterEffect()
      const timer = [...timers.values()].find(item => item.delay > 100000 && item.delay <= 120000)
      assert.ok(timer)
      advance()
      timer.fn()
      dispose()
    },
    document, timers, unmount, panel: () => viewStates.get('section').find(item => item?.runNow && item.refresh),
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

const appearancePath = '/api/mys/config/appearance'
const editable = theme => ({ theme, canEdit: true })

test('appearance: last intent and stale GET', async () => {
  const h = harness(), first = deferred(), last = deferred(), started = deferred(), sent = []
  assert.equal(typeof h.createAppearanceQueue, 'function')
  const q = h.createAppearanceQueue({ initial: editable('furina'), changed() {}, write(body) {
    sent.push(body)
    if (sent.length === 1) return first.promise
    started.resolve()
    return last.promise
  } })
  const before = q.beginRead()
  const drained = q.choose('breeze')
  q.choose('starlight'); q.choose('compact')
  assert.equal(sent.length, 1)
  assert.equal(q.view().theme, 'compact')
  assert.equal(q.view().feedback, 'saving')
  q.observe(q.beginRead(), editable('furina'))
  first.resolve({ ok: true, appearance: editable('breeze') })
  await started.promise
  assert.equal(q.view().theme, 'compact')
  const during = q.beginRead()
  last.resolve({ ok: true, appearance: editable('compact') })
  await drained
  q.observe(before, editable('furina'))
  q.observe(during, editable('breeze'))
  assert.deepEqual(sent.map(x => [x.expectedTheme, x.theme]), [['furina', 'breeze'], ['breeze', 'compact']])
  assert.equal(q.view().theme, 'compact')
  assert.equal(q.view().feedback, 'saveOk')
  const stale = q.beginRead()
  q.observe(q.beginRead(), editable('starlight'))
  q.observe(stale, editable('compact'))
  assert.equal(q.view().theme, 'starlight')
  assert.equal(q.view().feedback, null)
})

test('appearance: lost reply and read only', async () => {
  const h = harness(), reply = deferred(), sent = []
  const q = h.createAppearanceQueue({ initial: editable('breeze'), changed() {}, write(body) {
    sent.push(body)
    return reply.promise
  } })
  const pending = q.choose('compact')
  q.choose('starlight')
  const stale = q.beginRead()
  reply.reject(new Error('offline'))
  await pending
  q.observe(stale, editable('breeze'))
  assert.equal(q.view().feedback, 'themeUnconfirmed')
  assert.equal(q.view().canEdit, false)
  await q.choose('furina')
  q.observe(q.beginRead(), editable('compact'))
  assert.equal(q.view().theme, 'compact')
  assert.equal(q.view().feedback, 'themeFailed', 'latest intent was not written')
  assert.equal(q.view().canEdit, true)
  await q.choose('unknown')
  for (const [appearance, theme] of [[{ theme: 'breeze', canEdit: false }, 'breeze'], [editable('unknown'), 'furina'], [undefined, 'furina']]) {
    q.observe(q.beginRead(), appearance)
    assert.equal(q.view().theme, theme)
    assert.equal(q.view().canEdit, false)
    await q.choose('compact')
  }
  assert.equal(sent.length, 1, 'no automatic retry, invalid selection or stale callbacks')
  assert.equal(q.view().feedback, 'themeUpgrade', 'a host downgrade explains why changing the theme is disabled')
})

test('appearance: an incomplete acknowledgment is not a confirmed save', async () => {
  const q = harness().createAppearanceQueue({ initial: editable('compact'), changed() {},
    write: () => ({ ok: true, appearance: { theme: 'furina' } }),
  })
  await q.choose('furina')
  assert.equal(q.view().feedback, 'themeUnconfirmed')
  q.observe(q.beginRead(), editable('furina'))
  assert.deepEqual({ ...q.view() }, { theme: 'furina', canEdit: true, feedback: null })
})

test('appearance: a conflict matching the latest preview is already synced, not saved here or retried', async () => {
  const reply = deferred(), sent = []
  const q = harness().createAppearanceQueue({ initial: editable('furina'), changed() {}, write(body) {
    sent.push(body.theme)
    return reply.promise
  } })
  const drained = q.choose('breeze')
  q.choose('compact')
  reply.resolve({ ok: false, error: { code: 'appearance-conflict' }, appearance: editable('compact') })
  await drained
  assert.deepEqual({ ...q.view() }, { theme: 'compact', canEdit: true, feedback: null })
  q.observe(q.beginRead(), editable('compact'))
  await q.choose('compact')
  assert.equal(q.view().feedback, null)
  assert.deepEqual(sent, ['breeze'])
})

test('appearance: conflict uses host value, rejection uses confirmed value, neither replays a queued choice', async () => {
  for (const [reply, theme, feedback, canEdit] of [
    [{ ok: false, error: { code: 'appearance-conflict' }, appearance: editable('compact') }, 'compact', 'themeConflict', true],
    [{ ok: false, error: { code: 'appearance-save-failed' }, appearance: editable('compact') }, 'furina', 'themeFailed', true],
    [{ ok: false, error: { code: 'appearance-readonly' }, appearance: { theme: 'furina', canEdit: false } }, 'furina', 'themeLocked', false],
    [{ ok: true, appearance: { theme: 'breeze', canEdit: false } }, 'breeze', 'themeLocked', false],
  ]) {
    const sent = []
    const q = harness().createAppearanceQueue({ initial: editable('furina'), changed() {}, write(body) {
      sent.push(body)
      return sent.length === 1 ? reply : null
    } })
    const drained = q.choose('breeze')
    q.choose('starlight')
    await drained
    assert.deepEqual({ ...q.view() }, { theme, feedback, canEdit })
    q.observe(q.beginRead(), { theme, canEdit })
    assert.equal(q.view().feedback, feedback)
    assert.equal(sent.length, 1)
  }
})

test('appearance: only current status reads can sync theme, never account or check-in receipts', async () => {
  const initialStatus = { ...fixture(), appearance: editable('breeze') }
  const updated = { ...fixture(config([], false), rev2), appearance: editable('breeze') }
  const poll = deferred(), accountPoll = deferred()
  const reads = [poll.promise, accountPoll.promise, { ...updated, appearance: editable('compact') }]
  const h = harness({ respond: ({ path }) => {
    if (path === savePath) return { ok: true, status: updated }
    if (path === appearancePath) return { ok: false, error: { code: 'appearance-conflict' }, appearance: editable('starlight') }
    if (path === '/api/mys/status') return reads.shift()
    throw new Error(path)
  } })
  const panel = h.createCheckinPanel({ initialStatus, changed() {} })
  assert.equal(typeof panel.chooseTheme, 'function')
  const stale = panel.refresh()
  panel.patchDraft(() => updated.config)
  await panel.chooseTheme('furina')
  assert.deepEqual(writes(h), [{ path: appearancePath, method: 'POST', body: { expectedTheme: 'breeze', theme: 'furina' } }])
  assert.equal(panel.view().appearance.feedback, 'themeConflict')
  assert.equal(panel.view().saveFeedback, 'saving')
  poll.resolve(initialStatus); await stale
  assert.equal(panel.view().appearance.theme, 'starlight')
  await h.tickSave()
  assert.equal(panel.view().appearance.theme, 'starlight')
  assert.equal(panel.view().saveFeedback, null)
  panel.accountConfirmed({ ...updated, accountRevision: rev3 })
  assert.equal(panel.view().appearance.theme, 'starlight')
  await panel.refresh()
  accountPoll.resolve(initialStatus)
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(panel.view().appearance.theme, 'compact')
  assert.deepEqual(writes(h).map(r => r.path), [appearancePath, savePath])
})

function appearancePanel(h, status) {
  const main = () => h.render('section', () => h.tree(status))
  const gear = () => nodes(main()).find(n => n.props['aria-haspopup'] === 'dialog' && n.props['aria-label'] === h.t('pluginSettings'))
  const dialog = () => {
    const entry = nodes(main()).find(n => n.type?.name === 'AppearanceDialog')
    return entry && h.render('appearance', () => entry.type(entry.props))
  }
  const radios = () => nodes(dialog()).filter(n => n.type === 'input' && n.props.type === 'radio')
  return { main, gear, dialog, radios }
}

const navButtons = tree => nodes(tree).filter(n => n.type === 'nav').flatMap(n => nodes(n).filter(b => 'aria-pressed' in b.props))
const tabLabel = button => text(button.props.children).trim()
const tab = (tree, label) => navButtons(tree).find(n => tabLabel(n) === label)

function gamePicker(h, main) {
  const entry = nodes(main()).find(n => n.type?.name === 'GamePicker')
  assert.ok(entry, 'game picker in the journal')
  const controls = nodes(h.render('game-picker', () => entry.type(entry.props)))
  return { trigger: controls.find(n => n.props['aria-haspopup'] === 'menu'), menu: controls.find(n => n.props.role === 'menu'),
    choices: controls.filter(n => n.props.role === 'menuitemradio') }
}
function chooseGame(h, main, label = h.t('rosterTab')) {
  gamePicker(h, main).trigger.props.onClick()
  const choice = gamePicker(h, main).choices.find(item => tabLabel(item) === label)
  assert.ok(choice && !choice.props.disabled, `available game: ${label}`)
  choice.props.onClick()
}

test('journal nav: guest and keyboard', () => {
  const h = harness()
  const { main } = appearancePanel(h, { ...fixture(), login: { state: 'anonymous' } })
  const picker = () => gamePicker(h, main)
  assert.deepEqual(navButtons(main()).map(tabLabel), [])
  const { trigger } = picker()
  assert.equal(tabLabel(trigger), '签到')
  assert.equal(trigger.props['aria-expanded'], false)
  let focused
  trigger.props.ref.current = { focus() { focused = 'trigger' } }
  trigger.props.onKeyDown({ key: 'ArrowDown', preventDefault() {} })
  const { choices, menu } = picker()
  assert.equal(picker().trigger.props['aria-expanded'], true)
  assert.deepEqual(choices.map(tabLabel), ['签到', '原神', '崩坏：星穹铁道 即将开放', '绝区零 即将开放'])
  assert.deepEqual(choices.map(item => !!item.props.disabled), [false, false, true, true])
  assert.deepEqual(choices.filter(n => n.props['aria-checked']).map(tabLabel), ['签到'])
  const options = choices.filter(item => !item.props.disabled).map((_, i) => ({ focus() { focused = i } }))
  const key = (key, i) => menu.props.onKeyDown({ key, target: options[i], currentTarget: { querySelectorAll: () => options }, preventDefault() {}, stopPropagation() {} })
  key('ArrowUp', 0); assert.equal(focused, 1)
  key('ArrowDown', 1); assert.equal(focused, 0)
  key('Escape', 0); assert.equal(focused, 'trigger')
  assert.equal(picker().menu, undefined)
  assert.deepEqual(navButtons(main()).map(tabLabel), [])
  chooseGame(h, main)
  assert.equal(tabLabel(picker().trigger), '原神')
  assert.equal(picker().menu, undefined)
  assert.deepEqual(navButtons(main()).map(tabLabel), ['概览', '角色', '武器', '圣遗物', '培养', '祈愿'])
  const buttons = navButtons(main())
  assert.equal(buttons.length, 6)
  assert.ok(buttons.every(b => b.props['aria-label'].includes('原神')))
  const active = () => navButtons(main()).filter(n => n.props['aria-pressed']).map(tabLabel)
  assert.deepEqual(active(), ['概览'])
  const children = buttons.map((_, i) => ({ focus: () => { focused = i } }))
  buttons[0].props.onKeyDown({ key: 'ArrowLeft', preventDefault() {}, currentTarget: { parentElement: { children } } })
  assert.equal(focused, 5)
  assert.deepEqual(active(), ['祈愿'])
  buttons[5].props.onKeyDown({ key: 'ArrowRight', preventDefault() {}, currentTarget: { parentElement: { children } } })
  assert.equal(focused, 0)
  assert.deepEqual(active(), ['概览'])
  tab(main(), '培养').props.onClick()
  assert.deepEqual(active(), ['培养'])
  assert.match(text(main()), /请先登录米游社/)
  picker().trigger.props.onClick()
  assert.deepEqual(picker().choices.filter(n => n.props['aria-checked']).map(tabLabel), ['原神'])
  picker().choices[0].props.onClick()
  assert.deepEqual(navButtons(main()).map(tabLabel), [])
  chooseGame(h, main)
  assert.deepEqual(active(), ['概览'])
  assert.deepEqual(h.requests, [])
})

test('theme shell: a preview keeps the active roster, pending check-in draft and filters', async () => {
  const status = { ...fixture(), appearance: editable('furina') }
  const { main, h, render, change, find, click } = gameView(r => r.path === appearancePath ? { ok: true, appearance: editable(r.body.theme) } : gsList, status)
  const { gear, radios } = appearancePanel(h, status)
  chooseGame(h, main, h.t('checkinTab'))
  communityCheckbox(main(), h).props.onChange({ target: { checked: false } })
  const draft = structuredClone(h.panel().view().draft)
  chooseGame(h, main)
  tab(main(), h.t('gsCharacters')).props.onClick()
  await click('同步角色')
  change('搜索角色', '安柏')
  const roster = () => nodes(main()).find(n => n.type?.name === 'GenshinRoster')
  const before = roster()
  assert.equal(nodes(render()).some(n => n.type === 'nav'), false)
  gear().props.onClick()
  await radios()[2].props.onChange()
  assert.equal(roster().props.key, before.props.key)
  assert.equal(roster().props.page, 'gsCharacters')
  assert.equal(roster().props.theme, 'starlight')
  assert.equal(find('搜索角色').props.value, '安柏')
  assert.deepEqual(h.panel().view().draft, draft)
  assert.deepEqual(writes(h).map(r => r.path), ['/api/mys/genshin/characters', appearancePath])
})

test('theme shell: external changes wait for both SMS and community verification to finish', async () => {
  const initial = { ...fixture(), appearance: editable('breeze'), login: { state: 'expired' } }
  let latest = initial
  const h = harness({ respond: () => latest })
  const { main, gear } = appearancePanel(h, initial)
  const sms = () => nodes(main()).find(n => n.type?.name === 'SmsDialog')
  nodes(main()).find(n => n.props.onClick && text(n) === h.t('relogin')).props.onClick()
  sms().props.controller.setPhone('123')
  latest = { ...initial, appearance: editable('compact') }
  await h.panel().refresh()
  assert.equal(gear().props.disabled, true)
  assert.equal(main().props['data-mys-theme'], 'breeze')
  assert.equal(sms().props.session.phone, '123')
  latest = { ...initial, community: { ...initial.community, captcha: gt3Widget }, appearance: editable('starlight') }
  await h.panel().refresh()
  sms().props.controller.cancel()
  assert.equal(gear().props.disabled, true)
  assert.equal(main().props['data-mys-theme'], 'breeze')
  assert.equal(communityWidget(main()).props.challenge.expiresAt, gt3Widget.expiresAt)
  latest = { ...latest, community: initial.community }
  await h.panel().refresh()
  assert.equal(gear().props.disabled, false)
  assert.equal(main().props['data-mys-theme'], 'starlight')
  assert.deepEqual(writes(h), [])
})

test('theme shell: external changes preserve a live character challenge and its original expiry', async () => {
  const status = { ...fixture(), appearance: editable('breeze') }
  const challenge = { challengeId: rev3, version: 'gt3', expiresAt: Date.now() + 120000 }
  const { h, main, render, click } = gameView(r => r.body.action === 'cancel' ? { cancelled: true, ok: true } : { ...gsList, challenge }, status)
  const { gear } = appearancePanel(h, status)
  await click('同步角色')
  const frame = () => nodes(render()).find(n => n.type?.name === 'CaptchaFrame')
  const before = frame()
  assert.equal(gear().props.disabled, true)
  status.appearance = editable('compact')
  await h.panel().refresh()
  assert.equal(main().props['data-mys-theme'], 'breeze')
  assert.equal(frame().props.key, before.props.key)
  assert.equal(frame().props.challenge.expiresAt, challenge.expiresAt)
  assert.equal(nodes(main()).find(n => n.type?.name === 'GenshinRoster').props.theme, 'breeze')
  await click('取消验证'); render()
  assert.equal(main().props['data-mys-theme'], 'compact')
  assert.deepEqual(writes(h).map(r => r.body.action), [undefined, 'cancel'])
})

test('theme shell: clearing wishes holds the skin until cancellation or unmount, never deletes on a theme change', async () => {
  const status = { ...fixture(), appearance: editable('compact') }
  const { h, main, render, click } = gameView(r => r.path.endsWith('/snapshots') ? loadSaved : { ok: true, stats: { total: 1, pools: {} }, rows: [] }, status)
  const { gear } = appearancePanel(h, status)
  render(); h.restore(); await settle(); click('祈愿')
  const wishes = () => {
    const entry = nodes(render()).find(n => n.type?.name === 'WishPanel')
    return h.render('wishes', () => entry.type(entry.props))
  }
  const press = key => nodes(wishes()).find(n => n.props.onClick && text(n) === h.t(key)).props.onClick()
  wishes(); h.loadWishes(); await settle()
  press('wishClear'); wishes()
  assert.equal(gear().props.disabled, true)
  status.appearance = editable('starlight'); await h.panel().refresh()
  assert.equal(main().props['data-mys-theme'], 'compact')
  press('wishCancel'); wishes()
  assert.equal(main().props['data-mys-theme'], 'starlight')
  press('wishClear'); wishes()
  assert.equal(gear().props.disabled, true)
  h.unmount('wishes')
  assert.equal(gear().props.disabled, false)
  assert.deepEqual(writes(h).map(r => [r.path, r.body.action]), [['/api/mys/genshin/snapshots', 'read'], ['/api/mys/genshin/wishes', 'read']])
})

test('theme shell: an external theme neither moves nor extends a six-second logout confirmation', async () => {
  const status = { ...fixture(), appearance: editable('furina') }
  const h = harness({ respond: () => ({ ...status, appearance: editable('compact') }) })
  const { main, gear } = appearancePanel(h, status)
  const button = key => nodes(main()).find(n => n.props.onClick && text(n) === h.t(key))
  button('deleteLogin').props.onClick()
  assert.ok(button('deleteConfirm'))
  const timer = [...h.timers.values()].find(item => item.delay === 6000)
  assert.ok(timer)
  await h.panel().refresh()
  assert.equal(gear().props.disabled, true)
  assert.equal(main().props['data-mys-theme'], 'furina')
  assert.deepEqual([...h.timers.values()], [timer])
  timer.fn()
  assert.ok(button('deleteLogin'))
  assert.equal(main().props['data-mys-theme'], 'compact')
  assert.deepEqual(writes(h), [])
})

test('theme shell: a pending pointer press can be cancelled without moving the danger button or confirming anything', async () => {
  const h = harness({ respond: () => ({ ...fixture(), appearance: editable('compact') }) })
  const { main } = appearancePanel(h, { ...fixture(), appearance: editable('furina') })
  const root = main()
  assert.equal(typeof root.props.onPointerDownCapture, 'function')
  const events = new Map()
  const target = { closest: () => target, ownerDocument: { defaultView: {
    addEventListener(name, fn) { events.set(name, fn) }, removeEventListener(name) { events.delete(name) },
  } } }
  root.props.onPointerDownCapture({ target, button: 0 })
  await h.panel().refresh()
  assert.equal(main().props['data-mys-theme'], 'furina')
  events.get('pointercancel')({ type: 'pointercancel', target })
  assert.equal(main().props['data-mys-theme'], 'compact')
  assert.equal(events.size, 0)
  assert.deepEqual(writes(h), [])
})

test('theme shell: an input blur during a press keeps protection until pointerup or window blur', async () => {
  for (const end of ['pointerup', 'blur']) {
    const h = harness({ respond: () => ({ ...fixture(), appearance: editable('compact') }) })
    const { main } = appearancePanel(h, { ...fixture(), appearance: editable('breeze') })
    const events = new Map()
    const owner = {
      addEventListener(name, fn, capture) { events.set(name, { fn, capture }) },
      removeEventListener(name) { events.delete(name) },
    }
    const target = { closest: () => target, ownerDocument: { defaultView: owner } }
    main().props.onPointerDownCapture({ target, button: 0 }); main()
    const blur = events.get('blur')
    if (blur.capture) blur.fn({ type: 'blur', target: { tagName: 'INPUT' } })
    await h.panel().refresh()
    assert.equal(main().props['data-mys-theme'], 'breeze')
    events.get(end).fn({ type: end, target: end === 'blur' ? owner : target })
    assert.equal(main().props['data-mys-theme'], 'compact')
    assert.equal(events.size, 0)
    assert.deepEqual(writes(h), [])
  }
})

test('theme shell: the visible project stays anchored after a remote layout change', async () => {
  const h = harness({ respond: () => ({ ...fixture(), appearance: editable('starlight') }) })
  const { main } = appearancePanel(h, { ...fixture(), appearance: editable('furina') })
  const page = main()
  assert.equal(typeof page.props.onScroll, 'function')
  let top = 18
  const anchor = { getBoundingClientRect: () => ({ top, bottom: top + 34 }) }
  const root = { scrollTop: 190, contains: el => el === anchor, getBoundingClientRect: () => ({ top: 10, bottom: 530 }), querySelectorAll: () => [anchor] }
  page.props.ref.current = root
  page.props.onScroll({ currentTarget: root })
  top = 135
  await h.panel().refresh(); main()
  assert.equal(root.scrollTop, 307)
})

test('theme shell: a focused tab scrolled offscreen must not pull the records back to the top', async () => {
  for (const visible of [false, true]) {
    const h = harness({ respond: () => ({ ...fixture(), appearance: editable('starlight') }) })
    const { main } = appearancePanel(h, { ...fixture(), appearance: editable('furina') })
    const page = main()
    let top = 18, tabTop = 60, calls = 0
    const anchor = { getBoundingClientRect: () => ({ top, bottom: top + 34 }) }
    const tab = {
      closest: () => null, getBoundingClientRect: () => ({ top: tabTop, bottom: tabTop + 40 }),
      scrollIntoView() { calls++; root.scrollTop = 0 },
    }
    const root = { scrollTop: 0, contains: el => el === anchor || el === tab,
      getBoundingClientRect: () => ({ top: 10, bottom: 530 }), querySelectorAll: () => [anchor] }
    page.props.ref.current = root
    h.document.activeElement = tab
    page.props.onFocusCapture?.({ currentTarget: root, target: tab })
    root.scrollTop = 710
    tabTop = visible ? 60 : -650
    page.props.onScroll({ currentTarget: root })
    top = 135; tabTop = -80
    await h.panel().refresh(); main()
    assert.equal(calls, visible ? 1 : 0)
    if (!visible) assert.equal(root.scrollTop, 827)
    assert.equal(h.document.activeElement, tab)
  }
})

test('appearance: dialog remains open for guest previews, restores default and drains after Escape', async () => {
  const pending = deferred()
  const h = harness({ respond: ({ body }) => body.theme === 'compact' ? pending.promise : { ok: true, appearance: editable(body.theme) } })
  const { main, gear, dialog, radios } = appearancePanel(h, { ...fixture(), login: { state: 'anonymous' }, appearance: editable('breeze') })
  assert.ok(gear(), 'plugin settings button')
  gear().props.onClick()
  assert.equal(dialog().props['aria-modal'], true)
  assert.deepEqual(radios().map(n => n.props.value), ['furina', 'breeze', 'starlight', 'compact'])
  assert.ok(radios().every(n => n.props.name && n.props.name === radios()[0].props.name && !n.props.disabled))
  assert.deepEqual(radios().map(n => n.props.checked), [false, true, false, false])
  assert.match(text(dialog()), /沫芒水镜.*芙宁娜.*默认.*风色手记.*星轨夜航.*极简工作台/)
  const drained = radios()[3].props.onChange()
  assert.equal(main().props['data-mys-theme'], 'compact')
  assert.ok(nodes(dialog()).some(n => n.props.role === 'status' && text(n).includes(h.t('saving'))))
  nodes(dialog()).find(n => n.type?.name === 'Button' && text(n) === h.t('themeReset')).props.onClick()
  assert.equal(radios()[0].props.checked, true)
  dialog().props.onKeyDown({ key: 'Escape', preventDefault() {}, stopPropagation() {} })
  assert.equal(dialog(), undefined)
  pending.resolve({ ok: true, appearance: editable('compact') })
  await drained
  assert.equal(main().props['data-mys-theme'], 'furina')
  gear().props.onClick()
  assert.ok(radios()[0].props.checked)
  assert.match(text(dialog()), /已保存/)
  assert.deepEqual(h.requests, [
    { method: 'POST', path: appearancePath, body: { theme: 'compact', expectedTheme: 'breeze' } },
    { method: 'POST', path: appearancePath, body: { theme: 'furina', expectedTheme: 'compact' } },
  ])
})

test('appearance: first read shows a neutral placeholder instead of painting the default theme', async () => {
  const h = harness({ keepPanel: true, respond: () => ({ ...fixture(), appearance: editable('starlight') }) })
  const loading = h.tree()
  assert.equal(loading.props['aria-busy'], true)
  assert.match(text(loading), /读取手记设置/)
  assert.equal(loading.props['data-mys-theme'], undefined)
  assert.ok(!nodes(loading).some(n => n.type === 'input'))
  assert.ok(!nodes(loading).some(n => n.type?.name === 'Button' && text(n) === h.t('runNow')))
  const panel = h.createCheckinPanel({ changed() {} })
  assert.equal(panel.view().runBlocked, 'runLoading')
  await panel.runNow(panel.view().targets)
  assert.deepEqual(writes(h), [])
  await h.refreshPanel()
  assert.equal(h.tree().props['data-mys-theme'], 'starlight')
  assert.deepEqual(writes(h), [])
})

test('appearance: legacy and read-only hosts explain disabled controls in English without disabling check-in', async () => {
  for (const [appearance, theme, hint] of [[undefined, 'furina', /upgrade the/i], [{ theme: 'compact', canEdit: false }, 'compact', /read.only/i]]) {
    const h = harness({ locale: 'en' })
    const { main, gear, dialog, radios } = appearancePanel(h, { ...fixture(), appearance })
    assert.equal(main().props['data-mys-theme'], theme)
    assert.equal(launch(main(), h).props.disabled, false)
    gear().props.onClick()
    assert.match(text(dialog()), /Furina.*Breeze.*Starlight.*Compact/)
    assert.match(text(dialog()), hint)
    for (const radio of radios()) {
      assert.equal(radio.props.disabled, true)
      await radio.props.onChange()
    }
    assert.deepEqual(writes(h), [])
  }
})

test('appearance: failures stay visible after closing settings without exposing host text', async () => {
  const reply = deferred()
  const h = harness({ respond: () => reply.promise })
  const { main, gear, dialog, radios } = appearancePanel(h, { ...fixture(), appearance: editable('starlight') })
  gear().props.onClick()
  const pending = radios()[1].props.onChange()
  nodes(dialog()).find(n => n.props['aria-label'] === h.t('themeClose')).props.onClick()
  reply.resolve({ ok: false, error: { code: 'appearance-save-failed', message: 'SECRET' }, appearance: editable('starlight') })
  await pending
  assert.equal(main().props['data-mys-theme'], 'starlight')
  assert.ok(nodes(main()).some(n => n.props.role === 'status' && /主题.*未保存.*重新选择/.test(text(n))))
  assert.doesNotMatch(text(main()), /SECRET/)
  assert.equal(writes(h).some(r => r.path === savePath), false)
})

test('appearance: every choice includes a decorative layout preview and text, with a keyboard path back to close', () => {
  const h = harness()
  const { gear, dialog } = appearancePanel(h, { ...fixture(), appearance: editable('compact') })
  gear().props.onClick()
  const modal = dialog()
  const labels = nodes(modal).filter(n => n.type === 'label')
  assert.equal(labels.length, 4)
  for (const label of labels) {
    assert.ok(nodes(label).some(n => n.type === 'svg' && n.props['aria-hidden']))
    assert.ok(nodes(label).some(n => n.type === 'input'))
    assert.ok(text(label).length > 10)
  }
  let focused
  const items = [0, 1, 2].map(i => ({ focus: () => { focused = i } }))
  const tab = { key: 'Tab', currentTarget: { querySelectorAll: () => items }, preventDefault() {} }
  modal.props.onKeyDown({ ...tab, target: items[2] })
  assert.equal(focused, 0)
  modal.props.onKeyDown({ ...tab, shiftKey: true, target: items[0] })
  assert.equal(focused, 2)
})

async function rosterWidget(reply, ttl = 120000) {
  const profile = { uid: '100000001', regionName: '天空岛', region: 'cn_gf01' }
  const challenge = { challengeId: rev3, version: 'gt3', expiresAt: Date.now() + ttl, config: { captchaId: 'site', challenge: 'widget-id' } }
  const status = fixture()
  const base = { ok: true, accountRevision: rev1, profile, profiles: [profile] }
  const h = harness({ respond: ({ path }) => path.endsWith('/characters') ? { ...base, challenge } : reply })
  const main = () => h.render('section', () => h.tree(status))
  const button = (view, key) => nodes(view).find(n => n.type?.name === 'Button' && text(n) === h.t(key))
  chooseGame(h, main)
  const render = () => {
    const entry = nodes(main()).find(n => n.type?.name === 'GenshinRoster')
    return h.render(entry.props.key, () => entry.type(entry.props))
  }
  await button(render(), 'rosterSync').props.onClick()
  const widget = () => nodes(render()).find(n => n.type?.name === 'CaptchaFrame')
  return { h, render, base, widget, status, control: key => tab(main(), h.t(key)) ?? button(render(), key) }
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
  chooseGame(h, main)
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
  chooseGame(h, main)
  function render() {
    const entry = nodes(main()).find(n => n.type?.name === 'GenshinRoster')
    return h.render(entry.props.key, () => entry.type(entry.props))
  }
  const find = label => tab(main(), label) ?? nodes(render()).find(n => n.props['aria-label'] === label || (n.props.onClick && text(n) === label))
  const click = label => find(label).props.onClick()
  const change = (label, value) => find(label).props.onChange({ target: { value } })
  return { h, main, render, find, click, change, status }
}
const gsProfile = { uid: '100000001', region: 'cn_gf01', level: 59, nickname: '旅人' }
const gsList = { ok: true, accountRevision: rev1, profile: gsProfile, profiles: [gsProfile], syncedAt: 123, rosterId: rev2, cursor: rev3,
  characters: [{ id: '1', name: '琴', level: 90, rarity: 5, element: 'Anemo' }, { id: '2', name: '安柏', level: 40, rarity: 4, element: 'Pyro' }] }

test('journal nav: revisiting a selected character keeps arrow navigation focused on the page buttons', async () => {
  const { h, click, render, main } = gameView(() => gsList)
  let focused, detailRef
  function commit() {
    const tree = render()
    if (detailRef) detailRef.current = null
    detailRef = nodes(tree).find(n => n.props.ref && text(n).includes('返回列表'))?.props.ref
    if (detailRef) detailRef.current = { querySelector: () => ({ focus() { focused = '返回列表' } }) }
    h.flushRosterEffects()
    return tree
  }
  function right() {
    const buttons = navButtons(main())
    const children = buttons.map(b => ({ focus() { focused = tabLabel(b) } }))
    tab(main(), focused).props.onKeyDown({ key: 'ArrowRight', preventDefault() {}, currentTarget: { parentElement: { children } } })
    return commit()
  }
  await click('同步角色')
  click('角色')
  nodes(commit()).find(n => n.type === 'button' && text(n).includes('安柏')).props.onClick()
  commit()
  assert.equal(focused, '返回列表')
  click('概览'); commit(); focused = '概览'
  assert.ok(nodes(right()).some(n => n.type === 'h2' && text(n) === '安柏'))
  assert.equal(focused, '角色')
  right()
  assert.equal(focused, '武器')
  assert.equal(tab(main(), '武器').props['aria-pressed'], true)
})

test('journal nav: training offers character selection and guides users without details, never syncs automatically', async () => {
  const { click, render, h } = gameView(() => gsList)
  await click('同步角色')
  click('培养')
  assert.match(text(render()), /点击「更新详情」读取天赋和已装备物品/)
  const amber = nodes(render()).find(n => n.type === 'button' && text(n).includes('安柏'))
  assert.ok(amber, 'choose a character without artifact data')
  amber.props.onClick()
  assert.ok(nodes(render()).some(n => n.type === 'h2' && text(n) === '安柏'))
  assert.doesNotMatch(text(render()), /替换推荐/)
  assert.deepEqual(h.requests.map(r => r.path), ['/api/mys/genshin/characters'])
})

test('Genshin: six pages, overview drill-down, sort and failed re-sync keep the same snapshot', async () => {
  const replies = [gsList, { ok: false, error: { code: 'login' } }]
  const { main, render, click, change, h } = gameView(() => { if (!replies.length) throw new TypeError('offline'); return replies.shift() })
  assert.match(text(main()), /概览.*角色.*武器.*圣遗物.*培养.*祈愿/)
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
  click('更新'); await click('更新角色')
  assert.match(text(render()), /登录已失效.*上次同步.*琴/)
  click('更新'); await click('更新角色')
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

const pageThemes = ['furina', 'breeze', 'starlight', 'compact']
const part = (tree, name) => nodes(tree).find(n => n.props.className?.split(' ').includes(name))

async function openStats(extra, theme = 'furina', locale = 'zh', previous = false) {
  const hero = { id: '10000060', name: '夜兰', element: 'Hydro', level: 90, rarity: 5 }
  const detail = { ...gsDetail(hero.id), weapon: { name: '若水', type: 12, level: 90, refinement: 1, rarity: 5 }, ...extra }
  const snapshot = { ...savedRoster, characters: [hero], details: [detail], previous }
  const view = gameView(() => ({ ...loadSaved, snapshots: [snapshot] }), { ...fixture(), appearance: editable(theme) }, locale)
  view.render(); view.h.restore(); await settle()
  view.click(view.h.t('gsCharacters'))
  part(view.render(), 'mys-character').props.onClick()
  return { ...view, stats: text(part(view.render(), 'mys-gs-panel')) }
}

test('journal stats: every theme shows measured bonuses, preserves zero and negative CRIT, and marks unknowns', async () => {
  for (const theme of pageThemes) {
    const { stats, h } = await openStats({ panel: { level: 90, element: 'Hydro', hp: 32680, baseHp: 14450, em: 0, cr: -23.4,
      bonuses: { Hydro: 46.6, physical: 0, heal: 15, HydroRes: 12, stamina: 240 } } }, theme)
    assert.match(stats, /米游社.*生命值\s+32680.*14450.*防御力\s+—.*元素精通\s+0.*暴击率\s+-23.4%/)
    assert.match(stats, /水元素伤害加成\s+46.6%/)
    assert.match(stats, /水元素抗性\s+12%/)
    assert.match(stats, /体力上限\s+240(?!%)/)
    assert.match(stats, /治疗加成\s+15%/)
    assert.deepEqual(h.requests.map(r => r.path), ['/api/mys/genshin/snapshots'])
  }
})

test('journal stats: a refreshed roster preserves zero fixed-element damage and the old level, not a new Traveler element', async () => {
  const { displayDetails } = await import('../lib/panel-basis.js')
  const previous = (id, name, element) => displayDetails([{ id, panel: { level: 80 }, artifacts: [],
    weapon: { name, level: 90, refinement: 1 } }], [{ id, element, level: 90 }], true)[0]
  const yelan = previous('10000060', '若水', 'Hydro')
  assert.equal(Math.round(yelan.basis.baseHp), 12749)
  const { stats } = await openStats(yelan, 'compact', 'zh', true)
  assert.match(stats, /水元素伤害加成\s+≈\s*0%/)
  assert.match(stats, /上次详情 · Lv\. 80/)
  assert.match((await openStats(yelan, 'furina', 'en', true)).stats, /Previous details · Lv\. 80/)
  assert.equal(previous('10000005', '试作斩岩', 'Geo').basis.element, null)
})

test('journal stats: accepted legacy aliases keep estimates available for old equipment', async () => {
  const previewBasis = { baseHp: 10000, baseAtk: 500, baseDef: 400, er: 100, element: 'Hydro' }
  for (const name of ['Max HP', '生命值上限']) {
    const item = { ...flower(3.5, 19), main: prop(name, '4780') }
    item.subs[3] = prop('充能效率', '5.2%')
    const { stats } = await openStats({ previewBasis, artifacts: [item] }, 'starlight', 'zh', true)
    assert.match(stats, /旧装备估算.*生命值\s+≈\s*14780.*充能效率\s+≈\s*105.2%/)
  }
})

test('journal stats: previous gear preview works offline, explains its source and stays out of training', async () => {
  const previewBasis = { baseHp: 14450, baseAtk: 786, baseDef: 548, hp: 16, cr: 24.2, cd: 138.2, er: 100, element: 'Hydro' }
  const detail = { previewBasis, artifacts: [flower(3.5, 21)] }
  const { h, stats, click, render } = await openStats(detail, 'furina', 'zh', true)
  assert.match(stats, /旧装备估算.*生命值\s+≈\s*21542.*攻击力\s+≈\s*805.*暴击率\s+≈\s*27.7%.*水元素伤害加成\s+≈\s*0%/)
  assert.match(stats, /当前等级.*上次.*装备.*新详情/)
  assert.doesNotMatch(stats, /—|米游社|更新详情/)
  click('替换推荐：夜兰 · 生之花')
  assert.match(text(part(render(), 'mys-art')), /缺少面板/)
  assert.deepEqual(h.requests.map(r => r.path), ['/api/mys/genshin/snapshots'])
  const partial = await openStats({ ...detail, panel: { baseHp: 10000, em: 0 } }, 'compact', 'en', true)
  assert.match(partial.stats, /Miyoushe.*Previous gear.*HP\s+≈\s*21542.*Base ≈ 14450.*Elemental Mastery\s+0/)
  assert.doesNotMatch(partial.stats, /10000/)
  const invalid = await openStats({ previewBasis }, 'starlight', 'zh', true)
  assert.match(invalid.stats, /生命值\s+—.*上次详情.*缺少等级/)
  assert.doesNotMatch(invalid.stats, /旧装备估算|≈/)
})

test('journal stats: new details replace a preview only after finish, not on list refresh', async () => {
  const id = '10000060', hero = { id, name: '夜兰', level: 90, element: 'Hydro' }
  const previewBasis = { baseHp: 14450, baseAtk: 786, baseDef: 548, cr: 24.2, cd: 138.2, er: 100, element: 'Hydro' }
  const previous = { ...gsList, characters: [hero], previous: true, detailTime: 77, details: [{ ...gsDetail(id), artifacts: [], previewBasis }] }
  const fresh = { ...gsDetail(id), panel: { level: 90, hp: 32680, em: 0, atk: 1245, def: 612, cr: 38, cd: 125, er: 150, bonuses: { Hydro: 0 } } }
  const replies = [previous, { ...batch(id, true), details: [fresh] }, { ...finished, snapshot: { ...savedRoster, characters: [hero], details: [fresh] } }]
  const { render, click } = gameView(() => replies.shift())
  await click('同步角色'); click('角色'); part(render(), 'mys-character').props.onClick()
  const stats = () => text(part(render(), 'mys-gs-panel'))
  assert.match(stats(), /旧装备估算.*≈\s*14450/)
  click('更新'); await click('更新详情')
  assert.match(stats(), /米游社.*生命值\s+32680/)
  assert.doesNotMatch(stats(), /上次|估算|≈|—/)
})

test('journal stats: distinguish reported base HP from an estimated bonus and other estimated bases', async () => {
  const basis = { baseHp: 12749, baseAtk: 757, baseDef: 483, hp: 16, cr: 19.4, cd: 138.2, er: 100, em: 0, beforeAscension: true }
  const { stats } = await openStats({ basis, artifacts: [], panel: { level: 80, baseHp: 13504 } })
  assert.match(stats, /米游社.*本地估算.*生命值\s+≈\s*15665\s+基础 13504\s+\+\s*≈\s*2161/)
  assert.match(stats, /攻击力\s+≈\s*757\s+基础 ≈\s*757/)
  assert.match(stats, /突破前/)
})

test('journal stats: static sources, rounded after all rolls, cannot leak into training or replace measured values', async () => {
  const basis = { baseHp: 14450.1749, baseAtk: 785.7917, baseDef: 547.9793, hp: 16, cr: 24.2, cd: 138.2048, er: 120, element: 'Hydro' }
  const artifacts = [prop('生命值', '4780'), prop('攻击力', '311'), prop('生命值', '46.6%'), prop('水元素伤害加成', '46.6%'), prop('暴击率', '31.1%')]
    .map((main, index) => ({ ...flower(3, 19), main, pos: index + 1,
      subs: [prop('元素充能效率', '6.5%'), prop('暴击伤害', '14.8%'), prop('元素精通', '19'),
        index === 0 ? prop('生命值', '5.8%') : index === 1 ? prop('攻击力', '5.3%') : prop('防御力', '16')] }))
  const inputs = { artifacts, basis, panel: { level: 90, element: 'Hydro', constellation: 0 } }
  const before = structuredClone(inputs)
  const { h, stats, click, render } = await openStats(inputs)
  assert.match(stats, /本地估算.*生命值\s+≈\s*29114.*攻击力\s+≈\s*1138.*防御力\s+≈\s*596.*元素精通\s+≈\s*95/)
  assert.match(stats, /暴击率\s+≈\s*55.3%.*暴击伤害\s+≈\s*212.2%.*充能效率\s+≈\s*152.5%.*水元素伤害加成\s+≈\s*46.6%/)
  click('替换推荐：夜兰 · 生之花')
  assert.match(text(part(render(), 'mys-art')), /缺少面板/)
  assert.deepEqual(inputs, before)
  assert.equal(h.requests.length, 1)
  const mixed = await openStats({ ...inputs, panel: { hp: 35000, em: 0, er: 189.35, bonuses: { Hydro: 0 } } }, 'compact', 'en')
  assert.match(mixed.stats, /HP\s+35000.*ATK\s+≈\s*1138.*Elemental Mastery\s+0.*Energy Recharge\s+189.35%.*Hydro DMG Bonus\s+0%/)
  assert.doesNotMatch(mixed.stats, /29114|152.5%|46.6%/)
  artifacts[0].subs.pop()
  const missing = await openStats(inputs)
  assert.match(missing.stats, /生命值\s+—.*暴击率\s+—/)
  assert.doesNotMatch(missing.stats, /≈/)
  const legacy = await openStats({ artifacts: null }, 'compact', 'zh', true)
  assert.doesNotMatch(legacy.stats, /水元素伤害加成/)
  assert.match(legacy.stats, /更新详情.*自动.*角色/)
})

test('journal catalog: one account and sync header, with page-specific filters outside it', async () => {
  const view = gameView(({ path }) => path.endsWith('/snapshots') ? bothServers :
    { ok: true, stats: { total: 47, pools: { 301: 47 }, five: 1, four: 4 }, rows: [], page: 0, pages: 1 })
  const { h, click, render } = view
  render(); h.restore(); await settle()
  for (const page of ['概览', '培养']) {
    click(page)
    assert.equal(part(render(), 'mys-catalog-head'), undefined)
  }
  for (const [page, controls] of [['角色', 5], ['武器', 3], ['圣遗物', 3], ['祈愿', 2]]) {
    click(page)
    const tree = render(), head = part(tree, 'mys-catalog-head')
    assert.ok(head, page)
    assert.ok(nodes(head).some(n => n.type === 'h2' && text(n).includes(page)))
    assert.equal(text(tree).split('旅人').length, 2)
    assert.equal(nodes(head).find(n => n.type === 'select').props.value, gsProfile.uid)
    assert.equal(nodes(head).filter(n => n.type === 'summary').length, 1)
    assert.equal(part(head, 'mys-update-trigger').props['aria-expanded'], false)
    assert.equal(part(head, 'mys-catalog-filters'), undefined)
    if (page === '祈愿') { wishView(view); h.loadWishes(); await settle() }
    const filters = part(page === '祈愿' ? wishView(view) : tree, 'mys-catalog-filters')
    assert.ok(filters, page)
    assert.equal(nodes(filters).filter(n => ['input', 'select'].includes(n.type)).length, controls)
    assert.equal(nodes(filters).some(n => n.props.onClick), false)
  }
  assert.deepEqual(h.requests.map(r => r.path), ['/api/mys/genshin/snapshots', '/api/mys/genshin/wishes'])
})

test('journal catalog: result counts follow local filters without changing the archive progress', async () => {
  const { h, render, click, change } = gameView(() => loadSaved)
  render(); h.restore(); await settle()
  const count = () => text(part(render(), 'mys-catalog-count'))
  click('角色')
  assert.equal(count(), '2 名角色')
  change('搜索角色', '安柏')
  assert.equal(count(), '1 / 2 名角色')
  change('搜索角色', '不存在')
  assert.equal(count(), '0 / 2 名角色')
  assert.match(text(part(render(), 'mys-profile-record')), /详情 2 \/ 2/)
  click('武器'); change('搜索武器', '不存在')
  assert.match(count(), /0 \/ 2/)
  click('圣遗物'); change('部位', '1')
  assert.match(count(), /0 \/ 2/)
  click('祈愿')
  assert.equal(count(), '')
  assert.equal(h.requests.length, 1)
})

test('journal profile: single identity and update controls', async () => {
  const profile = { ...gsProfile, regionName: '天空岛', uid: '100000000012345678' }
  const delayed = deferred()
  const { h, render, find, click } = gameView(r => r.path.endsWith('/characters')
    ? { ...gsList, profile, profiles: [profile] } : delayed.promise)
  assert.equal(find('同步角色').props.disabled, false)
  assert.equal(find('更新'), undefined)
  await click('同步角色')
  assert.equal(text(render()).split('旅人').length - 1, 1)
  assert.match(text(render()), /冒险等级 59/)
  assert.match(text(render()), /天空岛.*UID 100000000012345678/)
  assert.match(text(render()), /已拥有角色\s+2.*已知武器\s+—.*已知圣遗物\s+—/)
  assert.match(text(nodes(render()).find(n => n.type === 'summary')), /详情 0 \/ 2.*上次同步/)
  assert.equal(find('更新详情'), undefined)
  click('更新')
  assert.equal(find('更新角色').props.disabled, false)
  assert.equal(find('更新详情').props.disabled, false)
  click('更新')
  assert.equal(find('更新').props['aria-expanded'], false)
  assert.equal(h.requests.length, 1)
  click('更新')
  const loading = click('更新详情')
  assert.equal(find('更新详情'), undefined)
  assert.match(text(render()), /正在同步详情/)
  click('停止')
  delayed.resolve(batch('1', true)); await loading
  assert.match(text(render()), /已停止/)
  click('更新')
  assert.equal(find('更新详情').props.disabled, false)
  assert.deepEqual(h.requests.map(r => r.path), ['/api/mys/genshin/characters', '/api/mys/genshin/details'])
})

test('journal profile: all characters clears chart filters, including when a hero has unreported data', async () => {
  const characters = [...gsList.characters, { id: '3', name: '未知旅伴' }]
  const { h, click, find, render, main } = gameView(() => ({ ...gsList, characters }))
  await click('同步角色')
  assert.match(text(render()), /角色一览.*全部角色/)
  assert.match(text(render()), /元素分布.*角色总数.*接口未提供 1 名角色/)
  for (const [label, filter, value] of [['五星角色 · 1', '按星级筛选', '5'], ['风 · 1', '按元素筛选', 'Anemo'], ['Lv. 90+ · 1', '按等级筛选', '90']]) {
    click(label)
    assert.equal(find(filter).props.value, value)
    assert.match(text(render()), /琴/)
    assert.doesNotMatch(text(render()), /安柏|未知旅伴/)
    click('概览')
    click('全部角色')
    assert.equal(tab(main(), '角色').props['aria-pressed'], true)
    assert.equal(find(filter).props.value, '')
    assert.match(text(render()), /琴.*安柏.*未知旅伴/)
    click('概览')
  }
  click('前往培养')
  assert.equal(tab(main(), '培养').props['aria-pressed'], true)
  assert.equal(h.requests.length, 1)
})

test('theme pages: overview and character drill-down show known equipment, never count unknown slots as empty', async () => {
  const details = [{ ...gsDetail('1'), panel: { hp: 16123, cr: 43.2, em: 0 }, artifacts: null }, { ...gsDetail('2'), weapon: null }]
  for (const theme of pageThemes) {
    const { h, render, click, find } = gameView(() => ({ ...loadSaved, snapshots: [{ ...savedRoster, previous: true, details }] }),
      { ...fixture(), appearance: editable(theme) })
    render(); h.restore(); await settle()
    assert.match(text(render()), /上次详情/)
    const overview = part(render(), 'mys-profile-stats')
    assert.match(text(overview), /已知武器\s+1.*已知圣遗物\s+1/)
    assert.ok(text(render()).includes(h.t('gsUnreported').replace('{n}', '2')))
    assert.deepEqual(nodes(part(render(), 'mys-roster-preview')).filter(n => n.type === 'button').map(n => n.props.key), ['1', '2'])
    click('风 · 1')
    const hero = part(render(), 'mys-character')
    assert.doesNotMatch(text(render()), /安柏/)
    assert.equal(!!part(hero, 'mys-arch'), theme === 'furina')
    assert.equal(!!part(hero, 'mys-plate'), theme === 'breeze')
    assert.equal(!!part(hero, 'mys-portrait-caption'), theme === 'starlight')
    assert.equal(!!part(hero, 'mys-inline-stats'), theme === 'compact')
    hero.props.onClick()
    const detail = part(render(), 'mys-gs-detail')
    assert.match(text(part(detail, 'mys-gs-panel')), /生命值\s+16123.*元素精通\s+0.*暴击率\s+43.2%/)
    assert.equal(text(detail).includes(h.t('gsMissing')), true)
    assert.equal(nodes(detail).filter(n => n.props.className === 'mys-slot-empty').length, 5)
    assert.equal(!!part(detail, 'mys-talent-band'), theme !== 'compact')
    click('返回列表'); assert.equal(find('按元素筛选').props.value, 'Anemo')
    for (const [page, owner] of [['武器', '琴'], ['圣遗物', '安柏']]) {
      click(page)
      assert.equal(!!part(render(), 'mys-gear-line'), theme === 'compact')
      click(`装备者：${owner}`)
      assert.equal(part(render(), 'mys-gs-detail').props['aria-label'], owner)
    }
    assert.deepEqual(h.requests.map(r => r.path), ['/api/mys/genshin/snapshots'])
  }
})

test('theme pages: changing a compact equipment list keeps the item image without requesting the owner portrait', async () => {
  const hero = { ...gsList.characters[0], icon: 'https://example.invalid/hero.png' }
  const detail = gsDetail(hero.id)
  detail.weapon.icon = 'https://example.invalid/weapon.png'
  const snapshot = { ...savedRoster, characters: [hero], details: [detail] }
  const { render, click, h, status } = gameView(() => ({ ...loadSaved, snapshots: [snapshot] }),
    { ...fixture(), appearance: editable('compact') })
  const images = () => nodes(render()).filter(n => n.type === 'img').map(n => n.props.src)
  click('武器'); render(); h.restore(); await settle()
  assert.deepEqual(images(), [detail.weapon.icon])
  for (const theme of pageThemes) {
    status.appearance = editable(theme); await h.panel().refresh()
    assert.deepEqual(images(), [detail.weapon.icon])
    const owner = part(render(), 'mys-gear-owner')
    assert.equal(text(part(owner, 'mys-avatar')).trim(), theme === 'compact' ? '' : '琴')
  }
  click('角色')
  assert.deepEqual(images(), [hero.icon])
})

test('theme pages: a character opened from filtered equipment keeps the original list as its back destination', async () => {
  const { render, click, change, find, status, h, main } = gameView(() => loadSaved)
  render(); h.restore(); await settle()
  for (const [key, filter, value, theme] of [['gsWeapons', '搜索武器', '试作', 'breeze'], ['gsArtifacts', '部位', '2', 'starlight']]) {
    click(h.t(key)); change(filter, value); click('装备者：琴')
    status.appearance = editable(theme); await h.panel().refresh()
    click('返回列表')
    assert.equal(tab(main(), h.t(key)).props['aria-pressed'], true)
    assert.equal(find(filter).props.value, value)
  }
})

test('snapshots: restore once per account, browse both servers offline without reviving update permissions', async () => {
  const { h, render, click, change, find } = gameView(() => bothServers)
  render(); h.restore(); await settle()
  click('更新')
  assert.match(text(render()), /冒险等级 59.*更新角色.*更新详情.*本地/)
  assert.equal(text(render()).split('旅人').length - 1, 1)
  assert.equal(text(render()).split(gsProfile.uid).length - 1, 1)
  assert.equal(find('更新详情').props.disabled, false)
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

const syncSteps = h => h.requests.map(r => r.body?.action ?? r.path.split('/').at(-1))

test('update details: restore, switch servers and update the selected one with one click and one finish', async () => {
  const saved = bothServers.snapshots[1]
  const replies = [bothServers, { ...gsList, ...saved, profiles: bothServers.profiles }, batch('3', true),
    { ...finished, snapshot: { ...saved, detailTime: 456, details: [gsDetail('3')] } }]
  const { h, click, change, render, find } = gameView(() => replies.shift())
  render(); h.restore(); await settle(); click('更新')
  const oldClick = find('更新详情').props.onClick
  change('原神区服', otherServer.uid); render(); await oldClick()
  assert.deepEqual(syncSteps(h), ['read'])
  click('更新'); assert.equal(find('更新详情').props.disabled, false)
  const update = find('更新详情').props.onClick
  await Promise.all([update(), update()])
  assert.deepEqual(syncSteps(h), ['read', 'characters', 'details', 'finish'])
  assert.deepEqual(h.requests[1].body, { accountRevision: rev1, uid: otherServer.uid, region: otherServer.region })
  assert.deepEqual(h.requests[2].body, { accountRevision: rev1, rosterId: rev2, cursor: rev3 })
  click('武器'); assert.match(text(render()), /装备者：可莉/)
  await update(); assert.equal(h.requests.length, 4, 'a stale click cannot restart the saved round')
})

test('update details: first visit can load gear directly, but never chooses a server for the user', async () => {
  const replies = [gsList, batch('1', true), finished]
  const first = gameView(() => replies.shift())
  assert.equal(first.find('更新详情')?.props.disabled, false)
  await first.click('更新详情')
  assert.deepEqual(syncSteps(first.h), ['characters', 'details', 'finish'])
  assert.deepEqual(first.h.requests[0].body, { accountRevision: rev1 })
  assert.match(text(first.render()), /详情 2 \/ 2/)
  const multiple = gameView(() => ({ ...gsList, profiles: bothServers.profiles, profile: null }))
  await multiple.click('更新详情')
  assert.deepEqual(syncSteps(multiple.h), ['characters'])
  assert.equal(multiple.find('更新详情').props.disabled, true)
  assert.match(text(multiple.render()), /请选择区服/)
})

test('update details: wishes has an explicit first-sync action without triggering an import', async () => {
  const replies = [{ ...emptyRoster, profiles: [gsProfile] }, gsList, batch('1', true), finished]
  const { h, click, render, find } = gameView(() => replies.shift())
  render(); h.restore(); await settle(); click('祈愿')
  assert.deepEqual(syncSteps(h), ['read'])
  assert.equal(find('更新详情')?.props.disabled, false)
  await click('更新详情')
  assert.deepEqual(syncSteps(h), ['read', 'characters', 'details', 'finish'])
})

test('update details: a second verification never reopens the widget after a list or details proof', async () => {
  const prompt = { ...gsList, challenge: { version: 'gt3', challengeId: rev3, expiresAt: Date.now() + 60000 } }
  for (const list of [true, false]) {
    const replies = list ? [prompt, prompt] : [gsList, prompt, prompt]
    const { h, click, render } = gameView(() => replies.shift())
    await click('更新详情')
    const frame = () => nodes(render()).find(n => n.type?.name === 'CaptchaFrame')
    await frame().props.onResult(rev3, {})
    assert.equal(frame(), undefined)
    assert.deepEqual(syncSteps(h), list ? ['characters', 'solve'] : ['characters', 'details', 'solve'])
  }
})

test('update details: a stale grant restarts once with fresh handles, never for network or storage failures', async () => {
  const stale = { ok: false, error: { code: 'roster-stale' } }
  const fresh = { ...gsList, rosterId: rev3, cursor: rev2 }
  const replies = [gsList, stale, fresh, { ...batch('1', true), rosterId: rev3 }, finished]
  const { h, click } = gameView(() => replies.shift())
  await click('同步角色'); click('更新'); await click('更新详情')
  assert.deepEqual(syncSteps(h), ['characters', 'details', 'characters', 'details', 'finish'])
  assert.deepEqual(h.requests[3].body, { accountRevision: rev1, rosterId: rev3, cursor: rev2 })
  assert.deepEqual(h.requests[4].body, { accountRevision: rev1, action: 'finish', rosterId: rev3, cursor: rev1 })
  for (const code of ['roster-stale', 'network', 'roster-storage', 'busy', 'login']) {
    const queue = [gsList, { ok: false, error: { code } }, fresh, stale]
    const view = gameView(() => queue.shift())
    await view.click('同步角色'); view.click('更新'); await view.click('更新详情')
    assert.deepEqual(syncSteps(view.h), code === 'roster-stale' ? ['characters', 'details', 'characters', 'details'] : ['characters', 'details'])
  }
})

test('update details: first visit discards an expired new grant before the next explicit attempt', async () => {
  const replies = [gsList, { ok: false, error: { code: 'roster-stale' } }, gsList, batch('1', true), finished]
  const { h, click, render } = gameView(() => replies.shift())
  await click('更新详情')
  assert.deepEqual(syncSteps(h), ['characters', 'details'])
  assert.match(text(render()), /过期.*本轮未保存/)
  click('更新'); await click('更新详情')
  assert.deepEqual(syncSteps(h), ['characters', 'details', 'characters', 'details', 'finish'])
})

test('update details: renewal cannot continue after an account unmount, even on a valid list reply', async () => {
  const deferredList = deferred()
  const { h, render, click } = gameView(r => r.body.action === 'read' ? loadSaved : deferredList.promise)
  render(); h.restore(); await settle(); click('更新')
  const run = click('更新详情')
  h.unmount(rev1); deferredList.resolve(gsList); await run
  assert.deepEqual(syncSteps(h), ['read', 'characters'])
})

test('update details: a stopped list renewal cannot start details or leave a live challenge', async () => {
  const delayed = deferred(), replies = [loadSaved, delayed.promise, { ok: true, cancelled: true }, gsList, batch('1', true), finished]
  const { h, render, click, find } = gameView(() => replies.shift())
  render(); h.restore(); await settle(); click('更新')
  const run = click('更新详情')
  assert.match(text(render()), /正在更新角色.*详情/)
  click('停止')
  delayed.resolve({ ...gsList, challenge: { version: 'gt3', expiresAt: Date.now() + 60000, challengeId: rev3 } }); await run
  assert.deepEqual(syncSteps(h), ['read', 'characters', 'cancel'])
  assert.match(text(render()), /已停止/)
  click('更新'); assert.equal(find('更新详情').props.disabled, false); await click('更新详情')
  assert.deepEqual(syncSteps(h), ['read', 'characters', 'cancel', 'characters', 'details', 'finish'])
})

test('update details: list verification resumes the intended action once, without forwarding proof to details', async () => {
  const challenge = { version: 'gt3', expiresAt: Date.now() + 60000, challengeId: rev3 }
  for (const cancel of [false, true]) {
    const replies = [loadSaved, { ...gsList, challenge }, cancel ? { ok: true, cancelled: true } : gsList,
      batch('1', false), batch('2', true), finished]
    const { h, render, click } = gameView(() => replies.shift())
    render(); h.restore(); await settle(); click('更新'); await click('更新详情')
    const frame = nodes(render()).find(n => n.type?.name === 'CaptchaFrame')
    assert.ok(frame)
    assert.deepEqual(syncSteps(h), ['read', 'characters'])
    if (cancel) await click(h.t('communityVerifyCancel'))
    await Promise.all([frame.props.onResult(rev3, {}), frame.props.onResult(rev3, {})])
    assert.deepEqual(syncSteps(h), cancel ? ['read', 'characters', 'cancel'] : ['read', 'characters', 'solve', 'details', 'details', 'finish'])
    if (!cancel) assert.deepEqual(h.requests[3].body, { accountRevision: rev1, rosterId: rev2, cursor: rev3 })
  }
})

test('update details: stop on empty list, wrong server, invalid handles or failed renewal', async () => {
  for (const result of [{ ...gsList, characters: [], cursor: null }, { ...gsList, profile: otherServer },
    { ...gsList, profile: { ...gsProfile, region: otherServer.region } }, { ...gsList, cursor: null },
    { ...gsList, rosterId: null }, { ok: false, error: { code: 'network' } }]) {
    const replies = [loadSaved, result]
    const { h, render, click } = gameView(() => replies.shift())
    render(); h.restore(); await settle(); click('更新'); await click('更新详情')
    assert.deepEqual(syncSteps(h), ['read', 'characters'])
    if (result.characters?.length !== 0) { click('武器'); assert.match(text(render()), /试作斩岩/) }
  }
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
  click('更新')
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
  assert.match(text(render()), /冒险等级 59.*本次更新未保存/)
  click('更新')
  assert.equal(find('更新详情').props.disabled, false)
  await click('更新详情'); click('武器')
  assert.match(text(render()), /未保存.*试作斩岩/)
  click('角色'); assert.match(text(render()), /未保存.*琴/)
  click('更新'); await click('更新角色')
  assert.doesNotMatch(text(render()), /未保存/)
})

test('snapshots: confirmed unbinding removes just one server; unrelated failures retain the other', async () => {
  const replies = [bothServers,
    { ok: false, error: { code: 'unbound', bound: [{ uid: otherServer.uid, region: otherServer.region }] } },
    { ok: false, error: { code: 'no-role' } }]
  const { h, render, click } = gameView(() => replies.shift())
  render(); h.restore(); await settle(); click('角色')
  click('更新'); await click('更新角色')
  assert.match(text(render()), /小号.*可莉/)
  assert.doesNotMatch(text(render()), /琴|安柏/)
  click('更新'); await click('更新角色')
  assert.match(text(render()), /可莉/)
})

test('snapshots: stop before final reply skips finish and preserves saved details', async () => {
  const delayed = deferred()
  const { h, click, render } = gameView(r => r.body.action === 'read' ? loadSaved : r.path.endsWith('characters') ? { ...gsList, details: savedRoster.details, detailTime: 456, previous: true } : delayed.promise)
  render(); h.restore(); await settle()
  click('更新'); await click('更新角色'); click('武器'); click('更新')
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
    click('更新'); await click('更新角色'); click('武器'); click('更新'); await click('更新详情')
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

test('artifact rating: a conflicting fourth roll on a +0 artifact is not a valid three-roll piece', async () => {
  const { rateArtifact, artifactChoices } = harness(), heroes = [{ id: '1' }, { id: '2' }]
  const piece = { ...flower(7, 19), level: 0 }
  piece.subs[3] = { ...prop('攻击力', '10'), unverified: true }
  assert.ok(rateArtifact({ ...piece, subs: piece.subs.slice(0, 3) }, 'burst').score > 0)
  const rating = rateArtifact(piece, 'burst')
  assert.equal(rating.score, null)
  assert.equal(rating.cv, null)
  const details = new Map([['1', { artifacts: [flower(3.5, 19)] }], ['2', { artifacts: [piece] }]])
  const [candidate] = artifactChoices(heroes, details, heroes[0], 1, 'burst', false).choices
  assert.equal(candidate.recommend, false)
  for (const item of [piece, { ...flower(7, 19), main: { ...piece.main, unverified: true } }]) {
    const { stats, render } = await openStats({ artifacts: [item], basis: { baseHp: 10000, baseAtk: 500, baseDef: 400 } })
    assert.doesNotMatch(stats, /≈/)
    assert.match(text(render()), /(?:攻击力 10|生命值 4780)\s*\?/)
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

for (const locale of ['zh', 'en']) test(`journal training: ${locale} guidance follows available menu actions on restore, sync and resume`, async () => {
  const local = { ...savedRoster, detailTime: null, details: [] }
  const replies = [{ ...loadSaved, snapshots: [local] }, gsList, { ...batch('1', false), partial: true }]
  const { h, render, find, click } = gameView(() => replies.shift(), fixture(), locale)
  const { t } = h
  render(); h.restore(); await settle()
  for (const [i, action] of ['gsUpdate', 'gsUpdateDetails', 'gsContinue'].entries()) {
    const hint = i === 0 ? t('gsRefreshHint') : t(action)
    click(t('gsTraining'))
    if (i === 2) click(locale === 'zh' ? '选择角色：安柏' : 'Choose character: 安柏')
    assert.ok(text(part(render(), 'mys-art')).includes(hint), `training: ${hint}`)
    assert.ok(text(part(render(), 'mys-profile-record')).includes(hint), `record: ${hint}`)
    click(t('gsCharacters'))
    nodes(render()).find(n => n.type === 'button' && text(n).includes('安柏')).props.onClick()
    assert.ok(text(part(render(), 'mys-gs-detail')).includes(hint), `character: ${hint}`)
    click(t('gsBack'))
    for (const page of ['gsWeapons', 'gsArtifacts']) {
      click(t(page))
      assert.ok(text(render()).split(hint).length >= 3, `${page}: guidance outside collapsed profile record`)
      if (i === 2) assert.doesNotMatch(text(render()), /「更新详情」|“Update details”/)
    }
    click(t('gsUpdates'))
    assert.equal(find(t(action)).props.disabled, false)
    if (i === 0) assert.equal(find(t('gsUpdateDetails')).props.disabled, false)
    if (i === 2) assert.equal(find(t('gsUpdateDetails')), undefined)
    if (i < 2) await click(t(action))
  }
  assert.equal(h.requests.length, 3)
})

test('journal training: direct entry picks equipped gear, not an empty report; filters stay local', async () => {
  const characters = [...gsList.characters, { id: '3', name: '丽莎', element: 'Electro' }]
  const details = [{ id: '1', artifacts: [] }, { id: '2', artifacts: null }, gsDetail('3')]
  const { render, click, change, find, h } = gameView(() => ({ ...loadSaved, snapshots: [{ ...savedRoster, characters, details }] }))
  render(); h.restore(); await settle()
  click('角色'); change('搜索角色', '琴'); change('按元素筛选', 'Anemo')
  click('培养')
  assert.ok(find('死之羽')?.props['aria-pressed'], 'start with the only equipped piece')
  assert.equal(find('返回角色详情'), undefined)
  assert.equal(find('返回圣遗物'), undefined)
  assert.equal(find('选择角色：丽莎').props['aria-pressed'], true)
  change('搜索角色', '安'); change('按元素筛选', 'Anemo')
  assert.match(text(render()), /没有匹配的角色/)
  assert.equal(find('选择角色：安柏'), undefined)
  change('按元素筛选', 'Pyro'); click('选择角色：安柏')
  assert.match(text(render()), /接口未提供.*更新详情/)
  assert.equal(find('最低充能效率'), undefined)
  change('按元素筛选', ''); change('搜索角色', ''); click('选择角色：琴')
  assert.match(text(render()), /未装备.*更新详情/)
  assert.doesNotMatch(text(render()), /同部位候选|自动推荐|替换推荐/)
  click('角色')
  assert.equal(find('搜索角色').props.value, '琴')
  assert.equal(find('按元素筛选').props.value, 'Anemo')
  assert.equal(h.requests.length, 1)
})

test('journal training: theme preserves comparison; another character starts with fresh constraints, mode and candidates', async () => {
  const { render, click, change, find, h, status } = await artifactView()
  click('培养')
  assert.ok(find('选择角色：雷电将军')?.props['aria-pressed'])
  click('超绽放'); change('最低充能效率', '144'); click('保留四件套'); click('选择候选：香菱')
  for (const theme of pageThemes) {
    status.appearance = editable(theme); await h.panel().refresh()
    assert.equal(find('最低充能效率').props.value, '144')
    for (const label of ['生之花', '超绽放', '保留四件套', '选择候选：香菱']) assert.equal(find(label).props['aria-pressed'], true)
  }
  click('死之羽'); click('选择角色：香菱')
  assert.equal(find('最低充能效率').props.value, '')
  assert.equal(find('保留四件套').props['aria-pressed'], false)
  assert.equal(find('生之花').props['aria-pressed'], true)
  assert.equal(find('超绽放'), undefined)
  assert.equal(find('选择候选：香菱'), undefined)
  assert.ok(find('选择候选：雷电将军'))
  assert.match(text(render()), /自动推荐/)
  assert.deepEqual(writes(h).map(r => r.path), ['/api/mys/genshin/snapshots'])
})

test('journal training: switching trainees preserves the original filtered artifact or character detail return path', async () => {
  const { render, click, change, find, h } = await artifactView()
  click('圣遗物'); change('套装', '绝缘之旗印'); change('部位', '2'); click('替换推荐：雷电将军 · 死之羽')
  assert.equal(find('培养').props['aria-pressed'], true)
  assert.equal(find('死之羽').props['aria-pressed'], true)
  click('选择角色：香菱'); click('重置'); click('返回圣遗物')
  assert.equal(find('圣遗物').props['aria-pressed'], true)
  assert.equal(find('套装').props.value, '绝缘之旗印')
  assert.equal(find('部位').props.value, '2')
  click('角色'); change('搜索角色', '雷电')
  nodes(render()).find(n => n.type === 'button' && text(n).includes('雷电将军')).props.onClick()
  click('替换推荐：雷电将军 · 理之冠')
  assert.equal(find('培养').props['aria-pressed'], true)
  assert.equal(find('理之冠').props['aria-pressed'], true)
  click('选择角色：久岐忍'); click('返回角色详情')
  assert.equal(find('角色').props['aria-pressed'], true)
  assert.equal(part(render(), 'mys-gs-detail').props['aria-label'], '雷电将军')
  click('返回列表'); assert.equal(find('搜索角色').props.value, '雷电')
  assert.equal(h.requests.length, 1)
})

test('journal training: new snapshots, servers and accounts discard selection, filters and source even for reused IDs', async () => {
  const other = { ...savedRoster, profile: otherServer, characters: [{ id: '2', name: '可莉' }], details: [gsDetail('2')] }
  const replies = [{ ...bothServers, snapshots: [savedRoster, other] }, { ...gsList, ...savedRoster, profiles: bothServers.profiles }]
  const { render, click, change, find, h, status } = gameView(() => replies.shift())
  render(); h.restore(); await settle(); click('圣遗物'); click('替换推荐：安柏 · 死之羽')
  assert.equal(find('培养').props['aria-pressed'], true)
  change('最低充能效率', '144'); change('搜索角色', '安柏'); click('更新'); await click('更新角色')
  assert.equal(find('选择角色：琴').props['aria-pressed'], true)
  assert.equal(find('最低充能效率').props.value, '')
  assert.equal(find('返回圣遗物'), undefined)
  click('选择角色：安柏'); change('最低充能效率', '155'); change('搜索角色', '安柏'); change('原神区服', otherServer.uid)
  assert.equal(find('选择角色：可莉').props['aria-pressed'], true)
  assert.equal(find('最低充能效率').props.value, '')
  assert.equal(find('搜索角色').props.value, '')
  assert.doesNotMatch(text(render()), /安柏|琴/)
  status.accountRevision = rev2; await h.panel().refresh()
  assert.doesNotMatch(text(render()), /可莉|小号|安柏/)
  assert.equal(find('最低充能效率'), undefined)
})

test('theme pages: comparison changes reading order without resetting hero, slot, mode, ER, pick, tier or return path', async () => {
  const { render, click, change, find, status, h } = await artifactView()
  click('圣遗物'); click('装备者：雷电将军'); click('替换推荐：雷电将军 · 死之羽')
  click('生之花'); click('超绽放'); change('最低充能效率', '123.5'); click('选择候选：香菱')
  const selection = () => [text(part(render(), 'mys-art-head')), find('生之花').props['aria-pressed'],
    find('超绽放').props['aria-pressed'], find('最低充能效率').props.value, find('选择候选：香菱').props['aria-pressed']]
  const before = selection(), tier = text(part(render(), 'mys-art-note'))
  const stableKeys = () => nodes(part(render(), 'mys-art-body')).filter(n => n.type === 'aside' || n.props['aria-live'] === 'polite')
    .map(n => n.props.key).sort()
  const keys = stableKeys()
  assert.ok(keys.length === 2 && keys.every(Boolean) && keys[0] !== keys[1])
  assert.match(before[0], /雷电将军/)
  assert.deepEqual(before.slice(1), [true, true, '123.5', true])
  assert.match(tier, /仅对比.*充能达标/)
  for (const theme of pageThemes) {
    status.appearance = editable(theme); await h.panel().refresh()
    assert.deepEqual(selection(), before)
    assert.deepEqual(stableKeys(), keys)
    const body = part(render(), 'mys-art-body'), order = nodes(body)
    const note = part(body, 'mys-art-note'), table = order.find(n => n.type === 'table')
    assert.equal(text(note), tier)
    assert.equal(order.indexOf(note) < order.indexOf(table), theme === 'furina')
    assert.equal(order.indexOf(part(body, 'mys-art-list')) < order.indexOf(table), theme === 'starlight')
    assert.equal(!!part(body, 'mys-pick-row'), theme === 'compact')
  }
  click('返回角色详情')
  assert.equal(part(render(), 'mys-gs-detail').props['aria-label'], '雷电将军')
  assert.deepEqual(writes(h).map(r => r.path), ['/api/mys/genshin/snapshots'])
})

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
  assert.match(text(part(render(), 'mys-art')), /缺少面板.*「更新详情」.*自动.*角色/)
  assert.match(text(render()), /梦中的铁花/)
  click('超绽放')
  assert.match(text(render()), /候选.*久岐忍.*元素精通.*\+63.*拆掉.*4 件套/)
  click('选择候选：香菱')
  assert.match(text(render()), /建议保留.*候选.*香菱/)
  click('保留四件套')
  assert.equal(find('选择候选：久岐忍'), undefined)
  assert.ok(find('选择角色：久岐忍'), 'set lock must not filter the character picker')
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
  assert.match(text(render()), /普通攻击 1.*元素战技 8.*元素爆发 9.*替换推荐/)
  click('替换推荐：雷电将军 · 死之羽')
  assert.equal(find('死之羽').props['aria-pressed'], true)
  for (const pos of ['生之花', '死之羽', '时之沙', '空之杯', '理之冠']) click(pos)
  assert.match(text(render()), /数据不足/)
  click('返回角色详情'); assert.match(text(render()), /普通攻击 1.*元素战技 8.*元素爆发 9.*明威之镡/)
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
  assert.match(text(en.render()), /Dynamic upgrade.*Stellar Swirl.*Estimated hit gain.*\+1\.4%.*Effective CRIT Rate/)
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
  click('更新'); await click('更新详情')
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
  assert.match(text(render()), /琴.*普通攻击 1.*元素战技 8.*元素爆发 9.*试作斩岩.*羽毛/)
  assert.equal(h.requests.length, 4)
})

test('Genshin: stopping detail sync discards the late batch and never requests another', async () => {
  const delayed = deferred()
  const { click, h, render } = gameView(r => r.path.endsWith('/characters') ? gsList : delayed.promise)
  await click('同步角色')
  click('更新')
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
  click('更新'); await click('更新详情')
  assert.match(text(render()), /详情同步需要人工验证.*仅恢复本批/)
  click('武器')
  await nodes(render()).find(n => n.type?.name === 'CaptchaFrame').props.onResult(rev3, {})
  assert.equal(h.requests.length, 3)
  assert.match(text(render()), /1\s*\/\s*2.*试作斩岩/)
  click('更新'); await click('继续同步')
  assert.equal(h.requests.length, 5)
  assert.equal(h.requests[4].body.action, 'finish')
})

test('Genshin: a partial result pauses without mixing in-progress and saved equipment', async () => {
  const replies = [gsList, batch('1', false), batch('2', true), finished, { ...gsList, details: savedRoster.details, detailTime: 456, previous: true }, { ...batch('2', false), partial: true }]
  const { click, h, render } = gameView(() => replies.shift())
  await click('同步角色')
  assert.match(text(render()), /详情 0 \/ 2/)
  click('更新'); await click('更新详情')
  click('武器')
  click('更新'); await click('更新角色')
  assert.match(text(render()), /上次详情.*2 \/ 2/)
  click('更新'); await click('更新详情')
  assert.equal(h.requests.length, 6)
  assert.match(text(render()), /本轮.*1 \/ 2/)
  click('更新')
  assert.match(text(render()), /继续同步.*本轮.*1 \/ 2.*上次详情.*2 \/ 2.*装备者：琴.*装备者：安柏/)
})

function wishView({ h, render }) {
  const entry = nodes(render()).find(n => n.type?.name === 'WishPanel')
  return entry && h.render('wishes', () => entry.type(entry.props))
}

const emptyRoster = { ok: true, accountRevision: rev1, profiles: [], snapshots: [] }

test('theme pages: a cold wish visit waits for roster restoration, including a cancelled first attempt and empty or failed snapshots', async () => {
  for (const result of [loadSaved, emptyRoster, { ok: false, error: { code: 'network' } }]) {
    const delayed = deferred(), cancelled = deferred()
    let first = true
    const view = gameView(r => {
      if (r.path.endsWith('/snapshots')) {
        if (first) { first = false; return cancelled.promise }
        return delayed.promise
      }
      if (r.body.action === 'list') return { ok: true, profiles: [otherServer] }
      return { ok: true, stats: { total: 5, pools: {} }, rows: [] }
    })
    const { h, click, render } = view
    const archive = () => nodes(wishView(view)).find(n => n.props.onClick && text(n) === h.t('wishLocal'))
    assert.ok(!archive() || archive().props.disabled)
    const dispose = h.restore()
    assert.ok(!archive() || archive().props.disabled)
    chooseGame(h, view.main, '签到'); render(); dispose(); chooseGame(h, view.main); click('祈愿')
    const initial = wishView(view)
    h.restore()
    if (initial) h.loadWishes()
    cancelled.resolve(loadSaved); await settle()
    assert.deepEqual(h.requests.map(r => r.path), ['/api/mys/genshin/snapshots', '/api/mys/genshin/snapshots'])
    delayed.resolve(result); await settle()
    assert.ok(wishView(view)); h.loadWishes(); await settle()
    assert.deepEqual(h.requests.slice(2).map(r => r.body.action), result === loadSaved ? ['read'] : ['list', 'read'])
    assert.equal(h.requests.at(-1).body.uid, result === loadSaved ? gsProfile.uid : otherServer.uid)
    assert.match(text(wishView(view)), /总抽数.*5/)
  }
})

test('update details: expired wish imports still ask for the list only, without starting a gear update', async () => {
  const view = gameView(({ path, body }) => {
    if (path.endsWith('/snapshots')) return emptyRoster
    if (body.action === 'read') return { ok: true, stats: { total: 0, pools: {} }, rows: [] }
    if (body.action === 'preview') return { ok: false, error: { code: 'roster-stale' } }
    return gsList
  })
  const { h, click } = view
  view.render(); h.restore(); await settle()
  await click('同步角色'); click('祈愿'); wishView(view); h.loadWishes(); await settle()
  const file = { info: { version: 'v4.2' }, hk4e: [{ uid: gsProfile.uid, timezone: 8, list: [{ id: '95' }] }] }
  await nodes(wishView(view)).find(n => n.props.type === 'file').props.onChange({ target: { files: [{ size: 100, text: async () => JSON.stringify(file) }] } })
  assert.match(text(wishView(view)), /更新角色.*重新选择文件/)
  assert.doesNotMatch(text(wishView(view)), /更新详情|本轮未保存/)
  assert.deepEqual(syncSteps(h), ['read', 'characters', 'read', 'preview'])
})

test('theme pages: wish layouts preserve the pool, page and exact preview until the Host rejects it as expired', async () => {
  const row = { id: '91', type: '400', name: '琴', item: '1', time: '2026-04-21 18:44:00', star: '5' }
  const prior = { ...row, id: '73', item: '99', name: '旧记录' }
  const stats = { total: 47, pools: { 301: 47 }, five: 2, four: 4, from: row.time, to: row.time, latest: row }
  const data = { ok: true, stats, rows: [row], pages: 2, fiveIntervals: [{ row, pool: '301', draws: 18 }, { row: prior, pool: '301', draws: null }] }
  const view = gameView(({ path, body }) => {
    if (path.endsWith('/snapshots')) return emptyRoster
    if (body.action === 'read') return { ...data, page: body.page }
    if (body.action === 'preview') return { ok: true, counts: { added: 1, conflicts: 0, duplicates: 0 }, previewId: rev3 }
    if (body.action === 'import') return { ok: false, error: { code: 'wish-expired' } }
    return { ...gsList, characters: [{ ...gsList.characters[0], icon: 'https://example.invalid/hero.png' }] }
  }, { ...fixture(), appearance: editable('furina') })
  const { h, click, status } = view
  const wishes = () => wishView(view)
  const press = key => nodes(wishes()).find(n => n.props.onClick && text(n) === h.t(key)).props.onClick()
  const pool = () => nodes(wishes()).find(n => n.props['aria-label'] === h.t('wishPool'))
  view.render(); h.restore(); await settle()
  await click('同步角色'); click('祈愿'); wishes(); h.loadWishes(); await settle()
  pool().props.onChange({ target: { value: '301' } }); await settle()
  press('wishNext'); await settle()
  const file = { info: { version: 'v4.2' }, hk4e: [{ uid: gsProfile.uid, timezone: 8, list: [{ id: '95' }] }] }
  await nodes(wishes()).find(n => n.props.type === 'file').props.onChange({ target: { files: [{ size: 100, text: async () => JSON.stringify(file) }] } })
  const calls = () => h.requests.filter(r => r.path.endsWith('/wishes'))
  const before = calls().length
  for (const theme of pageThemes) {
    status.appearance = editable(theme); await h.panel().refresh()
    const output = wishes(), strip = part(output, 'mys-intervals')
    assert.match(text(strip), /琴.*18 抽.*旧记录.*未知/)
    assert.match(text(output), /仅统计导入记录.*不推断保底/)
    assert.ok(nodes(output).some(n => n.type === 'span' && text(n) === `${row.time} – ${row.time}`))
    assert.equal(strip.type, theme === 'compact' ? 'table' : 'ol')
    assert.equal(!!part(output, 'mys-wish-timeline'), theme === 'breeze')
    assert.equal(!!part(output, 'mys-wish-cards'), theme === 'starlight')
    assert.equal(nodes(strip).some(n => n.type === 'img'), false)
    assert.deepEqual(nodes(strip).filter(n => n.props.className === 'mys-avatar').map(n => text(n).trim()),
      theme === 'starlight' ? ['琴', '旧'] : [])
    assert.equal(pool().props.value, '301'); assert.match(text(output), /新增 1.*2 \/ 2/)
    assert.equal(calls().length, before)
  }
  assert.equal(calls().filter(r => r.body.action === 'preview').length, 1)
  await press('wishConfirm')
  assert.deepEqual(calls().at(-1).body, { action: 'import', rosterId: rev2, accountRevision: rev1, previewId: rev3 })
  assert.ok(text(wishes()).includes(h.t('wishExpired')))
  assert.match(text(wishes()), /总抽数.*47.*琴.*2 \/ 2/)
})

test('journal profile: wishes only render on their own page; legacy reads never invent intervals', async () => {
  const view = gameView(r => r.path.endsWith('/snapshots') ? bothServers : {
    ok: true, stats: { total: 77, five: 0, four: 1, pools: { 301: 77 } }, rows: [], page: 0, pages: 1
  })
  const { h, click, change, render } = view
  render(); h.restore(); await settle()
  const wishes = () => wishView(view)
  assert.equal(wishes(), null)
  assert.doesNotMatch(text(render()), /本地祈愿档案|总抽数/)
  assert.equal(h.requests.length, 1)
  click('祈愿'); wishes(); const leave = h.loadWishes(); await settle()
  assert.match(text(wishes()), /本地祈愿档案.*总抽数.*77/)
  assert.equal(part(wishes(), 'mys-intervals'), undefined)
  click('概览'); leave(); assert.equal(wishes(), null)
  change('原神区服', otherServer.uid); assert.equal(wishes(), null)
  assert.doesNotMatch(text(render()), /本地祈愿档案|总抽数/)
  assert.equal(h.requests.length, 2)
})

test('journal profile: late wish clear and import receipts never trigger off-page reads or leak a preview on return', async () => {
  for (const action of ['clear', 'import']) {
    const delayed = deferred()
    const view = gameView(({ path, body }) => {
      if (path.endsWith('/snapshots')) return emptyRoster
      if (path.endsWith('/characters')) return gsList
      if (body.action === 'preview') return { ok: true, counts: { added: 1, conflicts: 0, duplicates: 0 }, previewId: rev3 }
      if (body.action === action) return delayed.promise
      return { ok: true, stats: { total: 77, five: 0, four: 1, pools: { 301: 77 } }, rows: [], page: 0, pages: 1 }
    })
    const { h, click, render } = view
    const wishes = () => wishView(view)
    const press = key => nodes(wishes()).find(n => n.props.onClick && text(n) === h.t(key)).props.onClick()
    render(); h.restore(); await settle(); await click('同步角色'); click('祈愿')
    wishes(); const leave = h.loadWishes(); await settle()
    assert.match(text(wishes()), /总抽数.*77/)
    if (action === 'clear') press('wishClear')
    else {
      const file = { info: { version: 'v4.2' }, hk4e: [{ uid: gsProfile.uid, timezone: 8, list: [{ id: '95' }] }] }
      await nodes(wishes()).find(n => n.props.type === 'file').props.onChange({ target: { files: [{ size: 100, text: async () => JSON.stringify(file) }] } })
    }
    const saving = press(action === 'clear' ? 'wishSure' : 'wishConfirm')
    assert.equal(h.requests.at(-1).body.action, action)
    const count = h.requests.length
    click('概览'); leave()
    assert.equal(wishes(), null)
    delayed.resolve({ ok: true }); await saving; await settle()
    assert.equal(wishes(), null)
    assert.equal(h.requests.length, count)
    click('祈愿'); wishes(); h.loadWishes(); await settle()
    assert.deepEqual(h.requests.slice(count).map(r => r.body.action), ['read'])
    assert.match(text(wishes()), /总抽数.*77/)
    assert.doesNotMatch(text(wishes()), /新增 1/)
    assert.ok(!text(wishes()).includes(h.t(action === 'clear' ? 'wishErased' : 'wishSaved')))
  }
})

test('Genshin: preview selects only this UID and game, rejects oversize or unrelated files without uploading', async () => {
  const { h, click, render } = gameView(r => r.path.endsWith('/snapshots') ? emptyRoster : r.path.endsWith('/characters') ? gsList :
    { ok: true, counts: { added: 1, conflicts: 0, duplicates: 0 }, previewId: rev1 })
  render(); h.restore(); await settle()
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
  assert.equal(h.requests.length, 2)
  await select(file)
  assert.equal(h.requests[2].body.action, 'preview')
  assert.doesNotMatch(JSON.stringify(h.requests[2]), /other|500000002|hkrpg/)
  assert.match(text(wishes()), /新增 1/)
  assert.equal(h.requests.length, 3)
})

test('Genshin: an unsynced server never defaults to another archive when viewing or clearing wishes', async () => {
  const other = { uid: '500000002', region: 'cn_qd01' }
  const { h, click, change, render } = gameView(r => r.path.endsWith('/snapshots')
    ? { ...emptyRoster, profiles: [gsProfile, other] }
    : { ok: true, profiles: [gsProfile], stats: { total: 1, pools: {} }, rows: [] })
  render(); h.restore(); await settle()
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
  render(); h.restore(); await settle(); click('更新'); await click('更新角色'); click('祈愿')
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
  click('更新'); await click('更新详情')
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
  chooseGame(h, main)
  assert.equal(tab(main(), h.t('gsOverview')).props['aria-pressed'], true)
  const roster = () => {
    const entry = nodes(main()).find(n => n.type?.name === 'GenshinRoster')
    return h.render(entry.props.key, () => entry.type(entry.props))
  }
  const change = (label, value) => nodes(roster()).find(n => n.props['aria-label'] === label).props.onChange({ target: { value } })
  const sync = () => {
    nodes(roster()).find(n => n.props['aria-label'] === '更新')?.props.onClick()
    return (button(roster(), '同步角色') ?? button(roster(), '更新角色')).props.onClick()
  }
  assert.ok(!nodes(main()).some(n => n.props.id === 'mys-settings'))
  assert.match(text(roster()), /同步角色/)
  assert.equal(h.requests.length, 0)
  await sync()
  assert.deepEqual(writes(h)[0], { path: '/api/mys/genshin/characters', method: 'POST', body: { accountRevision: rev1 } })
  assert.match(text(roster()), /世界树/)
  change('原神区服', second.uid)
  await sync()
  tab(main(), h.t('gsCharacters')).props.onClick()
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
  chooseGame(h, main, h.t('checkinTab'))
  assert.ok(launch(main(), h))
  chooseGame(h, main)
  tab(main(), h.t('gsCharacters')).props.onClick()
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
  assert.match(text(main()), /旅行者测试.*已登录.*米游币余额.*1234/)
  chooseGame(h, main)
  assert.equal(nodes(main()).some(n => n.props.className === 'mys-overview'), false)
  assert.doesNotMatch(text(main()), /旅行者测试|已登录|米游币余额/)
  chooseGame(h, main, h.t('checkinTab'))
  assert.match(text(main()), /旅行者测试.*已登录.*米游币余额.*1234/)
})

test('Genshin: show why sync is disabled and offer SMS login if only the record session expired', async () => {
  const status = fixture()
  status.running = true
  status.login.hasStoken = true
  const h = harness({ respond: ({ method }) => method === 'GET' ? status : { ok: false, error: { code: 'login' } } })
  const main = () => h.render('section', () => h.tree(status))
  chooseGame(h, main)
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
  chooseGame(h, main)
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
  chooseGame(h, main)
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
  chooseGame(h, main)
  assert.equal(tab(main(), h.t('gsOverview')).props['aria-pressed'], true)
  assert.match(text(main()), /Overview.*Characters.*Weapons.*Artifacts.*Training.*Wishes/)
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
  assert.ok(all.indexOf(launch(all, h)) < all.indexOf(target) && all.indexOf(launch(all, h)) < all.indexOf(tables[0]))
  assert.ok(all.indexOf(tables[0]) < all.indexOf(account))
  const switches = all.filter((node) => node.type?.name === 'Switch' && node.props.label === h.t('enabled'))
  assert.equal(switches.length, 1)
  assert.ok(all.indexOf(switches[0]) < all.indexOf(tables[0]))
  assert.ok(!all.some((node) => node.type?.name === 'Button' && [h.t('taskPause'), h.t('taskResume')].includes(text(node))))
  const warning = all.find((node) => node.props?.['data-tone'] === 'warn' && text(node).includes(h.t('bannerCaptcha')))
  assert.ok(warning && all.indexOf(warning) < all.indexOf(tables[0]))
})

test('theme shell: one header action, local scenery or compact summary, and a focusable history link', () => {
  const h = harness(), scenes = new Set()
  for (const theme of ['furina', 'breeze', 'starlight', 'compact']) {
    const status = { ...fixture(), appearance: editable(theme) }
    status.community.balance = { totalPoints: 7777 }
    const tree = h.tree(status), all = nodes(tree)
    const hero = all.find(n => n.type === 'header')
    assert.ok(nodes(hero).includes(launch(tree, h)))
    const image = nodes(hero).find(n => n.type === 'img' && n.props.alt === '')
    if (theme === 'compact') {
      assert.equal(image, undefined)
      assert.match(text(hero), /米游币余额.*7777/)
      assert.ok(text(hero).includes(h.t('taskStatePaused')))
    } else {
      assert.match(image.props.src, /^data:image\/svg\+xml/)
      scenes.add(image.props.src)
    }
    const link = all.find(n => n.props['aria-controls'] === 'mys-results-heading')
    const heading = all.find(n => n.props.id === 'mys-results-heading')
    let focused = false
    heading.props.ref.current = { focus: () => { focused = true } }
    link.props.onClick()
    assert.ok(focused)
  }
  assert.equal(scenes.size, 3)
  assert.deepEqual(h.requests, [])
})

test('theme shell: the header date follows game check-in midnight and tolerates an invalid zone', t => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-12-25T17:00:00Z') })
  const h = harness(), status = fixture()
  status.config.timezone = 'Asia/Shanghai'
  status.lastResult = { date: '2026-12-26', results: [{ game: 'genshin', outcome: 'signed' }] }
  const header = () => part(h.tree(status), 'mys-hero')
  assert.match(text(part(header(), 'mys-date')), /12月26日/)
  assert.ok(text(header()).includes(h.t('gameToday')))
  status.timezone = 'UTC'
  assert.match(text(part(header(), 'mys-date')), /12月25日/)
  assert.ok(!text(header()).includes(h.t('gameToday')))
  status.timezone = 'Invalid/Zone'
  assert.match(text(part(header(), 'mys-date')), /12月2[56]日/)
})

test('theme shell: starlight segments count only known game outcomes today, never past or independent community results', () => {
  const h = harness(), status = { ...fixture(), timezone: 'UTC', appearance: editable('starlight') }
  const progress = () => nodes(h.tree(status)).find(n => n.props.role === 'progressbar')
  status.community.lastResult = { at: Date.now(), results: [{ outcome: 'success' }] }
  assert.equal(progress(), undefined)
  status.lastResult = { at: 123, date: '1970-01-01', results: [{ game: 'genshin', outcome: 'already' }, { game: 'starrail', outcome: 'error' }, { game: 'zzz', outcome: 'no-role' }] }
  assert.equal(progress(), undefined)
  status.lastResult.at = Date.now()
  status.lastResult.date = new Date().toISOString().slice(0, 10)
  assert.equal(progress().props['aria-valuemax'], 2)
  assert.equal(progress().props['aria-valuenow'], 1)
  status.lastResult.results = [{ game: 'zzz', outcome: 'no-role' }]
  assert.equal(progress(), undefined)
})

test('theme shell: historical and undated already/cached outcomes never claim today in either language or location', () => {
  for (const locale of ['zh', 'en']) {
    const h = harness({ locale }), status = fixture()
    status.timezone = 'Pacific/Honolulu'
    const day = timeZone => new Intl.DateTimeFormat('sv-SE', { timeZone }).format(new Date())
    const gameToday = day(status.timezone), communityToday = day('Asia/Shanghai')
    const old = '1970-01-01'
    const neutralGame = locale === 'zh' ? '已签到' : 'Already checked in'
    const neutralCommunity = locale === 'zh' ? '本机已记录接口接受' : 'Acceptance recorded locally'
    for (const [gameDate, communityDay, itemDay, gameCurrent, communityCurrent] of [
      [old, old, old, false, false], [undefined, undefined, undefined, false, false],
      [gameToday, old, old, true, false], [old, communityToday, undefined, false, true],
      [old, old, communityToday, false, true],
    ]) {
      status.lastResult = { date: gameDate, at: gameDate === old ? 123 : undefined, results: [{ game: 'genshin', outcome: 'already' }] }
      status.community.lastResult = { day: communityDay, results: [{ day: itemDay, outcome: 'cached-success' }] }
      const all = nodes(h.tree(status))
      const community = all.find(n => n.type?.name === 'CommunityResults')
      const labels = outcome => [...all, ...nodes(community.type(community.props))].filter(n => n.props['data-outcome'] === outcome).map(text)
      const game = gameCurrent ? h.t('outcomeAlready') : neutralGame
      const cached = communityCurrent ? h.t('communityOutcomeCached') : neutralCommunity
      assert.deepEqual(labels('already'), [game, game])
      assert.deepEqual(labels('cached-success'), [cached, cached])
    }
  }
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

test('empty and Host-busy panels never send a check-in even if callback is invoked', async () => {
  for (const [status, hint] of [[fixture(config([], false)), /至少.*签到项目/], [{ ...fixture(), running: true }, /签到.*进行/]]) {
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

test('Genshin: the community challenge points back to the visible check-in button in both languages', async () => {
  for (const [locale, label, hint] of [['zh', '签到', '切回「签到」'], ['en', 'Check-in', 'Return to Check-in.']]) {
    const { h, main, status } = gameView(undefined, fixture(), locale)
    status.community.captcha = gt3Widget
    await h.panel().refresh()
    const banner = part(main(), 'mys-banner')
    assert.ok(text(banner).includes(hint), text(banner))
    const back = nodes(banner).find(n => n.type?.name === 'Button')
    assert.equal(text(back), label)
    back.props.onClick()
    assert.equal(communityWidget(main()).props.challenge.challengeId, rev2)
    assert.deepEqual(writes(h), [])
  }
})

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
