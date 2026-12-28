// Synthetic records; these identifiers and labels are not a user's data.
export const zzzProfile = { uid: '12345678', region: 'prod_gf_cn', regionName: '测试服', nickname: '样例', level: 60 }
export const zzzHero = { id: '1001', name: '示例', level: 60, rank: 0, rarity: 'S', role: 'Support', element: 'Ether',
  icon: 'https://act-webstatic.mihoyo.com/agent.png' }

export function zzzDetail(id = '1001') {
  return { id, panel: [], skills: [{ key: '0', name: '普通攻击', level: 10 }], weapon: null,
    slots: ['unknown', 'unknown', 'unknown', 'unknown', null,
      { id: '999', name: '回声盘', icon: null, level: 15, rarity: 'S', pos: 6, setId: '101', setName: '回声',
        main: { key: 'energy', name: '能量自动回复', unit: 'percent', value: 60, raw: '60%' },
        subs: [{ key: 'atk', name: '攻击力', unit: 'flat', value: 19, raw: '19' },
          { key: 'atk', name: '攻击力百分比', unit: 'percent', value: 3, raw: '3%' },
          { key: 'cr', name: '暴击率', unit: 'percent', value: 2.4, raw: '2.4%' },
          { key: 'pen', name: '穿透值', unit: 'flat', value: 18, raw: '18' }], subsComplete: true }] }
}

export function zzzListData() {
  return { avatar_list: [
    { id: 1001, name_mi18n: '示例', full_name_mi18n: '全名', level: 60, rank: 0, rarity: 'S', avatar_profession: 4,
      element_type: 205, role_square_url: 'https://act-webstatic.mihoyo.com/agent.png?private=test-login' },
    { id: '1002', name_mi18n: '示例', level: 20, rank: 2, rarity: 'A', avatar_profession: 3, element_type: 203,
      role_square_url: 'https://untrusted.example/picture.png' },
  ] }
}

export function zzzDetailData(id = 1001) {
  const suit = { suit_id: 101, name: '回声', own: 4, desc1: 'test-login' }
  const disc = { id: 999, level: 15, name: '回声盘', rarity: 'S', equip_suit: suit, icon: 'https://untrusted.example/disc.png' }
  const agent = zzzListData().avatar_list.find(row => String(row.id) === String(id))
  const weapon = String(id) === '1002' ? { id: 1234, level: 20, name: '飞轮', star: 3, rarity: 'B', icon: '',
    main_properties: [], properties: [], talent_content: 'test-login' } : null
  return { avatar_list: [{ ...agent, id, weapon, skills: [
    { skill_type: 2, level: 9 }, { skill_type: 6, level: 4 }, { skill_type: 0, level: 10, items: [{ title: 'test-login' }] },
    { skill_type: 1, level: 7 }, { skill_type: 3, level: 2 }, { skill_type: 5, level: 0 },
  ], equip: [
    { ...disc, equipment_type: 6, main_properties: [{ property_id: 30502, property_name: '能量自动回复', base: '60%', final: '88%' }],
      properties: [{ property_id: 23203, property_name: '穿透值', base: '18', add: '1', final: '80' },
        { property_id: 12103, property_name: '攻击力', base: '19' }, { property_id: 12102, property_name: '攻击力百分比', base: '3%' },
        { property_id: 20103, property_name: '暴击率', base: '2.4%' }] },
    { ...disc, equipment_type: 5, level: 0, main_properties: [{ property_id: 23103, property_name: '穿透率', base: '4.8％' }], properties: [] },
  ] }] }
}

export const srProfile = { uid: '123456789', region: 'prod_qd_cn', regionName: '测试服', nickname: '旅客', level: 70 }
export const srHero = { id: '8001', name: '旅客', level: 80, rarity: 5, element: 'Physical', role: 'Destruction', rank: 0,
  icon: 'https://act-upload.mihoyo.com/figure.png' }

export function srDetail() {
  return { id: '8001', panel: [{ key: 'hp', name: '生命值', unit: 'flat', base: 100, final: 300 }],
    skills: [{ key: '123', name: '战技', level: 0 }],
    weapon: { id: '21234', name: '流光', level: 75, rarity: 4, refinement: 3, icon: null },
    slots: [{ pos: 1, id: '9871', name: '日光', icon: null, level: 0, rarity: 5, setId: null, setName: null,
      main: { key: 'hp', name: '生命值', unit: 'flat', value: 120, raw: '120' },
      subs: [{ key: 'cr', name: '暴击率', unit: 'percent', value: 3.2, raw: '3.2%' }], subsComplete: false },
    null, 'unknown', 'unknown', 'unknown', 'unknown'] }
}

export function starRailData() {
  const light = { id: 21234, name: '流光', level: 75, rarity: 4, rank: 3, icon: 'https://untrusted.example/light.png', desc: 'test-login' }
  const piece = (id, pos) => ({ pos, id, name: `样本${id}`, level: 0, rarity: 5, icon: '', desc: 'test-login' })
  return { avatar_list: [
    { id: 8001, name: '旅客', level: 80, rarity: 5, element: 'Physical', base_type: 1, rank: 0,
      icon: 'https://act-upload.mihoyo.com/figure.png?token=test-login', equip: light,
      skills: [{ point_id: '123', remake: '战技', level: 0 }, { point_id: '456', remake: '普攻', level: 5 },
        { point_id: '789', remake: '天赋', level: 7 }, { point_id: '888', remake: '终结技', level: 8 }],
      servant_detail: { servant_id: '999', servant_skills: [{ point_id: '987', remake: '忆灵技', level: 2 }] },
      relics: [piece(55005, 4), piece(55006, 3), piece(9871, 1), piece(9872, 2)],
      ornaments: [{ ...piece(55666, 6), main_property: { property_type: 54, value: '19.4%', times: 1 },
        properties: [{ property_type: 51, value: '4', times: 2 }, { property_type: 29, value: '0', times: 1 },
          { property_type: 33, value: '4.2％', times: 1 }, { property_type: 52, value: '3.2%', times: 1, is_preview: true }] },
      piece(55665, 5)], properties: [{ property_type: 1, base: '100', final: '300' },
        { property_type: 5, base: '0%', final: '32.4%' }, { property_type: 4, base: '93', final: '100' }] },
    { id: '8003', name: '旅客', level: 80, rarity: 5, element: 'Fire', base_type: 6, rank: 2, equip: null,
      relics: [{ ...piece(9871, 1), main_property: null, properties: [] }, piece(4321, 77)], ornaments: [] },
  ], equip_wiki: { 21234: 'untrusted' }, property_info: {
    54: { property_type: 54, name: '能量恢复效率', property_name_relic: '能量恢复效率' },
    33: { property_type: 33, name: '攻击力百分比', property_name_relic: '攻击力' },
  } }
}
