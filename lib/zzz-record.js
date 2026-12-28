import { portrait } from './genshin.js'
import { display, readGameRecord, recordError, recordLabel as label, rows, validateRecord } from './game-record.js'

const elements = { 200: 'Physical', 201: 'Fire', 202: 'Ice', 203: 'Electric', 204: 'Wind', 205: 'Ether', 300: 'Lumiflux' }
const specialties = [null, 'Attack', 'Stun', 'Anomaly', 'Support', 'Defense', 'Rupture', 'Armorer']
const skillNames = { 0: '普通攻击', 1: '特殊技', 2: '闪避', 3: '连携技', 5: '核心技', 6: '支援技' }

function integer(value) {
  const n = typeof value === 'string' && /^(?:0|[1-9]\d{0,15})$/.test(value) ? Number(value) : value
  return Number.isSafeInteger(n) && n >= 0 ? n : null
}
function id(value) {
  const n = integer(value)
  if (!n) throw recordError()
  return String(n)
}
function item(row) {
  return { id: id(row?.id), name: label(row.name), icon: portrait(row.icon), level: integer(row.level), rarity: label(row.rarity) }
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
  for (const row of rows(properties)) {
    const metric = panelTypes.get(integer(row?.property_id))
    if (!metric) continue
    const base = display(row.base, metric.unit), final = display(row.final, metric.unit)
    if (result.has(metric.key) || !matches(metric, row) || (base === null && final === null)) result.set(metric.key, null)
    else result.set(metric.key, { ...metric, base, final })
  }
  return [...result.values()].filter(Boolean)
}

function roll(row, codes) {
  const code = integer(row?.property_id), metric = discTypes.get(code)
  const raw = typeof row?.base === 'number' ? String(row.base) : typeof row?.base === 'string' ? label(row.base.trim().slice(0, 100)) : null
  const valid = matches(metric, row) && codes.indexOf(code) === codes.lastIndexOf(code)
  const value = valid ? display(row.base, metric.unit) : null
  return { key: metric?.key ?? `zzz:${code ?? 'unknown'}`, name: label(row?.property_name) ?? metric?.name ?? null,
    unit: value === null ? null : metric.unit, value, raw }
}

function disc(piece, pos) {
  const suit = piece.equip_suit
  const mainRows = rows(piece.main_properties), subRows = rows(piece.properties)
  if (mainRows.length > 1 || subRows.length > 4) throw recordError()
  const codes = [...mainRows, ...subRows].map(row => integer(row?.property_id))
  const main = mainRows[0] == null ? null : roll(mainRows[0], codes)
  const subs = subRows.map(row => roll(row, codes))
  const subsComplete = main?.value != null && subs.length === 4 && subs.every(sub => sub.value !== null)
  return { ...item(piece), pos, setId: integer(suit?.suit_id) ? String(suit.suit_id) : null,
    setName: label(suit?.name), main, subs, subsComplete }
}

export function parseZzzDetail(data, expectedId) {
  const list = rows(data?.avatar_list)
  if (list.length !== 1 || id(list[0]?.id) !== id(expectedId)) throw recordError()
  const [row] = list
  const slots = Array(6).fill('unknown')
  for (const piece of rows(row.equip)) {
    const pos = integer(piece?.equipment_type)
    if (!pos || pos > 6) continue
    if (slots[pos - 1] !== 'unknown') throw recordError()
    slots[pos - 1] = disc(piece, pos)
  }
  const skills = []
  for (const skill of rows(row.skills)) {
    const type = integer(skill?.skill_type), name = skillNames[type]
    if (!name) continue
    const key = String(type)
    if (skills.some(s => s.key === key)) throw recordError()
    skills.push({ key, name, level: integer(skill.level) })
  }
  const detail = { id: id(row.id), panel: panel(row.properties), skills, slots }
  if (row.weapon === null) detail.weapon = null
  else if (row.weapon !== undefined) detail.weapon = { ...item(row.weapon), refinement: integer(row.weapon.star) }
  if (!detail.weapon && !skills.some(s => s.level !== null) && !detail.panel.length && slots.every(slot => slot === 'unknown')) {
    throw recordError()
  }
  return validateRecord('zzz', 'detail', detail)
}

export async function readZzzList(context, deviceId, profile) {
  return parseZzzList(await readGameRecord(context, deviceId, 'zzz', 'avatar/basic', profile))
}

export async function readZzzDetail(context, deviceId, profile, agentId) {
  return parseZzzDetail(await readGameRecord(context, deviceId, 'zzz', 'avatar/info', profile, agentId), agentId)
}
