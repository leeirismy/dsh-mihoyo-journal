import { apiHeaders, cookieHeader, signDs2 } from './ds.js'
import { request } from './http.js'
import { getRoles, isCaptcha, isLoginExpired, NOT_BOUND } from './mys.js'
import { validateCaptchaResult } from './sms-login.js'

// The record webview uses a different version pair from check-in (see THIRD_PARTY_NOTICES).
const RECORD = 'https://api-takumi-record.mihoyo.com'
const LIST_URL = `${RECORD}/game_record/app/genshin/api/character/list`
const DETAIL_URL = `${RECORD}/game_record/app/genshin/api/character/detail`
const CARD_API = `${RECORD}/game_record/app/card/wapi`
const CLIENT = { appVersion: '2.11.1', salt: 'xV8v4Qu54lUKrEYFZkJhB8cuOh9Asafs' }
export const ELEMENTS = ['Pyro', 'Hydro', 'Anemo', 'Electro', 'Dendro', 'Cryo', 'Geo']
const LOGIN_FIELDS = ['ltuid_v2', 'ltmid_v2', 'ltoken_v2', 'account_id_v2', 'account_mid_v2', 'ltuid', 'ltmid', 'ltoken', 'account_id']

function rejected(retcode) {
  if (isCaptcha(retcode)) return 'verification'
  if (isLoginExpired(retcode)) return 'login'
  if (NOT_BOUND.has(retcode)) return 'no-role'
  if (retcode === 10102) return 'private'
  return 'invalid'
}

export function portrait(value) {
  if (typeof value !== 'string' || value.length > 512) return null
  try {
    const url = new URL(value)
    if (url.protocol !== 'https:' || url.port || url.username || url.password
      || !['act-upload.mihoyo.com', 'upload-bbs.mihoyo.com', 'webstatic.mihoyo.com', 'act-webstatic.mihoyo.com'].includes(url.hostname)
      || !/\.(png|webp|jpe?g)$/i.test(url.pathname)) return null
    return url.origin + url.pathname
  } catch { return null }
}

function number(value, min, max) {
  const parsed = typeof value === 'string' && /^\d+$/.test(value) ? Number(value) : value
  return Number.isInteger(parsed) && parsed >= min && parsed <= max ? parsed : null
}

function characterContext(base) {
  return { level: number(base.level, 1, 100), constellation: number(base.actived_constellation_num, 0, 6),
    element: ELEMENTS.includes(base.element) ? base.element : null }
}

function character(row) {
  const base = row?.base ?? row
  const id = number(base?.id, 1, Number.MAX_SAFE_INTEGER)
  if (id === null || typeof base.name !== 'string' || !base.name.trim() || base.name.length > 80) return null
  return {
    id: String(id), name: base.name.trim(), icon: portrait(base.icon),
    ...characterContext(base), rarity: number(base.rarity, 1, 5),
    friendship: number(base.fetter ?? row.fetter, 0, 10),
  }
}

function label(value) {
  return typeof value === 'string' && value.trim() && value.length <= 100 ? value.trim() : null
}

function equipment(item) {
  return { name: label(item.name), rarity: number(item.rarity, 1, 5), icon: portrait(item.icon) }
}

function property(item, map) {
  const id = propertyId(item), info = map?.[id], expected = artifactLabels.get(id)
  const own = label(item?.name), mapped = label(info?.name) ?? label(info?.filter_name)
  const value = String(item?.value ?? item?.final ?? '').trim().replace(/\s*[%％]$/, '%')
  const name = own ?? mapped ?? expected
  if (!name || !/^[+-]?\d{1,9}(?:\.\d{1,8})?%?$/.test(value)) return null
  // Keep a readable conflict, but never treat a panel-only ID as an equipment roll.
  if (!expected) return panelIds.has(id) ? { name, value, unverified: true } : { name, value }
  const percent = ![2, 5, 8, 28].includes(id)
  const conflict = [own, mapped].some(s => s && panelKeys.get(s.toLowerCase()) !== panelKeys.get(expected))
  if (conflict || value.endsWith('%') !== percent) return { name, value, unverified: true }
  return { name: expected, value }
}

