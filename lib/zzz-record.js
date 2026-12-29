import { portrait } from './genshin.js'
import { parseDisplayedStat, parseGearRolls, readGameRecord, recordError, recordLabel as label, validateRecord } from './game-record.js'

const elements = { 200: 'Physical', 201: 'Fire', 202: 'Ice', 203: 'Electric', 204: 'Wind', 205: 'Ether', 300: 'Lumiflux' }
const specialties = [null, 'Attack', 'Stun', 'Anomaly', 'Support', 'Defense', 'Rupture', 'Armorer']
const skillNames = { 0: '普通攻击', 1: '特殊技', 2: '闪避', 3: '连携技', 5: '核心技', 6: '支援技' }

function integer(value) {
  const n = typeof value === 'string' && /^(?:0|[1-9]\d{0,15})$/.test(value) ? Number(value) : value
  return Number.isSafeInteger(n) && n >= 0 ? n : null
}
// Only fixed parser labels cross the route boundary. Never attach the input.
export class ZzzDetailError extends Error {
  constructor(reason) {
    super('Game record: invalid')
    this.issue = 'invalid'
    this.detailReason = reason
  }
}

function detailRows(value, reason) {
  if (value == null) return []
  if (!Array.isArray(value)) throw new ZzzDetailError(reason)
  return value
}

function id(value, reason) {
  const n = integer(value)
  if (!n) throw reason ? new ZzzDetailError(reason) : recordError()
  return String(n)
}
function item(row, reason) {
  return { id: id(row?.id, reason), name: label(row.name), icon: portrait(row.icon), level: integer(row.level), rarity: label(row.rarity) }
}

export function parseZzzList(data) {
  const rows = data?.avatar_list
  if (!Array.isArray(rows) || !rows.length || rows.length > 1024) throw recordError()
  const seen = new Set()
  return rows.map(row => {
    const agent = id(row?.id)
    if (seen.has(agent)) throw recordError()
    seen.add(agent)
    return validateRecord('zzz', 'hero', { id: agent, name: label(row.name_mi18n), icon: portrait(row.role_square_url),
      level: integer(row.level), rank: integer(row.rank), rarity: ['S', 'A'].includes(row.rarity) ? row.rarity : null,
      element: elements[integer(row.element_type)] ?? null, role: specialties[integer(row.avatar_profession)] ?? null })
  })
}

// Display units belong to the property ID, not the label. In particular,
// percentages here are already in points, not fractions or upgrade counts.
const panelTypes = new Map(), discTypes = new Map()
for (const [panelId, discId, key, name, unit = 'percent', panelUnit = unit] of [
  [1, 11103, 'hp', '生命值', 'flat'], [2, 12103, 'atk', '攻击力', 'flat'], [3, 13103, 'def', '防御力', 'flat'],
  [null, 11102, 'hp', '生命值'], [null, 12102, 'atk', '攻击力'], [null, 13102, 'def', '防御力'],
  [5, 20103, 'cr', '暴击率'], [6, 21103, 'cd', '暴击伤害'], [9, 23103, 'penRatio', '穿透率'], [232, 23203, 'pen', '穿透值', 'flat'],
  [4, 12202, 'impact', '冲击力', 'percent', 'flat'], [11, 30502, 'energy', '能量自动回复', 'percent', 'flat'],
  [7, 31402, 'mastery', '异常掌控', 'percent', 'flat'], [8, 31203, 'proficiency', '异常精通', 'flat'],
  [315, 31503, 'physical', '物理属性伤害加成'], [316, 31603, 'fire', '火属性伤害加成'], [317, 31703, 'ice', '冰属性伤害加成'],
  [318, 31803, 'electric', '电属性伤害加成'], [319, 31903, 'ether', '以太属性伤害加成'], [323, 32303, 'wind', '风属性伤害加成'],
]) {
  if (panelId) panelTypes.set(panelId, { key, name, unit: panelUnit })
  discTypes.set(discId, { key, name, unit })
}

function matches(metric, row) {
  if (!metric) return false
  const name = label(row.property_name)
  return row.property_name == null || name === metric.name || (metric.unit === 'percent' && name === metric.name + '百分比')
}

function panel(properties) {
  const result = new Map()
  for (const row of detailRows(properties, 'PANEL')) {
    const metric = panelTypes.get(integer(row?.property_id))
    if (!metric) continue
    const base = parseDisplayedStat(row.base, metric.unit), final = parseDisplayedStat(row.final, metric.unit)
    if (result.has(metric.key) || !matches(metric, row) || (base === null && final === null)) result.set(metric.key, null)
    else result.set(metric.key, { ...metric, base, final })
  }
  return [...result.values()].filter(Boolean)
}

