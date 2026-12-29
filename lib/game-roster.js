import { randomUUID } from 'node:crypto'
import { GAME_INDEX } from './config.js'
import { GameArchive } from './game-archive.js'
import { gameVerification, hasRecordChallenge, recordCookies, recordError, recordFailureCode, validateRecord } from './game-record.js'
import { withRequestGuard } from './http.js'
import { getRoles, NOT_BOUND } from './mys.js'
import { readStarRail } from './starrail-record.js'
import { readZzzDetail, readZzzList, ZzzDetailError } from './zzz-record.js'

const messages = {
  'account-changed': '登录会话已变更', 'roster-stale': '本轮更新已失效，请重新同步',
  'roster-storage': '无法读写本地角色数据', 'no-role': '当前账号未绑定该游戏', unbound: '当前账号未绑定所选区服和 UID',
  'binding-verification': '请在米游社确认账号绑定状态后再试', 'invalid-proof': '验证结果无效',
  login: '请重新登录米游社', private: '战绩访问受限，请检查米游社隐私设置', verification: '请前往米游社完成人工验证后再试',
  'rate-limit': '请求频繁，请稍后再试', invalid: '战绩数据格式异常', request: '战绩请求失败，请稍后再试',
}

function failure(issue, profiles, cause) {
  const code = Object.hasOwn(messages, issue) ? issue : 'request'
  const error = { code, message: messages[code] }
  if (code === 'invalid' && cause instanceof ZzzDetailError) error.detailReason = cause.detailReason
  if (code === 'verification' && ['record', 'create', 'verify', 'resume'].includes(cause?.stage)) {
    error.stage = cause.stage
    if (cause.retcode !== undefined) error.retcode = cause.retcode
  }
  if (profiles) error.bound = profiles.map(({ uid, region }) => ({ uid, region }))
  return { ok: false, error }
}

const sameTarget = (a, b) => a.uid === b.uid && a.region === b.region

// The combined response may include a roster row with no detail, or just a
// basic loadout. Keep known positions, but never count a bare name as covered.
function stage(item, detail) {
  const pieces = detail.slots.filter(slot => slot && slot !== 'unknown')
  if (!detail.panel.length && !detail.skills.some(s => s.level !== null)
    && !pieces.some(p => p.main?.value != null || p.subs.some(s => s.value !== null))) {
    item.partial = true
    if (detail.weapon === undefined && !pieces.length) return
  }
  item.details.push(detail)
}

async function bindings(game, context, deviceId) {
  const biz = GAME_INDEX.get(game).biz
  const { ok, roles, retcode, status, verificationRequired } = await getRoles({ config: context.config, deviceId,
    cookies: recordCookies(context.auth), biz, strict: true, requireComplete: true, extraRisk: hasRecordChallenge })
  if (!ok) {
    const issue = recordFailureCode(status, retcode, verificationRequired)
    if (issue) throw recordError(issue === 'verification' ? 'binding-verification' : issue)
    if (NOT_BOUND.has(retcode)) throw recordError('no-role')
    throw recordError(status === 200 && retcode === 0 ? 'invalid' : 'request')
  }
  // A bad sibling must not turn a partial response into evidence of unbinding.
  if (roles.length > 32) throw recordError()
  const profiles = roles.map(({ uid, region, regionName, nickname, level }) =>
    validateRecord(game, 'profile', { uid, region, regionName, nickname, level }))
  if (new Set(profiles.map(p => `${p.region}:${p.uid}`)).size !== profiles.length) throw recordError()
  return profiles
}

// Persist only the local request description while waiting, not credentials or proof.
async function readOrChallenge(request, read, target, valid = () => true) {
  const { game, action, body, context, deviceId, resume, proof } = request
  if (resume) {
    const recordTicket = await gameVerification(context, deviceId, game, resume.path, proof, resume.check)
    return { value: await read({ ...context, recordTicket, recordVersion: resume.check.version }) }
  }
  try { return { value: await read(context) } }
  catch (error) {
    if (!error.challengePath || !valid()) throw error
    const check = { version: error.retcode === 10035 ? 'gt4' : 'gt3', trace: error.challengeTrace }
    const widget = await gameVerification(context, deviceId, game, error.challengePath, undefined, check)
    if (!valid()) throw error
    return { widget, target: { ...target, action, body, path: error.challengePath, check: { ...check, captchaId: widget.captchaId } } }
  }
}

export class GameRosterFlow {
  #generation = 0

  constructor(directory) {
    this.archives = new Map(['starrail', 'zzz'].map(game => [game, new GameArchive(directory, game)]))
    this.grants = new Map()
  }

