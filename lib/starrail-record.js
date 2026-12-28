import { portrait } from './genshin.js'
import { display, readGameRecord, recordError, recordLabel as label, rows, validateRecord } from './game-record.js'

const paths = [null, 'Destruction', 'The Hunt', 'Erudition', 'Harmony', 'Nihility', 'Preservation', 'Abundance',
  'Remembrance', 'Elation']

function integer(value) {
  const n = typeof value === 'string' && /^\d{1,16}$/.test(value) ? Number(value) : value
  return Number.isSafeInteger(n) && n >= 0 ? n : null
}
function id(value) {
  const n = integer(value)
  if (!n) throw recordError()
  return String(n)
}

function item(row) {
  return { id: id(row?.id), name: label(row.name), icon: portrait(row.icon), level: integer(row.level), rarity: integer(row.rarity) }
}

function skills(row) {
  const result = []
  for (const skill of [...rows(row.skills), ...rows(row.servant_detail?.servant_skills)]) {
    result.push({ key: id(skill?.point_id), name: label(skill.remake), level: integer(skill.level) })
  }
  return result
}

// MiYouShe property_type, not inventory affix IDs. A few properties have
// separate codes on relics. See the protocol references in THIRD_PARTY_NOTICES.
const panelTypes = new Map(), relicTypes = new Map()
for (const [panelType, relicType, key, name, unit = 'percent'] of [
  [1, 27, 'hp', '生命值', 'flat'], [2, 29, 'atk', '攻击力', 'flat'], [3, 31, 'def', '防御力', 'flat'],
  [4, 51, 'spd', '速度', 'flat'], [null, 32, 'hp', '生命值'], [null, 33, 'atk', '攻击力'], [null, 34, 'def', '防御力'],
  [5, 52, 'cr', '暴击率'], [6, 53, 'cd', '暴击伤害'], [7, 55, 'heal', '治疗量加成'],
  [9, 54, 'er', '能量恢复效率'], [10, 56, 'hit', '效果命中'], [11, 57, 'res', '效果抵抗'], [58, 59, 'break', '击破特攻'],
  [12, 12, 'physical', '物理属性伤害提高'], [14, 14, 'fire', '火属性伤害提高'], [16, 16, 'ice', '冰属性伤害提高'],
  [18, 18, 'lightning', '雷属性伤害提高'], [20, 20, 'wind', '风属性伤害提高'], [22, 22, 'quantum', '量子属性伤害提高'],
  [24, 24, 'imaginary', '虚数属性伤害提高'],
]) {
  if (panelType) panelTypes.set(panelType, { key, name, unit })
  relicTypes.set(relicType, { key, name, unit })
}

function metric(row, info, metrics) {
  const type = integer(row?.property_type), mapping = info?.[type], known = metrics.get(type)
  const labels = [row?.property_name, row?.name, mapping?.name, mapping?.property_name_relic].map(label).filter(Boolean)
  if (known && (mapping?.property_type == null || integer(mapping.property_type) === type)
    && labels.every(s => s === known.name || (known.unit === 'percent' && s === known.name + '百分比'))) return known
  return { key: `sr:${type ?? 'unknown'}`, name: labels[0] ?? null, unit: null }
}

function panel(row, info) {
  const result = new Map()
  for (const entry of rows(row.properties)) {
    const property = metric(entry, info, panelTypes)
    if (!property.unit) continue
    const base = display(entry.base, property.unit), final = display(entry.final, property.unit)
    if (base === null && final === null) continue
    const code = `${property.key}:${property.unit}`
    result.set(code, result.has(code) ? null : { ...property, base, final })
  }
  return [...result.values()].filter(Boolean)
}

function roll(entry, info) {
  const property = metric(entry, info, relicTypes), value = display(entry?.value, property.unit)
  const raw = typeof entry?.value === 'number' ? String(entry.value)
    : typeof entry?.value === 'string' ? label(entry.value.trim().slice(0, 100)) : null
  return { ...property, value, raw, unit: value === null ? null : property.unit }
}

