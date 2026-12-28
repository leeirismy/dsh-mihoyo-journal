import { portrait, recordWidget, ticketIssue } from './genshin.js'
import { validateCaptchaResult } from './sms-login.js'
import { validGt4RiskType } from './captcha-frame.js'
import { apiHeaders, cookieHeader, signDs2 } from './ds.js'
import { request } from './http.js'
import { isCaptcha, isLoginExpired } from './mys.js'

export function recordError(issue = 'invalid') {
  return Object.assign(new Error(`Game record: ${issue}`), { issue })
}

export function recordLabel(value) {
  return typeof value === 'string' && value.length <= 100 && value.trim() ? value.trim() : null
}
export function rows(value) {
  if (value == null) return []
  if (!Array.isArray(value)) throw recordError()
  return value
}
export function parseDisplayedStat(value, unit) {
  if (!unit || (typeof value !== 'string' && typeof value !== 'number')) return null
  const match = /^([+-]?(?:\d{1,9}|\d{1,3}(?:,\d{3}){1,2})(?:\.\d{1,8})?)\s*([%％]?)$/.exec(String(value).trim())
  return match && !!match[2] === (unit === 'percent') ? Number(match[1].replaceAll(',', '')) : null
}

// Compare source IDs before a conflicting label or unit can change the display key.
export function parseGearRolls(primary, active, codeOf, parse, pendingFourth = false) {
  const entries = [primary, ...active], codes = entries.map(codeOf)
  const [main, ...subs] = entries.map((entry, i) => {
    if (i === 0 && entry == null) return null
    const stat = parse(entry), code = codes[i]
    return codes.indexOf(code) === codes.lastIndexOf(code) ? stat : { ...stat, value: null, unit: null }
  })
  const subsComplete = main?.value != null && (subs.length === 4 || (subs.length === 3 && pendingFourth))
    && subs.every(sub => sub.value !== null)
  return { main, subs, subsComplete }
}

// Compact enumeration of the 784 exact, cross-checked tuples pinned in
// THIRD_PARTY_NOTICES. Never decode an incoming ID or extend these ranges
// without checking a new intersection (including the slot and rarity).
const starRailSets = new Map()
for (const rarity of [2, 3, 4, 5]) {
  for (const [start, end, positions] of [[101, 134, [1, 2, 3, 4]], [301, 330, [5, 6]]]) {
    for (let set = start; set <= end; set++) for (const pos of positions) {
      starRailSets.set(`${rarity + 1}${set}${pos}`, { pos, rarity, setId: String(set) })
    }
  }
}
// Separately attested exceptions, not part of the 784-row fingerprint.
for (const [itemId, pos, setId] of [
  ['55001', 3, '101'], ['55002', 4, '101'], ['55003', 3, '102'],
  ['55004', 3, '103'], ['55005', 4, '103'], ['55006', 3, '105'],
]) starRailSets.set(itemId, { pos, rarity: 4, setId })

export function starRailSetId(itemId, pos, rarity) {
  const match = starRailSets.get(String(itemId))
  return match && match.pos === pos && match.rarity === rarity ? match.setId : null
}

export function canPreviewFourth({ rarity, level }) {
  return rarity === 5 && level !== null && level < 3
}

const optional = check => value => value === null || check(value)
const integer = (min, max) => n => Number.isSafeInteger(n) && n >= min && n <= max
const number = n => Number.isFinite(n) && Math.abs(n) <= 1e9
const text = s => typeof s === 'string' && s.length <= 100 && !/[\x00-\x1f\x7f]/.test(s)
const label = s => text(s) && s.trim() !== ''
const id = s => typeof s === 'string' && /^[1-9]\d{0,15}$/.test(s) && Number.isSafeInteger(Number(s))
const key = s => typeof s === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9_:-]{0,63}$/.test(s)
const unit = s => s === 'flat' || s === 'percent'

// Reject extra keys even deep in a snapshot. Sparse slots must not turn into
// explicit empty slots when JSON.stringify serializes a hole as null.
function shape(fields) {
  const entries = Object.entries(fields)
  return row => row !== null && typeof row === 'object' && Object.getPrototypeOf(row) === Object.prototype
    && Object.keys(row).length === entries.length && entries.every(([k, check]) => Object.hasOwn(row, k) && check(row[k]))
}
function list(max, check) {
  return rows => Array.isArray(rows) && rows.length <= max && Object.keys(rows).length === rows.length
    && Array.from(rows).every(check)
}

