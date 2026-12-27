// Offline maintainer tool. Pass the extracted src/min/data.min.json, not a package directory.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'

const source = readFileSync(process.argv[2])
assert.equal(createHash('sha256').update(source).digest('hex'), '6b3573c4329065e97f27acec49c5cf4a5a829769a44765b4499200a6b7d4c577')
const { data: { ChineseSimplified: zh }, stats, curve } = JSON.parse(source)
const keys = { HP_PERCENT: 'hp', ATTACK_PERCENT: 'atk', DEFENSE_PERCENT: 'def', CRITICAL: 'cr', CRITICAL_HURT: 'cd',
  ELEMENT_MASTERY: 'em', CHARGE_EFFICIENCY: 'er', HEAL_ADD: 'heal', PHYSICAL_ADD_HURT: 'physical',
  FIRE_ADD_HURT: 'Pyro', WATER_ADD_HURT: 'Hydro', WIND_ADD_HURT: 'Anemo', GRASS_ADD_HURT: 'Dendro',
  ELEC_ADD_HURT: 'Electro', ROCK_ADD_HURT: 'Geo', ICE_ADD_HURT: 'Cryo' }
const types = { WEAPON_SWORD_ONE_HAND: 1, WEAPON_CATALYST: 10, WEAPON_CLAYMORE: 11, WEAPON_BOW: 12, WEAPON_POLE: 13 }
const keyOf = prop => prop ? keys[prop.replace('FIGHT_PROP_', '')] : null
const display = (key, value) => Number((key === 'em' ? value : value * 100).toFixed(6))
function table(name, rows) {
  console.log(`\nexport const ${name} = {`)
  for (const [key, value] of Object.entries(rows)) console.log(`  ${JSON.stringify(key)}: ${JSON.stringify(value)},`)
  console.log('}')
}

const curves = {}, heroes = {}, weapons = {}, promotions = {}, passives = {}, sets = {}
function growth(kind, id, max) {
  const key = id.replace('GROW_CURVE_', '')
  curves[key] ??= Array.from({ length: max }, (_, i) => curve[kind][i + 1][id])
  assert.ok(curves[key].every(Number.isFinite))
  return key
}
for (const [name, { base, curve: c, specialized, promotion }] of Object.entries(stats.characters)) {
  const hero = zh.characters[name], key = keyOf(specialized)
  assert.ok(key && types[hero.weaponType] && c.hp === c.defense && base.critrate === 0.05 && base.critdmg === 0.5)
  heroes[hero.id] = [types[hero.weaponType], growth('characters', c.hp, 100), growth('characters', c.attack, 100),
    [base.hp, base.attack, base.defense], key, promotion.map(p => [p.hp, p.attack, p.defense, display(key, p.specialized)])]
}

// Only a leading unconditional, fixed bonus. Do not parse trigger clauses or combat damage.
const attributes = { 生命值: 'hp', 生命值上限: 'hp', 攻击力: 'atk', 防御力: 'def', 暴击率: 'cr', 暴击伤害: 'cd',
  元素充能效率: 'er', 元素精通: 'em', 治疗加成: 'heal', 护盾强效: 'shield', 所有元素伤害加成: 'all' }
function bonus(text) {
  const m = /^(\S+?)(?:提高|提升)(\d+(?:\.\d+)?)(点|%)/.exec(text)
  if (m && attributes[m[1]]) {
    const key = attributes[m[1]]
    return [m[3] === '点' && key !== 'em' ? `${key}Flat` : key, Number(m[2])]
  }
  const dmg = /^获得(\d+)%(所有|[水火风雷草岩冰])元素伤害加成/.exec(text)
  if (dmg) return [dmg[2] === '所有' ? 'all' : ['Hydro', 'Pyro', 'Anemo', 'Electro', 'Dendro', 'Geo', 'Cryo']['水火风雷草岩冰'.indexOf(dmg[2])], Number(dmg[1])]
}
for (const [id, { base, curve: c, specialized, promotion }] of Object.entries(stats.weapons)) {
  const w = zh.weapons[id], key = keyOf(specialized)
  if (Object.values(zh.weapons).filter(v => v.name === w.name).length > 1) continue
  assert.ok(types[w.weaponType] && (!specialized || key))
  promotions[w.rarity] ??= promotion.map(p => p.attack)
  assert.deepEqual(promotions[w.rarity], promotion.map(p => p.attack))
  weapons[w.name] = [types[w.weaponType], w.rarity, growth('weapons', c.attack, 90), base.attack,
    key, growth('weapons', c.specialized, 90), display(key, base.specialized)]
  const fixed = [1, 2, 3, 4, 5].map(rank => bonus(w[`r${rank}`]?.description?.replace(/^飘游风中的「千年的大乐章」的一部分。/, '')))
  if (fixed[0] && fixed.every(v => v?.[0] === fixed[0][0])) passives[w.name] = [fixed[0][0], fixed.map(v => v[1])]
}
for (const { name, effect2Pc } of Object.values(zh.artifacts)) {
  const stat = bonus(effect2Pc) ?? ({ 染血的骑士道: ['physical', 25], 苍白之火: ['physical', 25], 被怜爱的少女: ['heal', 15] })[name]
  if (stat) sets[name] = stat
}
console.log('// Generated offline by scripts/panel-growth.mjs from genshin-db 5.2.18 (MIT). See THIRD_PARTY_NOTICES.md.')
for (const [name, rows] of Object.entries({ curves, heroes, weapons, promotions, passives, sets })) table(name, rows)