// Compact enumeration of the 784 exact, cross-checked tuples pinned in
// THIRD_PARTY_NOTICES. Never decode an incoming ID or extend these ranges
// without checking a new intersection (including the slot and rarity).
const sets = new Map()
for (const rarity of [2, 3, 4, 5]) {
  for (const [start, end, positions] of [[101, 134, [1, 2, 3, 4]], [301, 330, [5, 6]]]) {
    for (let set = start; set <= end; set++) for (const pos of positions) {
      sets.set(`${rarity + 1}${set}${pos}`, { pos, rarity, setId: String(set) })
    }
  }
}
// Separately attested exceptions, not part of the 784-row fingerprint.
for (const [itemId, pos, setId] of [
  ['55001', 3, '101'], ['55002', 4, '101'], ['55003', 3, '102'],
  ['55004', 3, '103'], ['55005', 4, '103'], ['55006', 3, '105'],
]) sets.set(itemId, { pos, rarity: 4, setId })

function gear(piece, pos, info) {
  const main = piece.main_property == null ? null : roll(piece.main_property, info)
  const active = rows(piece.properties).filter(entry => !entry?.is_preview)
  if (active.length > 4) throw recordError()
  // A bad label or unit can change the display key but not the source ID.
  const types = active.map(entry => integer(entry?.property_type))
  const subs = active.map((entry, i) => {
    const sub = roll(entry, info), type = types[i]
    if (types.indexOf(type) !== types.lastIndexOf(type)) return { ...sub, value: null, unit: null }
    return sub
  })
  const equipment = item(piece), match = sets.get(String(piece.id))
  // Only accept a short list when a five-star piece before its first upgrade
  // explicitly accounts for the fourth line as a preview, not an active roll.
  const pendingFourth = equipment.rarity === 5 && equipment.level !== null && equipment.level < 3
    && subs.length === 3 && piece.properties.length === 4 && piece.properties.some(entry => entry?.is_preview === true)
  const subsComplete = main !== null && (subs.length === 4 || pendingFourth) && subs.every(sub => sub.value !== null)
  const setId = match?.pos === pos && match.rarity === equipment.rarity ? match.setId : null
  return { ...equipment, pos, setId, setName: null, main, subs, subsComplete }
}

function loadout(row, info) {
  const slots = Array(6).fill('unknown')
  for (const [pieces, first, last] of [[row.relics, 1, 4], [row.ornaments, 5, 6]]) {
    for (const piece of rows(pieces)) {
      const pos = integer(piece?.pos)
      if (!pos || pos < first || pos > last) continue
      if (slots[pos - 1] !== 'unknown') throw recordError()
      slots[pos - 1] = gear(piece, pos, info)
    }
  }
  return slots
}

export function parseStarRail(data) {
  const roster = rows(data?.avatar_list)
  if (!roster.length || roster.length > 1024) throw recordError()
  const characters = [], details = [], seen = new Set()
  for (const row of roster) {
    const hero = validateRecord('starrail', 'hero', { ...item(row), element: label(row.element),
      role: paths[integer(row.base_type)] ?? null, rank: integer(row.rank) })
    if (seen.has(hero.id)) throw recordError()
    seen.add(hero.id)
    const detail = { id: hero.id, panel: panel(row, data.property_info), skills: skills(row), slots: loadout(row, data.property_info) }
    if (row.equip === null) detail.weapon = null
    else if (row.equip !== undefined) detail.weapon = { ...item(row.equip), refinement: integer(row.equip.rank) }
    characters.push(hero)
    details.push(validateRecord('starrail', 'detail', detail))
  }
  return { characters, details }
}

export async function readStarRail(context, deviceId, profile) {
  return parseStarRail(await readGameRecord(context, deviceId, 'starrail', 'avatar/info', profile))
}