// Panel fields are display units, never fractions. Retain only independently
// verified values; selected_properties may repeat a row from another group.
export const panelRanges = {
  baseHp: [1, 100000], hp: [1, 500000], baseAtk: [1, 10000], atk: [1, 50000],
  baseDef: [1, 10000], def: [1, 50000], em: [0, 10000], cr: [-200, 500], cd: [0, 1000], er: [0, 1000],
}
// Record property IDs, not the inventory's similarly named flat/percentage rolls.
// https://github.com/BTMuli/TeyvatGuide/blob/ffaad5f11f3bb2c648e605952544f0d8e29a71f5/src/data/app/propMap.json
const properties = [
  [2000, 'hp', '生命值上限', '生命值', 'Max HP', 'HP'], [2001, 'atk', '攻击力', 'ATK'], [2002, 'def', '防御力', 'DEF'],
  [28, 'em', '元素精通', 'Elemental Mastery'], [20, 'cr', '暴击率', 'CRIT Rate'], [22, 'cd', '暴击伤害', 'CRIT DMG'],
  [23, 'er', '元素充能效率', '充能效率', 'Energy Recharge'], [26, 'heal', '治疗加成', 'Healing Bonus'],
  [27, 'incoming', '受治疗加成', 'Incoming Healing Bonus'], [29, 'physicalRes', '物理抗性', 'Physical RES'],
  [30, 'physical', '物理伤害加成', 'Physical DMG Bonus'], [80, 'cooldown', '冷却缩减', 'CD Reduction'],
  [81, 'shield', '护盾强效', 'Shield Strength'], [999999, 'stamina', '体力上限', 'Max Stamina'],
]
for (const [index, element] of ['Pyro', 'Electro', 'Hydro', 'Dendro', 'Anemo', 'Geo', 'Cryo'].entries()) {
  const prefix = '火雷水草风岩冰'[index]
  properties.push([40 + index, element, `${prefix}元素伤害加成`, `${element} DMG Bonus`],
    [50 + index, `${element}Res`, `${prefix}元素抗性`, `${element} RES`])
}
const propertyId = item => number(item?.property_type, 1, 999999)
const panelIds = new Map(properties.map(([id, key]) => [id, key]))
const panelKeys = new Map(properties.flatMap(([, key, ...names]) => names.map(name => [name.toLowerCase(), key])))
const artifactLabels = new Map([[2, '生命值'], [3, '生命值'], [5, '攻击力'], [6, '攻击力'], [8, '防御力'], [9, '防御力'],
  ...properties.filter(([id]) => [20, 22, 23, 26, 28, 30].includes(id) || (id >= 40 && id <= 46)).map(([id, , name]) => [id, name])])
export const bonusRanges = Object.fromEntries(properties.filter(([, key]) => !Object.hasOwn(panelRanges, key))
  .map(([, key]) => [key, key === 'stamina' ? [0, 1000] : [-200, 1000]]))
const baseKeys = { hp: 'baseHp', atk: 'baseAtk', def: 'baseDef' }

function panelKey(stat, map) {
  const id = propertyId(stat)
  if (stat?.property_type != null && (!id || id <= 9)) return null
  const info = map?.[id]
  const names = [label(stat?.name), label(info?.name) ?? label(info?.filter_name)].filter(Boolean)
  const keys = names.map(name => panelKeys.get(name.toLowerCase()))
  const key = panelIds.get(id) ?? keys[0]
  return key && keys.every(k => k === key) ? key : null
}

function characterPanel(row, map) {
  const values = new Map()
  function record(key, raw) {
    if (typeof raw !== 'string' && typeof raw !== 'number') return
    const percent = ['cr', 'cd', 'er'].includes(key) || (Object.hasOwn(bonusRanges, key) && key !== 'stamina')
    const match = /^([+-]?(?:\d{1,6}|\d{1,3},\d{3})(?:\.\d{1,8})?)\s*([%％]?)$/.exec(String(raw).trim())
    if (!match || Boolean(match[2]) !== percent) return
    const value = Number(match[1].replace(',', '')), [min, max] = panelRanges[key] ?? bonusRanges[key]
    if (value < min || value > max) return
    values.set(key, values.has(key) && values.get(key) !== value ? null : value)
  }
  for (const group of [row.base_properties, row.extra_properties, row.element_properties, row.selected_properties]) {
    if (!Array.isArray(group)) continue
    for (const stat of group) {
      const key = panelKey(stat, map)
      if (!key) continue
      record(key, stat?.final)
      if (baseKeys[key]) record(baseKeys[key], stat?.base)
    }
  }
  const context = characterContext(row.base ?? row)
  if (!values.size && Object.values(context).every(value => value == null)) return null
  const panel = { ...Object.fromEntries(Object.keys(panelRanges).map(key => [key, values.get(key) ?? null])), ...context }
  const bonuses = [...values].filter(([key, value]) => Object.hasOwn(bonusRanges, key) && value != null)
  if (bonuses.length) panel.bonuses = Object.fromEntries(bonuses)
  return panel
}

// Alternate sprints can appear before the burst. Use the three combat skill
// IDs in SkillOrder (https://github.com/EnkaNetwork/API-docs/blob/master/store/characters.json).
const combatSkills = {
  10000002: [10024, 10018, 10019], // Ayaka
  10000041: [10411, 10412, 10415], // Mona
}