const metric = { key, name: optional(label), unit: optional(unit) }
const panel = shape({ ...metric, base: optional(number), final: optional(number) })
const skill = shape({ key, name: optional(label), level: optional(integer(0, 100)) })
const stat = shape({ ...metric, value: optional(number), raw: optional(label) })
const roll = row => stat(row) && (row.value === null || row.unit !== null)

function validGearClaims(game, piece) {
  const { id, pos, rarity, setId, main, subs, subsComplete } = piece
  if (game === 'starrail' && setId !== null && setId !== starRailSetId(id, pos, rarity)) return false
  // Even old imports rejected repeated readable subs. Main conflicts are checked separately.
  const readable = subs.filter(s => s.value !== null)
  if (new Set(readable.map(s => `${s.key}:${s.unit}`)).size !== readable.length) return false
  if (!subsComplete) return true
  // Previews are not stored. Only the original three-roll exception can survive a round trip.
  const pendingFourth = game === 'starrail' && canPreviewFourth(piece) && subs.length === 3
  if (!main || (subs.length !== 4 && !pendingFourth)) return false
  // Old Star Rail snapshots could mark the subs complete with an unreadable main.
  // Keep them readable; the comparison also requires a readable main to fill zeros.
  const legacyMain = game === 'starrail' && main.value === null && main.unit === null
  return (legacyMain || main.value !== null) && subs.every(s => s.value !== null)
    && [main, ...subs].every(s => s.value === null || parseDisplayedStat(s.raw, s.unit) === s.value)
}

function contract(game, regions, rarity, maxLevel, maxProfile) {
  const profile = shape({ uid: s => id(s) && s.length >= 5 && s.length <= 12, region: s => regions.includes(s),
    regionName: optional(text), nickname: optional(text), level: optional(integer(1, maxProfile)) })
  const item = { id, name: optional(label), icon: optional(url => portrait(url) === url), rarity: optional(rarity),
    level: optional(integer(1, maxLevel)) }
  const hero = shape({ ...item, name: label, role: optional(label), element: optional(label), rank: optional(integer(0, 6)) })
  const weapon = shape({ ...item, refinement: optional(integer(1, 5)) })
  const gear = shape({ ...item, level: optional(integer(0, 15)), pos: integer(1, 6), setId: optional(id), setName: optional(label),
    main: optional(roll), subs: list(4, roll), subsComplete: b => typeof b === 'boolean' })
  const slots = list(6, (row, i) => row === null || row === 'unknown'
    || (gear(row) && row.pos === i + 1 && validGearClaims(game, row)))
  const fields = { id, panel: list(128, panel), skills: list(128, skill), slots: a => slots(a) && a.length === 6 }
  const withoutWeapon = shape(fields), withWeapon = shape({ ...fields, weapon: optional(weapon) })
  return { profile, hero, detail: row => withoutWeapon(row) || withWeapon(row) }
}

const contracts = {
  starrail: contract('starrail', ['prod_gf_cn', 'prod_qd_cn'], integer(1, 5), 80, 70),
  zzz: contract('zzz', ['prod_gf_cn'], r => ['S', 'A', 'B'].includes(r), 60, 60),
}

export function validateRecord(game, kind, value, legacyRollType) {
  if (typeof game !== 'string' || typeof kind !== 'string' || !Object.hasOwn(contracts, game)
    || !Object.hasOwn(contracts[game], kind) || !contracts[game][kind](value)) {
    throw recordError()
  }
  if (kind === 'detail') for (const piece of value.slots) {
    const main = piece?.main
    if (main?.value == null) continue
    // Only the Star Rail disk reader can resolve and downgrade a known source.
    if (piece.subs.some(s => s.value !== null && s.key === main.key && s.unit === main.unit)
      && !(game === 'starrail' && legacyRollType?.(main) != null)) throw recordError()
  }
  return value
}

// Same webview client and login-only fields as the existing Genshin record
// reader. No wish credential, redirect or automatic retry.
const origin = 'https://api-takumi-record.mihoyo.com'
const starRailInfo = `${origin}/game_record/app/hkrpg/api/avatar/info`
const zzzAvatar = `${origin}/event/game_record_zzz/api/zzz/avatar/`
const client = { appVersion: '2.11.1', salt: 'xV8v4Qu54lUKrEYFZkJhB8cuOh9Asafs' }
const loginFields = ['ltuid_v2', 'ltmid_v2', 'ltoken_v2', 'account_id_v2', 'account_mid_v2', 'ltuid', 'ltmid', 'ltoken', 'account_id']

export function recordCookies(auth) {
  return Object.fromEntries(Object.entries(auth.cookies).filter(([key, value]) => loginFields.includes(key)
    && typeof value === 'string' && !/[;\r\n]/.test(value)))
}

