# Third-party notices

## Upstream project

旅行日记 / MiHoYo Journal is a fork of
[Veersion/dsh-mys-checkin](https://github.com/Veersion/dsh-mys-checkin).
Copyright (c) 2026 Veersion. The original [MIT license](LICENSE) is retained.

## Theme artwork

The inline SVG theme decorations and layout previews in `client.js` are
original to this project and covered by its [MIT license](LICENSE). The
Furina design uses a water curtain, crown, droplets and ripples instead of
the prototype's character illustration. Breeze and Starlight use landscape
and night-sky motifs; Compact has no large illustration. No prototype
artwork, HTML or scripts are distributed or fetched for theme switching.

## Host configuration schema

[`@deepseek-ai/schemastery` 3.20.1](https://www.npmjs.com/package/@deepseek-ai/schemastery/v/3.20.1)
is an npm runtime dependency, not vendored in this plugin. Its package
identifies `vendor/schemastery` in [deepseek-ai/deepseek-harness](https://github.com/deepseek-ai/deepseek-harness)
as its source. Its distributed `LICENSE` specifies:

Copyright (c) 2021-present Shigma

The MIT permission notice and disclaimer below apply to this dependency as well.

## Game and community icons

The six game icons and the MiYouShe mark in `client.js` are reduced WebP
copies of [Nico-2222/dsh-mys-checkin's panel assets](https://github.com/Nico-2222/dsh-mys-checkin/tree/71055aa62548ebd7f791d719bc301f6de376f01c/lib/assets)
(`ys`, `sr`, `zzz`, `bh3`, `tears`, `bh2`, and the square portion of `miyoushe`).
These images belong to miHoYo and are used only for identification. They
are not covered by this plugin's MIT license. No affiliation is implied.

## SMS protocol references and official CAPTCHA

The SMS implementation independently follows publicly visible mainland app
endpoints/field contracts, with protocol research reference to
[IKUNHEIHIE/miyoushe-checkin](https://github.com/IKUNHEIHIE/miyoushe-checkin),
notably its backend upstream.ts. Its license has not been verified here;
this notice does not assert a license grant for that project, and no upstream
backend or service is bundled/executed by this plugin.
Reference source SHA256: `332a0b145b524a334d7aef42c54a04d26b574442f0bf7dde559e1962d16c973d`.

Official Geetest GT4/GT3 loaders are requested at runtime, only for manual
verification inside an opaque sandbox:
- https://static.geetest.com/v4/gt4.js
- https://static.geetest.com/static/tools/gt.js

They are not vendored or redistributed under this plugin's MIT license.
Their own provider terms and availability apply. No CAPTCHA-solving service,
bypass, third-party SDK account agent, or QR renderer is included.


## Genshin roster

`lib/genshin.js` adapts the record endpoint version pair, manual record
verification protocol and response field mapping from [EagleClark/dsh-genshin-account](https://github.com/EagleClark/dsh-genshin-account/blob/2c3522966be3a6919e4e0e4685ca4b4d0b4b4da8/lib/sources/miyoushe.js).
The manual GT3 submission follows [Geetest's getValidate documentation](https://docs.geetest.com/sensebot/apirefer/api/web#getValidate),
cross-checked against the [Snap.Hutao.Remastered record client](https://github.com/SnapHutaoRemasteringProject/Snap.Hutao.Remastered/blob/4492c1e4ef71a4345fb964d612605af73c1f4c93/src/Snap.Hutao.Remastered/Snap.Hutao.Remastered/Web/Hoyolab/Takumi/GameRecord/CardClient.cs#L46-L55)
and [its response model](https://github.com/SnapHutaoRemasteringProject/Snap.Hutao.Remastered/blob/4492c1e4ef71a4345fb964d612605af73c1f4c93/src/Snap.Hutao.Remastered/Snap.Hutao.Remastered/Service/Geetest/GeetestWebResponse.cs#L16-L23).
Equipment properties and batch sizes were checked against the same project's
[record detail mapping](https://github.com/EagleClark/dsh-genshin-account/blob/2c3522966be3a6919e4e0e4685ca4b4d0b4b4da8/lib/sources/miyoushe.js#L733-L829).
The local wish importer reads the Genshin section of [UIGF v4](https://uigf.org/zh/standards/uigf.html); no certification is claimed.
No character portraits are bundled. The portraits fetched at
runtime belong to miHoYo and are not covered by this license.

Copyright (c) 2026 dsh-genshin-account contributors

The MIT license text below applies to this adaptation as well.

## MihoyoBBSTools

Community endpoint headers, constants, and account balance field mapping in
`lib/community.js` were adapted from [MihoyoBBSTools](https://github.com/Womsxd/MihoyoBBSTools),
using the user-provided local copy. No Python code is executed by this plugin.
The community implementation deliberately excludes reading, liking, sharing,
and CAPTCHA-solving behavior.

MIT License

Copyright (c) 2021-2022 Womsxd

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

## genshin-db — offline character and weapon growth data

`lib/panel-growth.js` contains selected numeric growth, weapon and artifact
bonus data derived from [genshin-db 5.2.18](https://www.npmjs.com/package/genshin-db/v/5.2.18)
([source](https://github.com/theBowja/genshin-db/tree/e6c893cb33a7bcdc827b4ac8aec499ba6292b08e)).
Game names and content remain the property of their respective owners.

Copyright (c) 2020 theBowja

The MIT License text below applies to this data adaptation as well.

## Honkai: Star Rail — mainland character record

Public protocol references, not a live-service compatibility guarantee:

- [genshin.py 1.7.33](https://github.com/seriaati/genshin.py/blob/adf4c0dd1f38298764e999729ebf308bdde05a4f/LICENSE)
  (MIT, copyright 2021 sadru): [mainland routes](https://github.com/seriaati/genshin.py/blob/adf4c0dd1f38298764e999729ebf308bdde05a4f/genshin/client/routes.py),
  [regions](https://github.com/seriaati/genshin.py/blob/adf4c0dd1f38298764e999729ebf308bdde05a4f/genshin/utility/uid.py),
  [avatar request](https://github.com/seriaati/genshin.py/blob/adf4c0dd1f38298764e999729ebf308bdde05a4f/genshin/client/components/chronicle/starrail.py#L156-L185),
  [character fields](https://github.com/seriaati/genshin.py/blob/adf4c0dd1f38298764e999729ebf308bdde05a4f/genshin/models/starrail/character.py),
  [full and simplified responses](https://github.com/seriaati/genshin.py/blob/adf4c0dd1f38298764e999729ebf308bdde05a4f/genshin/models/starrail/chronicle/characters.py),
  [errors](https://github.com/seriaati/genshin.py/blob/adf4c0dd1f38298764e999729ebf308bdde05a4f/genshin/errors.py) and
  [verification codes](https://github.com/seriaati/genshin.py/blob/adf4c0dd1f38298764e999729ebf308bdde05a4f/genshin/constants.py).
- [miao-plugin](https://github.com/yoimiya-kokomi/miao-plugin/blob/aeeb694fc1d11971a51969d253c817b141aaa2c0/LICENSE)
  (MIT, copyright 2023 Yoimiya): [MiYouShe equipment, skills and positions](https://github.com/yoimiya-kokomi/miao-plugin/blob/aeeb694fc1d11971a51969d253c817b141aaa2c0/models/serv/api/MysPanelHSRData.js),
  [property types](https://github.com/yoimiya-kokomi/miao-plugin/blob/aeeb694fc1d11971a51969d253c817b141aaa2c0/models/serv/api/MysPanelHSRMappings.js)
  and [main stat by slot](https://github.com/yoimiya-kokomi/miao-plugin/blob/aeeb694fc1d11971a51969d253c817b141aaa2c0/resources/meta-sr/artifact/meta.json#L2-L43).
- [HSR Optimizer](https://github.com/fribbels/hsr-optimizer/blob/7d2da74ad0808560e95f36912736dea1773f264b/LICENSE.md)
  (MIT, copyright 2024 Fribbels): secondary cross-check of [display units, relic properties and positions 1–6](https://github.com/fribbels/hsr-optimizer/blob/7d2da74ad0808560e95f36912736dea1773f264b/src/lib/importer/hoyoLabFormatParser.tsx).

The local set whitelist uses only matching numeric facts (item ID, position,
set ID, rarity) from the pinned [miao-plugin relic index](https://github.com/yoimiya-kokomi/miao-plugin/blob/aeeb694fc1d11971a51969d253c817b141aaa2c0/resources/meta-sr/artifact/data.json)
and [StarRailRes relic index](https://github.com/Mar-7th/StarRailRes/blob/47227e0b17da0e97a112c2c0bced77173bac7af8/index_new/cn/relics.json).
The intersection contains 784 assignments with no conflicts: rarities 2–5,
sets 101–134 in positions 1–4, sets 301–330 in positions 5–6. Sorted by
numeric item ID, UTF-8 `id:pos:setId` lines joined with LF and no final LF
give 9,407 bytes, SHA-256 `1c52e9eab1d73b688c9c1a56bf473a9ecdef808a7470fd9249a24fc895cd7407`.
Six additional four-star items (55001–55006) are independently matched in
StarRailRes and [HSR Optimizer's exceptions](https://github.com/fribbels/hsr-optimizer/blob/7d2da74ad0808560e95f36912736dea1773f264b/src/lib/importer/characterConverter.ts#L144-L151),
outside that digest. Only exact matches are used, never inference from
incoming ID digits. No third-party source files, descriptions, data tables
or artwork are copied or downloaded by this reader. No license to redistribute
StarRailRes is asserted. Game content remains its owners' property.

## Zenless Zone Zero — mainland character record

Public references for the read-only adapter, not a guarantee of compatibility
across accounts or regions:

- genshin.py 1.7.33 (MIT, see above): [list and single-agent queries](https://github.com/seriaati/genshin.py/blob/adf4c0dd1f38298764e999729ebf308bdde05a4f/genshin/client/components/chronicle/zzz.py#L167-L261),
  [query serialization](https://github.com/seriaati/genshin.py/blob/adf4c0dd1f38298764e999729ebf308bdde05a4f/genshin/utility/ds.py#L42-L55),
  [agent, skill, W-Engine, property and disc fields](https://github.com/seriaati/genshin.py/blob/adf4c0dd1f38298764e999729ebf308bdde05a4f/genshin/models/zzz/character.py).
- ZZZeroUID: [mainland route](https://github.com/ZZZure/ZZZeroUID/blob/783c171fa92e0c0572025761e6a33be55d102ee8/ZZZeroUID/utils/api/api.py),
  [region and requests](https://github.com/ZZZure/ZZZeroUID/blob/783c171fa92e0c0572025761e6a33be55d102ee8/ZZZeroUID/utils/api/request.py),
  [skill type and level](https://github.com/ZZZure/ZZZeroUID/blob/783c171fa92e0c0572025761e6a33be55d102ee8/ZZZeroUID/zzzerouid_char_detail/utils.py),
  [disc slots 1–6 and displayed values](https://github.com/ZZZure/ZZZeroUID/blob/783c171fa92e0c0572025761e6a33be55d102ee8/ZZZeroUID/zzzerouid_char_detail/draw_new_char_detail_card.py#L324-L476).
- [Hoyo Buddy](https://github.com/seriaati/hoyo-buddy/blob/78806e1ffaad68441499b464c56f383f853b99e6/hoyo_buddy/draw/funcs/hoyo/zzz/build_card.py#L334-L367)
  and [ZZZ-Plugin](https://github.com/ZZZure/ZZZ-Plugin/blob/0dd0db4a7a2ae9683fe1b5826ffe8d42c9cdde8e/resources/map/EquipMainStats.json):
  cross-checks for slot numbering and disc property IDs.
- The [official agent detail client](https://act.mihoyo.com/app/mihoyo-zzz-game-record/pc_79ce86a7.js)
  displays `weapon.level`. Genshin Optimizer documents the
  [W-Engine level cap](https://github.com/frzyc/genshin-optimizer/blob/07f25c1f180a9ee9abcb307bcaca3bae25ae82f0/libs/zzz/consts/src/wengine.ts#L136)
  and checks the [1–60 range](https://github.com/frzyc/genshin-optimizer/blob/07f25c1f180a9ee9abcb307bcaca3bae25ae82f0/libs/zzz/consts/src/common.ts#L295-L300).
  Only the range is referenced. Unlike that validator, this plugin treats
  an invalid level as unknown rather than substituting level 1.

Only field, range and protocol facts are used. No upstream code, assets or data
files are bundled by this adapter; no redistribution rights are asserted.
Game content remains its owners' property.

## Honkai: Star Rail and Zenless Zone Zero — manual verification

References for user-operated verification only:
[mainland record endpoints](https://github.com/Genshin-bots/gsuid_core/blob/d46223fb2da0cce61c23dcbf0c3cb5121f5638a2/gsuid_core/utils/api/mys/api.py#L75-L86),
[game-specific identifiers](https://github.com/Genshin-bots/gsuid_core/blob/d46223fb2da0cce61c23dcbf0c3cb5121f5638a2/gsuid_core/utils/api/mys/base_request.py#L90-L105)
and [community game IDs](https://github.com/UIGF-org/mihoyo-api-collect/blob/be9e975a797110fffa80bdfa989d812f08274f5a/other/id.md#L35-L43).
The 10035 GT4 exchange and 10041 access restriction were checked against the
official [Star Rail](https://webstatic.mihoyo.com/app/community-game-records/rpg/bundle_45526bd3fa24597fc4aa.js)
and [Zenless Zone Zero](https://act.mihoyo.com/app/mihoyo-zzz-game-record/m_675807f9.js) web clients.
Only protocol facts are referenced. The existing official GT3/GT4 widgets and
proof validation are reused; no third-party verification service is used.
Resuming the interrupted request once and reporting only sanitized diagnostics
are local policies of this plugin.

For both Star Rail and Zenless Zone Zero, the client may load character
and equipment icons on demand from miHoYo domains, including when viewing
a local record. These images are not bundled or covered by this project's
MIT license. The offline integration tests use synthetic responses only.

## miao-plugin — Genshin artifact stat weights and character metadata

The embedded weight table, character identifiers and selected weight adjustments
are adapted from [miao-plugin](https://github.com/yoimiya-kokomi/miao-plugin/tree/aeeb694fc1d11971a51969d253c817b141aaa2c0/resources/meta-gs).
The build choices, fit score and comparison logic are local to this project.

MIT License

Copyright (c) 2023 Yoimiya

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