function talentLevels(id, skills) {
  // skill_type separates active skills from passives, not normal/skill/burst.
  const active = Array.isArray(skills) ? skills.filter(s => s?.skill_type === 1 || s?.skill_type === '1') : []
  const order = combatSkills[id]
  if (order && active.some(s => s.skill_id != null)) {
    return order.map(key => number(active.find(s => s.skill_id === key || s.skill_id === String(key))?.level, 1, 20))
  }
  return [0, 1, 2].map(i => number(active[i]?.level, 1, 20))
}

export function hasLoadout({ weapon, artifacts, talents }) {
  return !!weapon || artifacts?.length > 0 || talents.some(Boolean)
}

function detail(row, map) {
  const id = number(row?.base?.id ?? row?.id, 1, Number.MAX_SAFE_INTEGER)
  if (!id) return null
  const talents = talentLevels(id, row.skills)
  const w = row.weapon
  const weapon = w && typeof w === 'object' && !Array.isArray(w) && (w.id || label(w.name)) ? {
    ...equipment(w), level: number(w.level, 1, 100), refinement: number(w.affix_level, 1, 5),
    type: number(row.base?.weapon_type ?? row.weapon_type ?? w.type, 1, 13),
  } : null
  const relics = row.relics ?? row.artifacts
  const artifacts = Array.isArray(relics) ? [] : null
  if (artifacts) for (const r of relics) {
    const pos = number(r?.pos, 1, 5)
    if (!pos || artifacts.some(a => a.pos === pos)) return null
    // Preserve missing slots: dropping a bad fourth roll looks like a valid three-roll artifact.
    artifacts.push({ ...equipment(r), pos, set: label(r.set?.name), level: number(r.level, 0, 20),
      main: property(r.main_property, map), subs: Array.isArray(r.sub_property_list)
        ? r.sub_property_list.slice(0, 4).map(s => property(s, map)) : [] })
  }
  const panel = characterPanel(row, map)
  // An explicit empty set can be shown, but alone cannot replace saved gear.
  if (artifacts == null && !hasLoadout({ weapon, artifacts, talents }) && !panel?.bonuses
    && !Object.keys(panelRanges).some(key => panel?.[key] != null)) return null
  return { id: String(id), talents, weapon, artifacts, ...(panel && { panel }) }
}

function recordCookies(auth) {
  return Object.fromEntries(Object.entries(auth.cookies).filter(([key]) => LOGIN_FIELDS.includes(key)))
}

function recordHeaders({ auth, config }, deviceId, body, query = '') {
  return {
    ...apiHeaders({ config: { ...config, client: CLIENT }, deviceId,
      signature: signDs2({ salt: CLIENT.salt, body, query }), cookie: cookieHeader(recordCookies(auth)) }),
    Origin: RECORD, Referer: 'https://webstatic.mihoyo.com', 'x-rpc-language': 'zh-cn', 'Content-Type': 'application/json',
  }
}

// Record challenges belong to one endpoint, not to the community sign-in API.
async function verificationData(context, deviceId, body) {
  const query = body === undefined ? 'is_high=true' : ''
  const url = query ? `${CARD_API}/createVerification?${query}` : `${CARD_API}/verifyVerification`
  const headers = recordHeaders(context, deviceId, body, query)
  headers['x-rpc-challenge_game'] = '2'
  headers['x-rpc-challenge_path'] = LIST_URL
  const response = await request(url, { method: query ? 'GET' : 'POST', body, headers, retries: 0, maxResponseBytes: 131072 })
  const { data, retcode } = response.json ?? {}
  if (isLoginExpired(retcode)) return { issue: 'login' }
  if (response.headers.has('x-rpc-aigis') || isCaptcha(retcode) || data?.is_risk || data?.risk_code || data?.verify_url) {
    return { issue: query ? 'widget-unavailable' : 'verification-extra' }
  }
  if (!response.ok) return { issue: query ? 'widget-unavailable' : 'verification-http' }
  if (!Number.isSafeInteger(retcode)) return { issue: query ? 'widget-unavailable' : 'verification-response' }
  if (retcode !== 0) return query ? { issue: 'widget-unavailable' } : { issue: 'verification-failed', retcode }
  return { data }
}

async function startVerification(context, deviceId, target) {
  const { data, issue } = await verificationData(context, deviceId)
  if (issue) return { issue }
  const widget = recordWidget(data)
  return widget ? { widget, target } : { issue: 'widget-unavailable' }
}