function riskFlag(value) {
  return Boolean(value) && value !== '0' && value !== 'false'
}

function versionConflict(data, v4) {
  if (data?.gt_version != null && data.gt_version !== (v4 ? 'v4' : 'v3')) return true
  return v4 ? data?.use_v4 != null && ![true, 1, '1', 'true'].includes(data.use_v4) : riskFlag(data?.use_v4)
}

function challenged(data, v4 = false) {
  return riskFlag(data?.is_risk) || riskFlag(data?.risk_code) || data?.verify_url || data?.gt || data?.captcha || data?.geetest
    || data?.challenge || data?.verification || data?.v4 || versionConflict(data, v4)
}

export function hasRecordChallenge(data, v4 = false) {
  return Boolean(challenged(data, v4) || challenged(data?.gt_result, v4))
}

// Both game pages route 10035 to toolcomsrv GT4. 10041 is an access
// restriction, not a challenge. Keep legacy card requests separate.
const WIDGET_RISK_CODES = new Set([1034, 10035, 5003])
const riskApi = 'https://api-takumi.mihoyo.com/event/toolcomsrv/risk/'

// On a widget-eligible code the risk flags may describe the same check, not
// another one. Never take widget configuration or a receipt from the response.
function compatibleRisk(data, retcode) {
  if (data == null) return true
  if (typeof data !== 'object' || Array.isArray(data)) return false
  const { is_risk, risk_code, gt, challenge, ...other } = data
  if (riskFlag(is_risk) && ![true, 1, '1', 'true'].includes(is_risk)) return false
  if (riskFlag(risk_code) && ![retcode, String(retcode)].includes(risk_code)) return false
  const v4 = retcode === 10035
  if ((gt || challenge) && (v4 || !recordWidget({ gt, challenge, success: data.success }))) return false
  return !challenged(other, v4)
}

function verificationError(stage, retcode) {
  const error = recordError('verification')
  error.stage = stage
  if (Number.isSafeInteger(retcode) && retcode !== 0 && Math.abs(retcode) <= 99999) error.retcode = retcode
  return error
}

export function recordFailureCode(status, retcode, verificationRequired) {
  if (verificationRequired || isCaptcha(retcode) || [10035, 5003, 10041].includes(retcode)) return 'verification'
  if (isLoginExpired(retcode)) return 'login'
  if (retcode === 10102) return 'private'
  if (status === 429 || [10101, -110, 1028].includes(retcode)) return 'rate-limit'
  return null
}

function gameHeaders({ auth, config }, deviceId, query, body) {
  return {
    ...apiHeaders({ config: { ...config, client }, deviceId, cookie: cookieHeader(recordCookies(auth)),
      signature: signDs2({ salt: client.salt, query, body }) }),
    Origin: origin, Referer: 'https://webstatic.mihoyo.com', 'x-rpc-language': 'zh-cn', 'Content-Type': 'application/json',
  }
}

function v4Widget(data) {
  const captchaId = data?.captcha_id, riskType = data?.risk_type
  if (typeof captchaId !== 'string' || !/^[\w-]{1,256}$/.test(captchaId) || hasRecordChallenge(data, true)) return null
  if (riskType != null && riskType !== '' && !validGt4RiskType(riskType)) return null
  return { captchaId, ...(riskType && { riskType }), language: 'zho' }
}

function verificationBody(check, appKey, result) {
  let proof
  try { proof = validateCaptchaResult(check.version, result) }
  catch { throw recordError('invalid-proof') }
  if (check.version === 'gt3') return JSON.stringify(proof)
  if (proof.captcha_id !== check.captchaId) throw recordError('invalid-proof')
  const { lot_number, captcha_output, pass_token, gen_time } = proof
  return JSON.stringify({ gt_version: 'v4', app_key: appKey, v4: { lot_number, captcha_output, pass_token, gen_time } })
}

