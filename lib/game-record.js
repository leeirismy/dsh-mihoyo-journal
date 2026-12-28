import { portrait } from './genshin.js'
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
export function display(value, unit) {
  if (!unit || (typeof value !== 'string' && typeof value !== 'number')) return null
  const match = /^([+-]?(?:\d{1,9}|\d{1,3}(?:,\d{3}){1,2})(?:\.\d{1,8})?)\s*([%％]?)$/.exec(String(value).trim())
  return match && !!match[2] === (unit === 'percent') ? Number(match[1].replaceAll(',', '')) : null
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

function contract(regions, rarity, maxLevel, maxProfile) {
  const profile = shape({ uid: s => id(s) && s.length >= 5 && s.length <= 12, region: s => regions.includes(s),
    regionName: optional(text), nickname: optional(text), level: optional(integer(1, maxProfile)) })
  const item = { id, name: optional(label), icon: optional(url => portrait(url) === url), rarity: optional(rarity),
    level: optional(integer(1, maxLevel)) }
  const hero = shape({ ...item, name: label, role: optional(label), element: optional(label), rank: optional(integer(0, 6)) })
  const weapon = shape({ ...item, refinement: optional(integer(1, 5)) })
  const gear = shape({ ...item, level: optional(integer(0, 15)), pos: integer(1, 6), setId: optional(id), setName: optional(label),
    main: optional(roll), subs: list(4, roll), subsComplete: b => typeof b === 'boolean' })
  const slots = list(6, (row, i) => row === null || row === 'unknown' || (gear(row) && row.pos === i + 1))
  const fields = { id, panel: list(128, panel), skills: list(128, skill), slots: a => slots(a) && a.length === 6 }
  const withoutWeapon = shape(fields), withWeapon = shape({ ...fields, weapon: optional(weapon) })
  return { profile, hero, detail: row => withoutWeapon(row) || withWeapon(row) }
}

const contracts = {
  starrail: contract(['prod_gf_cn', 'prod_qd_cn'], integer(1, 5), 80, 70),
  zzz: contract(['prod_gf_cn'], r => ['S', 'A', 'B'].includes(r), 60, 60),
}

export function validateRecord(game, kind, value) {
  if (typeof game !== 'string' || typeof kind !== 'string' || !Object.hasOwn(contracts, game)
    || !Object.hasOwn(contracts[game], kind) || !contracts[game][kind](value)) {
    throw recordError()
  }
  return value
}

// Same webview client and login-only fields as the existing Genshin record
// reader. No wish credential, challenge receipt, redirect or automatic retry.
const origin = 'https://api-takumi-record.mihoyo.com'
const client = { appVersion: '2.11.1', salt: 'xV8v4Qu54lUKrEYFZkJhB8cuOh9Asafs' }
const loginFields = ['ltuid_v2', 'ltmid_v2', 'ltoken_v2', 'account_id_v2', 'account_mid_v2', 'ltuid', 'ltmid', 'ltoken', 'account_id']

export function recordCookies(auth) {
  return Object.fromEntries(Object.entries(auth.cookies).filter(([key, value]) => loginFields.includes(key)
    && typeof value === 'string' && !/[;\r\n]/.test(value)))
}

function challenged(data) {
  return data?.is_risk || data?.risk_code || data?.verify_url || data?.gt || data?.captcha || data?.geetest
    || data?.challenge || data?.verification
}

export function hasRecordChallenge(data) {
  return Boolean(challenged(data) || challenged(data?.gt_result))
}

export async function readGameRecord({ auth, config }, deviceId, game, endpoint, profile, agentId) {
  validateRecord(game, 'profile', profile)
  const query = new URLSearchParams({ role_id: profile.uid, server: profile.region })
  let url
  if (game === 'starrail' && endpoint === 'avatar/info' && agentId === undefined) {
    url = `${origin}/game_record/app/hkrpg/api/avatar/info`
    query.set('need_wiki', 'true')
  } else if (game === 'zzz' && endpoint === 'avatar/basic' && agentId === undefined) {
    url = `${origin}/event/game_record_zzz/api/zzz/avatar/basic`
  } else if (game === 'zzz' && endpoint === 'avatar/info' && (id(agentId) || (Number.isSafeInteger(agentId) && agentId > 0))) {
    url = `${origin}/event/game_record_zzz/api/zzz/avatar/info`
    query.set('id_list[]', agentId)
  } else throw recordError()
  query.sort()
  // The record client takes sorted, literal keys (id_list[]); only the URL
  // uses percent encoding. All keys and value domains are fixed above.
  const params = game === 'zzz' ? [...query].map(pair => pair.join('=')).join('&') : query
  const headers = {
    ...apiHeaders({ config: { ...config, client }, deviceId, cookie: cookieHeader(recordCookies(auth)),
      signature: signDs2({ salt: client.salt, query: params }) }),
    Origin: origin, Referer: 'https://webstatic.mihoyo.com', 'x-rpc-language': 'zh-cn', 'Content-Type': 'application/json',
  }
  let response
  try {
    response = await request(`${url}?${query}`, { headers, retries: 0, maxResponseBytes: 8 * 1024 * 1024 })
  } catch {
    // HttpError includes the full URL and can carry arbitrary network text.
    throw recordError('request')
  }
  const { retcode, data } = response.json ?? {}
  if (response.headers.has('x-rpc-aigis') || hasRecordChallenge(data)
    || isCaptcha(retcode) || [10035, 5003, 10041].includes(retcode)) throw recordError('verification')
  if (isLoginExpired(retcode)) throw recordError('login')
  if (retcode === 10102) throw recordError('private')
  if (response.status === 429 || [10101, -110, 1028].includes(retcode)) throw recordError('rate-limit')
  if (response.status !== 200) throw recordError('request')
  if (!Number.isSafeInteger(retcode)) throw recordError()
  if (retcode !== 0) throw recordError('request')
  return data
}