function roll(row) {
  const code = integer(row?.property_id), metric = discTypes.get(code)
  const raw = typeof row?.base === 'number' ? String(row.base) : typeof row?.base === 'string' ? label(row.base.trim().slice(0, 100)) : null
  const value = matches(metric, row) ? parseDisplayedStat(row.base, metric.unit) : null
  return { key: metric?.key ?? `zzz:${code ?? 'unknown'}`, name: label(row?.property_name) ?? metric?.name ?? null,
    unit: value === null ? null : metric.unit, value, raw }
}

function disc(piece, pos) {
  const suit = piece.equip_suit
  const mainRows = detailRows(piece.main_properties, 'DISC-MAIN'), subRows = detailRows(piece.properties, 'DISC-SUB')
  if (mainRows.length > 1) throw new ZzzDetailError('DISC-MAIN')
  if (subRows.length > 4) throw new ZzzDetailError('DISC-SUB')
  const rolls = parseGearRolls(mainRows[0], subRows, row => integer(row?.property_id), roll)
  return { ...item(piece, 'DISC-ID'), pos, setId: integer(suit?.suit_id) ? String(suit.suit_id) : null,
    setName: label(suit?.name), ...rolls }
}

export function parseZzzDetail(data, expectedId) {
  if (data?.avatar_list == null) throw new ZzzDetailError('LIST-MISSING')
  const list = detailRows(data.avatar_list, 'LIST-FORMAT')
  if (!list.length) throw new ZzzDetailError('LIST-EMPTY')
  if (list.length !== 1) throw new ZzzDetailError('LIST-MULTIPLE')
  const [row] = list
  const agent = id(row?.id, 'AGENT-ID')
  if (agent !== id(expectedId)) throw new ZzzDetailError('AGENT-MISMATCH')
  const slots = Array(6).fill('unknown')
  for (const piece of detailRows(row.equip, 'DISC-LIST')) {
    const pos = integer(piece?.equipment_type)
    if (!pos || pos > 6) continue
    if (slots[pos - 1] !== 'unknown') throw new ZzzDetailError('DISC-SLOT')
    slots[pos - 1] = disc(piece, pos)
  }
  const skills = []
  for (const skill of detailRows(row.skills, 'SKILL-LIST')) {
    const type = integer(skill?.skill_type), name = skillNames[type]
    if (!name) continue
    const key = String(type)
    if (skills.some(s => s.key === key)) throw new ZzzDetailError('SKILL-DUP')
    skills.push({ key, name, level: integer(skill.level) })
  }
  const detail = { id: agent, panel: panel(row.properties), skills, slots }
  if (row.weapon === null) detail.weapon = null
  else if (row.weapon !== undefined) {
    const weapon = item(row.weapon, 'WEAPON-ID')
    // An unreadable level does not mean the agent has no W-Engine equipped.
    if (weapon.level === 0 || weapon.level > 60) weapon.level = null
    detail.weapon = { ...weapon, refinement: integer(row.weapon.star) }
  }
  if (!detail.weapon && !skills.some(s => s.level !== null) && !detail.panel.length && slots.every(slot => slot === 'unknown')) {
    throw new ZzzDetailError('EMPTY')
  }
  try { return validateRecord('zzz', 'detail', detail) }
  catch (error) {
    // Classify only after the shared archive contract has rejected the record.
    if (error.issue !== 'invalid') throw error
    const { weapon } = detail
    const badRarity = piece => piece?.rarity != null && !['S', 'A', 'B'].includes(piece.rarity)
    if (weapon?.refinement != null && (weapon.refinement < 1 || weapon.refinement > 5)) throw new ZzzDetailError('WEAPON-STAR')
    if (badRarity(weapon)) throw new ZzzDetailError('WEAPON-RARITY')
    if (slots.some(badRarity)) throw new ZzzDetailError('DISC-RARITY')
    if (slots.some(piece => piece.level > 15)) throw new ZzzDetailError('DISC-LEVEL')
    if (skills.some(skill => skill.level > 100)) throw new ZzzDetailError('SKILL-LEVEL')
    throw new ZzzDetailError('CONTRACT')
  }
}

export async function readZzzList(context, deviceId, profile) {
  return parseZzzList(await readGameRecord(context, deviceId, 'zzz', 'avatar/basic', profile))
}

export async function readZzzDetail(context, deviceId, profile, agentId) {
  return parseZzzDetail(await readGameRecord(context, deviceId, 'zzz', 'avatar/info', profile, agentId), agentId)
}