// Only the Host selects the version and endpoint, never the client submission.
export async function gameVerification(context, deviceId, game, path, result, check = { version: 'gt3' }) {
  const sr = game === 'starrail' && path === starRailInfo
  if (!sr && !(game === 'zzz' && [zzzAvatar + 'basic', zzzAvatar + 'info'].includes(path))) throw recordError()
  const start = result === undefined, v4 = check.version === 'gt4'
  const appKey = sr ? 'hkrpg_game_record' : 'game_record_zzz'
  const body = start ? undefined : verificationBody(check, appKey, result)
  const query = !start ? '' : v4 ? `app_key=${appKey}&is_high=true` : 'is_high=false'
  const url = v4 ? riskApi + (start ? 'createGeetest?' + query : 'verifyGeetest')
    : `${origin}/game_record/app/card/wapi/${start ? 'createVerification?' + query : 'verifyVerification'}`
  const headers = gameHeaders(context, deviceId, query, body)
  headers['x-rpc-challenge_game'] = sr ? '6' : '8'
  headers['x-rpc-challenge_path'] = v4 ? path : new URL(path).pathname
  if (v4) {
    headers['x-rpc-gt_version'] = 'v4'
    if (check.trace) headers['x-rpc-challenge_trace'] = check.trace
  }
  const stage = start ? 'create' : 'verify'
  const response = await request(url, { method: start ? 'GET' : 'POST', body, headers, retries: 0, maxResponseBytes: 131072 })
    .catch(() => { throw verificationError(stage) })
  const { retcode, data } = response.json ?? {}
  // Only the expected widget fields (or the verified ticket) are exempt from risk checks.
  const { challenge, gt, v4: config, ...rest } = data ?? {}
  const issue = recordFailureCode(response.status, retcode, response.headers.has('x-rpc-aigis') || hasRecordChallenge(rest, v4))
  if (issue && issue !== 'verification') throw recordError(issue)
  if (issue || response.status !== 200 || retcode !== 0) throw verificationError(stage, retcode)
  if (v4 && start) {
    const widget = v4Widget(config)
    if (!widget || gt || challenge) throw verificationError(stage)
    return widget
  }
  if (config != null) throw verificationError(stage)
  if (!start) {
    if (ticketIssue(data)) throw verificationError(stage)
    return challenge
  }
  const flag = data?.new_captcha
  if (flag != null && ![true, false, 1, 0, '1', '0', 'true', 'false'].includes(flag)) throw verificationError(stage)
  const widget = recordWidget({ gt, challenge, success: data?.success, use_v4: riskFlag(data?.use_v4),
    new_captcha: flag == null || riskFlag(flag) })
  if (!widget) throw verificationError(stage)
  return widget
}

export async function readGameRecord(context, deviceId, game, endpoint, profile, agentId) {
  validateRecord(game, 'profile', profile)
  const query = new URLSearchParams({ role_id: profile.uid, server: profile.region })
  let url
  if (game === 'starrail' && endpoint === 'avatar/info' && agentId === undefined) {
    url = starRailInfo
    query.set('need_wiki', 'true')
  } else if (game === 'zzz' && endpoint === 'avatar/basic' && agentId === undefined) {
    url = zzzAvatar + 'basic'
  } else if (game === 'zzz' && endpoint === 'avatar/info' && (id(agentId) || (Number.isSafeInteger(agentId) && agentId > 0))) {
    url = zzzAvatar + 'info'
    query.set('id_list[]', agentId)
  } else throw recordError()
  query.sort()
  // The record client takes sorted, literal keys (id_list[]); only the URL
  // uses percent encoding. All keys and value domains are fixed above.
  const params = game === 'zzz' ? [...query].map(pair => pair.join('=')).join('&') : query
  const headers = gameHeaders(context, deviceId, params)
  if (context.recordTicket) headers['x-rpc-challenge'] = context.recordTicket
  let response
  try {
    response = await request(`${url}?${query}`, { headers, retries: 0, maxResponseBytes: 8 * 1024 * 1024 })
  } catch {
    // HttpError includes the full URL and can carry arbitrary network text.
    throw recordError('request')
  }
  const { retcode, data } = response.json ?? {}
  const aigis = response.headers.has('x-rpc-aigis')
  if (response.status === 200 && WIDGET_RISK_CODES.has(retcode) && !context.recordTicket && !aigis
    && compatibleRisk(data, retcode) && compatibleRisk(data?.gt_result, retcode)) {
    const error = Object.defineProperty(verificationError('record', retcode), 'challengePath', { value: url })
    const trace = response.headers.get('x-trace-id')
    if (retcode === 10035 && trace && /^[\w.:-]{1,128}$/.test(trace)) Object.defineProperty(error, 'challengeTrace', { value: trace })
    throw error
  }
  const issue = recordFailureCode(response.status, retcode, aigis || hasRecordChallenge(data, context.recordVersion === 'gt4'))
  if (issue === 'verification') throw verificationError(context.recordTicket ? 'resume' : 'record', retcode)
  if (issue) throw recordError(issue)
  if (response.status !== 200) throw recordError('request')
  if (!Number.isSafeInteger(retcode)) throw recordError()
  if (retcode !== 0 && context.recordTicket) throw verificationError('resume', retcode)
  if (retcode !== 0) throw recordError('request')
  return data
}