  #forget(id) {
    clearTimeout(this.grants.get(id)?.timer)
    this.grants.delete(id)
  }

  abandon(target) {
    if (target.action === 'details') this.#forget(target.body.rosterId)
  }

  reset() {
    // A binding request may still be in flight before any grant exists.
    this.#generation++
    for (const id of this.grants.keys()) this.#forget(id)
  }

  deleteAccount(owner) {
    let failed = false
    for (const [game, archive] of this.archives) {
      this.#invalidate(game, owner, () => true)
      try { archive.deleteAccount(owner) } catch { failed = true }
    }
    if (failed) throw new Error('incomplete roster cleanup')
  }

  #invalidate(game, owner, matches) {
    for (const [id, item] of this.grants) {
      if (item.game === game && item.owner === owner && matches(item.snapshot.profile)) this.#forget(id)
    }
  }

  async #characters(request, reply) {
    const { game, body, context, deviceId, isCurrent } = request
    const archive = this.archives.get(game), owner = context.accountId
    let profiles
    try {
      profiles = await withRequestGuard(isCurrent, () => bindings(game, context, deviceId))
    } catch (error) {
      if (!isCurrent()) return failure('account-changed')
      if (body.uid) this.#invalidate(game, owner, p => sameTarget(p, body))
      return failure(error.issue)
    }
    if (!isCurrent()) return failure('account-changed')
    const profile = body.uid ? profiles.find(p => sameTarget(p, body)) : profiles.length === 1 ? profiles[0] : null
    this.#invalidate(game, owner, p => (profile && sameTarget(profile, p)) || !profiles.some(bound => sameTarget(p, bound)))
    try {
      archive.pruneUnbound(owner, profiles)
    } catch {
      // A confirmed target remains usable in memory on a damaged/read-only disk.
      if (!body.uid && profiles.length > 1) return { ...reply, profiles, profile: null, unsaved: true }
      if (!profile) return failure('roster-storage', profiles)
    }
    if (!profiles.length) return failure('no-role', profiles)
    if (!profile) return body.uid ? failure('unbound', profiles) : { ...reply, profiles, profile: null }
    return this.#list(request, reply, { profiles, profile })
  }

  async #list(request, reply, { profiles, profile }) {
    const { game, body, context, deviceId, isCurrent } = request
    const archive = this.archives.get(game), owner = context.accountId
    let records
    try {
      const result = await withRequestGuard(isCurrent, () => readOrChallenge(request, async session => game === 'starrail'
        ? readStarRail(session, deviceId, profile) : { characters: await readZzzList(session, deviceId, profile), details: [] },
      { profiles, profile }))
      if (!isCurrent()) return failure('account-changed')
      if (result.widget) return result
      records = result.value
    } catch (error) {
      return isCurrent() ? failure(error.issue, profiles, error) : failure('account-changed')
    }
    const syncedAt = Date.now(), { characters, details } = records
    let saved
    try { saved = archive.saveRoster(owner, { profiles, profile, characters, syncedAt }) }
    catch { return failure('roster-storage', profiles) }
    const { snapshot, unsaved } = saved
    const list = { ...reply, profiles, profile, snapshot, ...(unsaved && { unsaved }) }
    if (!characters.length || (game === 'starrail' && body.mode === 'list')) return list
    const rosterId = randomUUID(), cursor = randomUUID(), done = game === 'starrail'
    const item = { game, owner, accountRevision: body.accountRevision, cursor, snapshot, diskSnapshot: unsaved ? null : snapshot,
      details: [], partial: false, detailTime: syncedAt, done, expiresAt: syncedAt + 1800000 }
    for (const detail of details) stage(item, detail)
    item.timer = setTimeout(() => this.#forget(rosterId), item.expiresAt - Date.now()).unref()
    this.grants.set(rosterId, item)
    return { ...list, rosterId, cursor, done }
  }

  async handle(request) {
    const { game, action, body, context, deviceId } = request
    const generation = this.#generation
    const isCurrent = () => generation === this.#generation && request.isCurrent()
    const archive = this.archives.get(game), owner = context.accountId
    const { accountRevision, rosterId, cursor } = body
    const reply = { ok: true, game, accountRevision }
    if (!isCurrent()) return failure('account-changed')
    if (action === 'characters') return request.resume ? this.#list({ ...request, isCurrent }, reply, request.resume)
      : this.#characters({ ...request, isCurrent }, reply)
    if (action === 'snapshots' && body.action === 'read') {
      try {
        const { profiles, snapshots } = archive.read(owner)
        return { ...reply, profiles, snapshots }
      } catch { return failure('roster-storage') }
    }
    const item = this.grants.get(rosterId)
    if (!item || item.game !== game || item.owner !== owner || item.accountRevision !== accountRevision
      || item.done !== (action === 'snapshots')) return failure('roster-stale')
    const valid = () => {
      if (this.grants.get(rosterId) !== item || item.cursor !== cursor) return false
      if (Date.now() < item.expiresAt) return true
      this.#forget(rosterId)
      return false
    }
    if (!valid()) return failure('roster-stale')
    if (item.done) {
      this.#forget(rosterId)
      try { return { ...reply, ...archive.saveDetails(owner, item) } }
      catch { return failure('roster-storage') }
    }
    const { characters, profile } = item.snapshot, offset = item.details.length
    // Recheck the grant at dispatch and before staging a success. A refusal or
    // transport failure after dispatch must never invite a stale-grant retry.
    let detail, firstAuthorized
    try {
      const result = await withRequestGuard(isCurrent, () => readOrChallenge(request,
        session => readZzzDetail(session, deviceId, profile, characters[offset].id), { expiresAt: item.expiresAt }, valid),
        () => {
          const allowed = valid()
          firstAuthorized ??= allowed
          return allowed
        })
      if (result.widget) return result
      detail = result.value
    } catch (error) {
      this.#forget(rosterId)
      if (!isCurrent()) return failure('account-changed')
      if (firstAuthorized === false && !request.resume) return failure('roster-stale')
      return failure(error.issue, undefined, error)
    }
    if (!isCurrent()) return failure('account-changed')
    if (!valid()) return failure('roster-stale')
    stage(item, detail)
    item.detailTime = Date.now()
    item.done = item.details.length === characters.length
    item.cursor = randomUUID()
    return { ...reply, rosterId, cursor: item.cursor, offset, covered: item.details.length, total: characters.length,
      done: item.done, partial: item.partial }
  }
}
