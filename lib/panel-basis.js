import { curves, heroes, weapons, promotions, passives, sets } from './panel-growth.js'

// The record does not always say which side of an ascension cap was reached.
// Use the lower stage at equal levels, and surface that assumption in the view.
const caps = [20, 40, 50, 60, 70, 80]
const stage = level => caps.filter(cap => level > cap).length

function panelBasis({ id, panel, weapon, artifacts }, character) {
  const level = panel?.level ?? character?.level
  if (!level || !weapon?.level || !artifacts || !Object.hasOwn(heroes, id) || !Object.hasOwn(weapons, weapon.name)) return null
  const [type, hpCurve, atkCurve, [hp, atk, def], ascension, phases] = heroes[id]
  const [kind, rarity, attackCurve, attack, sub, subCurve, amount] = weapons[weapon.name]
  if (type !== kind || (weapon.type != null && type !== weapon.type) || (weapon.rarity != null && weapon.rarity !== rarity)) return null
  const weaponBonuses = promotions[rarity], maxLevel = weaponBonuses.length === 5 ? 70 : 90
  if (weapon.level > maxLevel) return null
  const [extraHp, extraAtk, extraDef, extraStat] = phases[stage(level)]
  const hpScale = curves[hpCurve][level - 1], index = weapon.level - 1
  const whiteAtk = attack * curves[attackCurve][index] + weaponBonuses[stage(weapon.level)]
  const basis = {
    baseHp: hp * hpScale + extraHp, baseDef: def * hpScale + extraDef,
    baseAtk: atk * curves[atkCurve][level - 1] + extraAtk + whiteAtk,
    cr: 5, cd: 50, er: 100, em: 0,
    element: panel?.element ?? character?.element ?? null,
    beforeAscension: caps.includes(level) || (weapon.level < maxLevel && caps.includes(weapon.level)),
  }
  const add = (key, n) => { basis[key] = (basis[key] ?? 0) + n }
  add(ascension, extraStat)
  if (sub) add(sub, amount * curves[subCurve][index])
  if (id === '10000054') { add('cr', -100); add('heal', 25) } // Kokomi: Flawless Strategy
  const passive = passives[weapon.name]
  if (passive) {
    if (!weapon.refinement) return null
    add(passive[0], passive[1][weapon.refinement - 1])
  }
  const counts = new Map()
  for (const { set } of artifacts) {
    if (!set) return null
    counts.set(set, (counts.get(set) ?? 0) + 1)
    if (counts.get(set) === 2 && Object.hasOwn(sets, set)) add(...sets[set])
  }
  return basis
}

// Keep the what-if preview separate from both reported and same-round stats.
// A new list cannot tell us which element a Traveler or Manekin used before.
const variableElement = new Set(['10000005', '10000007', '10000117', '10000118', '20000000'])
export function displayDetails(details, characters, previous) {
  const byId = new Map(characters.map(c => [c.id, c]))
  return details.map(detail => {
    const hero = byId.get(detail.id)
    const context = previous && variableElement.has(detail.id) ? { level: hero?.level } : hero
    const basis = panelBasis(detail, context)
    if (!basis) return detail
    return previous && !detail.panel?.level ? { ...detail, previewBasis: basis } : { ...detail, basis }
  })
}

export function displaySnapshot(snapshot) {
  return { ...snapshot, details: displayDetails(snapshot.details, snapshot.characters, snapshot.previous) }
}