export function recordWidget(data) {
  if (typeof data?.gt !== 'string' || !/^[\w-]{1,256}$/.test(data.gt)
    || typeof data.challenge !== 'string' || !/^[\w-]{1,1024}$/.test(data.challenge)
    || data.use_v4 || (data.success != null && ![0, 1].includes(data.success))) return null
  return { captchaId: data.gt, challenge: data.challenge, newCaptcha: data.new_captcha !== 0 && data.new_captcha !== false,
    offline: data.success === 0, language: 'zho' }
}

export function ticketIssue(data) {
  if (data?.gt || data?.captcha || data?.geetest || data?.verification) return 'verification-extra'
  if (data?.success != null && ![true, 1].includes(data.success)) return 'verification-failed'
  if (typeof data?.challenge !== 'string' || !/^[A-Za-z0-9_~+/.=|:-]{1,4096}$/.test(data.challenge)) return 'verification-ticket'
}

export async function resumeRoster(context, deviceId, pending, result) {
  let proof
  try { proof = validateCaptchaResult('gt3', result) } catch { return { issue: 'invalid-proof' } }
  // Use the complete GT3 getValidate() result, not the widget's initial challenge.
  const response = await verificationData(context, deviceId, JSON.stringify(proof))
  if (response.issue) return response
  const { data } = response
  // The local deadline limits submission, not the official server's response time.
  const issue = ticketIssue(data)
  if (issue) return { issue }
  return readCharacters(context, deviceId, pending.target, data.challenge)
}

/** Read only bound profiles. Never use the check-in role cache or query arbitrary UIDs. */
export async function fetchRoster(context, deviceId, selection, onBound) {
  const { config, auth } = context
  const cookies = recordCookies(auth)
  const bound = await getRoles({ config, deviceId, cookies, biz: 'hk4e_cn', strict: true })
  if (!bound.ok) return { issue: bound.verificationRequired || isCaptcha(bound.retcode) ? 'binding-verification' : rejected(bound.retcode) }
  const profiles = bound.roles.map(({ uid, region, regionName, nickname, level }) => ({ uid, region, regionName, nickname, level: number(level, 1, 60) }))
  if (new Set(profiles.map(p => p.uid)).size !== profiles.length) return { issue: 'invalid' }
  if (profiles.some(p => !/^[1-9]\d{4,11}$/.test(p.uid) || !['cn_gf01', 'cn_qd01'].includes(p.region))) return { issue: 'invalid' }
  // Only a successful, validated binding response is evidence of unbinding.
  onBound?.(profiles)
  if (!profiles.length) return { issue: 'no-role' }
  if (!selection.uid && profiles.length > 1) return { profiles, profile: null }
  const profile = selection.uid ? profiles.find(p => p.uid === selection.uid && p.region === selection.region) : profiles[0]
  if (!profile) return { issue: 'unbound' }
  return readCharacters(context, deviceId, { profiles, profile })
}

// List and detail use the same official character verification path. A ticket
// is used once, for the exact request stored on the Host, never for later pages.
export async function readCharacters(context, deviceId, target, ticket) {
  const { profiles, profile, ids } = target
  const body = JSON.stringify({ role_id: Number(profile.uid), server: profile.region, ...(ids && { character_ids: ids.map(Number) }) })
  const headers = recordHeaders(context, deviceId, body)
  if (ticket) headers['x-rpc-challenge'] = ticket
  const response = await request(ids ? DETAIL_URL : LIST_URL, { method: 'POST', body, headers, retries: 0, maxResponseBytes: 2 * 1024 * 1024 })
  const { retcode, data } = response.json ?? {}
  if (response.ok && retcode === 1034 && !ticket && !response.headers.has('x-rpc-aigis') && !data?.verify_url) {
    return startVerification(context, deviceId, target)
  }
  if (response.headers.has('x-rpc-aigis') || data?.is_risk || data?.risk_code || data?.challenge || data?.verify_url || data?.gt || data?.captcha || data?.verification || data?.geetest) return { issue: 'verification' }
  if (!response.ok || retcode !== 0) return { issue: rejected(retcode) }
  const list = data?.list ?? data?.avatars
  if (!Array.isArray(list)) return { issue: 'invalid' }
  if (ids) {
    const details = list.map(row => detail(row, data.property_map))
    if (details.some(d => !d || !ids.includes(d.id)) || new Set(details.map(d => d.id)).size !== details.length) return { issue: 'invalid' }
    return { details, partial: details.length < ids.length, syncedAt: Date.now() }
  }
  const characters = list.map(character)
  if (characters.includes(null) || new Set(characters.map(c => c.id)).size !== characters.length) return { issue: 'invalid' }
  return { profiles, profile, characters, syncedAt: Date.now() }
}
