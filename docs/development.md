# 开发与测试

[返回项目首页](../README.md)

## 环境与测试

需要 Node.js 22 或更高版本。插件采用 ESM，无需构建。宿主端用 [`@deepseek-ai/schemastery` 3.20.1](https://www.npmjs.com/package/@deepseek-ai/schemastery/v/3.20.1) 声明原生配置；客户端使用 DSH 提供的 React。首次开发或依赖变更后先安装依赖，在项目根目录运行：

```sh
npm install --ignore-scripts --no-package-lock
for file in client.js index.js lib/appearance.js lib/service.js lib/game-record.js lib/starrail-record.js lib/zzz-record.js lib/game-archive.js lib/game-roster.js; do
  node --check "$file" || exit 1
done
DSH_HOME="$(mktemp -d)" node --test test/*.test.mjs
```

测试使用合成凭据、临时状态目录和假接口，不需要真实米游社账号。客户端单元测试检查组件描述与回调，不代表实际浏览器布局、官方极验或线上签到已验收。涉及 UI 与宿主接口的改动，另在现有 DSH 界面验证；渠道、登录和签到应分别说明是否经过实测。

### 插件显示名

DSH 插件管理页从包导出的 `locale/zh.json`、`locale/en.json` 读取 `meta.title` 和 `meta.description`。侧栏、页头和验证提示使用 `client.js` 的 `zh` / `en` 词典。两处须一致：中文「旅行日记」，英文「MiHoYo Journal」。显示名不用于标识安装或查找档案；保留包名 `@local/dsh-mys-checkin`、注册 ID 和存档目录名 `mys-checkin`。

### 崩铁与绝区零：离线集成

```sh
DSH_HOME="$(mktemp -d)" node --test --test-name-pattern='dual integration:|ZZZ diagnostic:|W-Engine level' test/client-community.test.mjs test/game-record.test.mjs test/service.test.mjs
```

`dualView` 驱动真实组件回调，经 `MysService` 注册的路由读取自制上游响应，落盘后重建宿主和客户端。核对重开只读本地、连结绳和 6 号盘的装备者、词条差与套装档位，且未触发祈愿或签到。绝区零第二人被拒时，第一人的新装备不能混入上一批，重开后仍能比较旧装备。模拟接口未匹配即报错，不接触真实账号。

### 原神：圣遗物和面板

圣遗物和面板专项可运行 `node --test --test-name-pattern='artifact |panel:|journal stats:' test/client-community.test.mjs test/service.test.mjs`。角色详情参考 [genshin.py 的公开结构](https://github.com/thesadru/genshin.py/blob/3ea001fa140216c873b4b426e965705e78b62c6d/genshin/models/genshin/chronicle/characters.py#L203-L272)及[战绩属性编号](https://github.com/BTMuli/TeyvatGuide/blob/ffaad5f11f3bb2c648e605952544f0d8e29a71f5/src/data/app/propMap.json)，未据此假定国服一定返回面板。版本 1 可选 `detail.panel`：基础/最终攻防血、精通、暴击率、暴击伤害、充能效率与同批等级、命座、元素。可选 `panel.bonuses` 仅含校验过的增伤、抗性、治疗、受治疗、冷却、护盾和体力字段；50% 存为 50。冲突值不采信，未知键拒读，旧形状不重写。变更玩法时同步维护[覆盖清单及手算例](artifact-presets.md)，不能把缺字段的评分建议标成单段收益。

装备词条按已知编号校验单位与名称。可读但冲突的主副词条只额外允许 `unverified: true`，无法解析的副词条保留 `null` 占位，避免把缺失一条的装备当成完整的低强化装备。客户端遇到此类词条不评分、不推荐、不估算。旧档的名称别名仍可读取。

`detail.basis` 只出现在 Owner 路由的展示副本，含同批基础攻防血、突破与装备的静态加成（攻防血百分数与固定值分别累加）。旧详情缺等级时，仅提供独立的 `detail.previewBasis`：相同角色 ID 的当前等级配上次装备；不借用可变元素，不用旧白值估算当前白值。米游社已返回的总值优先。客户端用 `rateArtifact` 验证词条，最后一次取整，仅详情视图合入估值，禁止回写 `panel` 或参与培养计算。二件套每套最多生效一次；不假定触发条件、转化被动、队友增益或特定战斗状态。突破边界采用较低阶段并标记。

数值表来自 [genshin-db 5.2.18](https://www.npmjs.com/package/genshin-db/v/5.2.18)，运行时无需下载或安装。维护时解出发行包中的 `package/src/min/data.min.json`，用 `node scripts/panel-growth.mjs /path/to/data.min.json > /tmp/panel-growth.js` 生成候选并与 `lib/panel-growth.js` 对照。脚本校验输入摘要；升级需重新核实属性名、曲线、武器精炼与常驻效果，再更新摘要及测试。重名武器不推测。

## 项目结构

| 路径 | 职责 |
| --- | --- |
| [`index.js`](../index.js) / [`cordis.patch.yml`](../cordis.patch.yml) | DSH 宿主入口与插件挂载配置 |
| [`client.js`](../client.js) | 侧栏面板、配置保存与手动操作 |
| [`lib/appearance.js`](../lib/appearance.js) | 原生易变主题字段、有效值读取与条件保存 |
| [`lib/service.js`](../lib/service.js) | Owner 路由、帐号状态与签到执行 |
| [`lib/sms-login.js`](../lib/sms-login.js) / [`lib/sms-flow.js`](../lib/sms-flow.js) | 短信协议与临时登录流程 |
| [`lib/captcha-frame.js`](../lib/captcha-frame.js) | 隔离的官方人工验证文档 |
| [`lib/mys.js`](../lib/mys.js) / [`lib/community.js`](../lib/community.js) | 游戏与大别野协议；社区写入固定为 `gid=5` |
| [`lib/scheduler.js`](../lib/scheduler.js) / [`lib/run-policy.js`](../lib/run-policy.js) | 定时计划与范围完成规则 |
| [`lib/store.js`](../lib/store.js) | 本地状态持久化与旧配置迁移 |
| [`lib/genshin.js`](../lib/genshin.js) | 绑定区服、战绩只读请求与角色装备字段白名单 |
| [`lib/panel-basis.js`](../lib/panel-basis.js) / [`lib/panel-growth.js`](../lib/panel-growth.js) | 只读静态面板基准与离线数值表 |
| [`lib/roster-archive.js`](../lib/roster-archive.js) | 按账号隔离的角色与装备快照、格式校验、原子写入与解绑清理 |
| [`lib/wishes.js`](../lib/wishes.js) | 本机祈愿预览、合并、统计、分页与独立存储 |
| [`lib/game-roster.js`](../lib/game-roster.js) / [`lib/game-archive.js`](../lib/game-archive.js) | 崩铁、绝区零的临时同步授权、逐游戏原子存档和整批保旧 |
| [`lib/game-record.js`](../lib/game-record.js)、[`lib/starrail-record.js`](../lib/starrail-record.js)、[`lib/zzz-record.js`](../lib/zzz-record.js) | 两作只读请求与规范化字段白名单、各自的名录及详情解析 |

## 宿主接口

以下路由用于已认证的 DSH 面板，**不是公共 API**。

| 方法及路径 | 用途 |
| --- | --- |
| `GET /api/mys/status` | 读取状态、配置、`appearance: {theme, canEdit}`、`checkinProtocol: 1`、已保存项目的 `checkinComplete`、`games[].today` 及配置、账号版本 |
| `POST /api/mys/logout` | 删除登录前二次确认，提交 `{accountRevision}`；旧版本面板须刷新。退出分别清理角色装备和祈愿文件，失败分别返回 `rosterWarning`、`wishesWarning`，不阻止退出 |
| `POST /api/mys/config/checkin` | 提交 `{config,configRevision}`，仅在版本一致且原子保存成功后应用 |
| `POST /api/mys/config/appearance` | 仅接收 `{theme, expectedTheme}`，在宿主配置编辑锁内比较并保存；成功与失败均返回当前 `appearance` |
| `POST /api/mys/run/checkin` | 提交完整 `{gameIds,dabieye,accountRevision}`，宿主核对账号与已保存项目后只执行缺项；若已全部完成，返回 `{ok:true,started:false,checkinComplete:true}`，不启动任务 |
| `POST /api/mys/community/captcha` | 仅接收当前大别野挑战的 `{action,challengeId,result?}`，一次性提交或取消；回执不是签到结果 |
| `POST /api/mys/genshin/characters` | `{accountRevision,uid?,region?}`；已绑定的目标成功返回角色、30 分钟临时 `rosterId` 和首批 `cursor` |
| `POST /api/mys/genshin/details` | `{accountRevision,rosterId,cursor}`，宿主选择原列表中至多 20 名，成功后换游标；`done` 标记本轮结束，`partial` 表示本批存在缺失 |
| `POST /api/mys/genshin/snapshots` | `{accountRevision,action:'read'}` 只读取本账号本地记录，不签发更新授权；`{accountRevision,action:'finish',rosterId,cursor}` 用末批返回的游标确认一次，只保存宿主暂存的详情，`retained` 表示保留旧详情 |
| `POST /api/mys/genshin/captcha` | `{accountRevision,challengeId,action,result?}`，仅恢复原读请求一次，不重用服务端凭据 |
| `POST /api/mys/genshin/wishes` | `{accountRevision,action,...}`；`list` 列出当前档案，`read/clear` 指定 `region,uid`，`read` 支持 `pool,star,page`（从 0 起）；`preview` 指定 `rosterId,version,entry`；`import` 仅凭本账号相同 `rosterId` 和五分钟一次性 `previewId` 确认 |

原神角色列表和详情确认成功响应中的 `unsaved: true` 表示只在当前会话展示。仅验证成功的新列表签发 30 分钟授权，不因写盘失败延长。未保存列表的详情不会写入旧列表。读档损坏返回 `roster-storage`，不覆盖原文件。确认删除登录时清理该账号正式角色文件和匹配该账号 UUID v4 格式的临时副本。

「更新详情」复用有效游标；缺少授权或普通 `details` 返回 `roster-stale` 时，每次操作最多自动补读一次同区服列表，从新游标开始。宿主判定有效期。验证恢复、保存确认、网络错误和账号变更不自动重试。验证只随原请求提交一次；若验证的是自动补读的列表，后续详情使用新授权，不带验证结果。

旧的配置及手动签到路由不提供回退。版本或目标冲突不自动重试。游戏与大别野共用一次运行的锁，但保留独立结果。只有大别野接口明确返回可处理的验证请求时，才等待人工极验；其它验证停止后续写入。验证码、验证结果和签到续跑凭证不持久化。

`runtime.gameCheckins` 为每款游戏保留最近一条 `{outcome,at}`，只记录 `signed`、`already` 和 `no-role`。读取时按当前配置时区和各项 `at` 判日，切换时区签到不清除其他游戏的记录。只有完整且无需验证的空角色列表才新记为 `no-role`，不能用缓存的空值代替查询。旧存档可从 `lastResult` 逐项识别；只有日期的旧记录保留 `{outcome,date}`，不推测具体时间。

大别野以同账号上海日 `signedDays` 为准，不以积分或自动尝试次数代替成功。普通状态只投影当日游戏简要记录和完成标志，提醒轮询不携带这些字段。退出或替换登录时一并清除；旧宿主缺少完成标志时面板不推断已签。

签到与在途战绩更新、待处理的原神战绩验证互斥，读本地档案和持有游标不占锁。手动签到遇锁返回 `busy`。已到点的定时器等待解锁，不提前消费当日机会；醒来后仅在计划、账号和日期仍匹配时重新核验签到条件。

### 崩铁与绝区零：手动同步

战绩请求和装备位置映射依据[公开资料](../THIRD_PARTY_NOTICES.md)。绝区零国服「更新详情」流程已有用户手动复测通过的反馈，不能据此推断崩铁、其他区服或每个装备字段均已实测。自动化测试只使用合成样本。

- 崩铁：`hkrpg_cn` 只接受 `prod_gf_cn`、`prod_qd_cn`。从 `avatar/info` 分别按 `relics[].pos`（1–4）和 `ornaments[].pos`（5–6）取位，套装仅信任已核实的装备编号、位置与稀有度组合。
- 绝区零：`nap_cn` 只接受 `prod_gf_cn`。从 `avatar/basic` 取得名录，再按单个 `id_list[]` 请求 `avatar/info`；取 `equip[].equipment_type`（1–6）和 `equip_suit.suit_id`。

两作均不按数组下标定位，不用装备编号识别持有人。

以下七条路由只接受已登录 Owner 的 JSON POST（同源检查、流式读取、上限 16 KiB）。表内请求**另加**当前 `accountRevision`，不接受额外字段；成功响应**另含** `{ok:true,game,accountRevision}`，客户端须同时核对游戏、账号版本和本地操作是否仍有效。`uid`、`region` 同时省略或同时提供，必须是字符串。所有授权和游标都是宿主生成的 UUID v4，不接收客户端提供的角色 ID、详情、地址或续读票据。

| 方法及路径 | 请求和成功返回 |
| --- | --- |
| `POST /api/mys/starrail/characters` | `{mode:'list'或'details',uid?,region?}` → `{profiles,profile,snapshot?,unsaved?}`。一次读名录和详情；`list` 丢弃本次详情、不给授权，`details` 另回 `{rosterId,cursor,done:true}`，等待确认。 |
| `POST /api/mys/zzz/characters` | 同上。两种模式均只读名录；有角色时另回 `{rosterId,cursor,done:false}`。轻量更新到此停止。 |
| `POST /api/mys/zzz/details` | `{rosterId,cursor}` → `{rosterId,cursor,offset,covered,total,done,partial}`。宿主依名录顺序每次读一人，`offset` 是本次的从零起索引，`covered` 和 `partial` 是累计结果。只用最新游标；`done:true` 时改发 `finish`。不返回暂存详情。 |
| `POST /api/mys/starrail/snapshots` | `{action:'read'}` → `{profiles,snapshots}`，仅查磁盘。`{action:'finish',rosterId,cursor}` → `{snapshot,retained,unsaved?}`，只确认一次末游标。 |
| `POST /api/mys/zzz/snapshots` | 与崩铁相同，只能使用本游戏授权。 |
| `POST /api/mys/starrail/captcha` | `{challengeId,action:'solve',result}` → 原动作结果，`result` 仅取宿主指定版本的 GT3 或 GT4 人工回调字段；`{challengeId,action:'cancel'}` → `{cancelled:true}`。 |
| `POST /api/mys/zzz/captcha` | 同上。绝区零详情验证只恢复原游标及当前代理人。 |

`characters` 或 `details` 的国服战绩请求首次返回 HTTP 200、数值 `1034` / `10035` / `5003` 且无冲突或其他验证要求，官方返回受支持的配置时，改回 `{challenge:{challengeId,expiresAt,version:'gt3'|'gt4',config}}`。`10035` 走对应游戏的 `toolcomsrv/risk` 四代流程；宿主绑定控件 ID、战绩端点和可选追踪标识，不将追踪标识传给面板。`1034` / `5003` 保留三代流程，`10041` 表示访问受限，直接停止。

`characters` 此时另回 `bound`（只含已确认的 UID 和区服），绑定查询本身不走此流程。宿主保留当前目标和动作，最多两分钟，不延长名录授权；与其他同步和签到互斥，不影响本地读取。仅核验成功后续读原请求一次，验证中停止、过期、切换账号或再次被拒不自动重放，不保存证明或票据。取消或过期的详情不可再用旧游标。若定时签到已在等待详情验证，核验成功后每次最多等两秒接收同一轮下一人或保存请求；客户端离开不会无限阻塞排期。

`characters` 不看签到开关或缓存，先查 `hkrpg_cn` / `nap_cn` 的完整绑定表。多档案未指定目标时返回 `{profiles,profile:null}`，不取战绩、不签发游标，先让用户选区服。仅确认完整绑定后，才撤销并清理本游戏已解绑目标。当前两作没有可靠的成功空名录协议，空名录按 `invalid` 停止，不覆盖旧档。绝区零空人、错人也按 `invalid` 停止。

名录读取成功即单独保存。`snapshot` 含 `profile,characters,syncedAt,details,detailTime,previous,partial`，时间为毫秒时间戳，无详情时 `detailTime:null`。`previous:true` 表示名录上展示的仍是上批详情。停止时丢弃本地游标，不发下一批或 `finish`；已保存的名录不回滚。新一轮替换同游戏、同账号、同区服和 UID 的授权；换账号、卸载或从名录同步起满 30 分钟即失效，不因进度而续期。浏览和重开只读本地，不重建授权；原神祈愿不能用这两作的授权。

`finish` 返回的 `snapshot` 是会话应展示的整批结果。仅有名录的空壳不计入覆盖；只有简版装备、没有有效面板、技能等级或可读词条时仍保留已知信息，标 `partial:true`。单个未知槽位或不足四行副词条本身不算请求失败。已有详情时，缺人或装备信息降级等可能令 `retained:true`，此时保留旧批次及其 `detailTime` 和 `partial`，不拼接新旧数据。`unsaved:true` 表示本次结果未持久化（多档案选择阶段表示本地清理失败），未保存的名录不能把后续详情写进旧盘档。删除登录时三作分别尝试清理，任一失败返回 `rosterWarning:true`，不阻塞其他游戏或退出。

按人物 ID 核对详情。已有的整组面板或技能等级消失（包括原先为零的数值）时保留旧批。两批都不完整时，只接受不损失旧覆盖、又补齐了更多人物或详情的新批次。按属性键和单位分别核对基础值与总值，按技能键核对等级；新增人物不能抵消丢失的字段。明确未装备与未知状态不同，含数字的原值与空占位符也不同。

绝区零详情解析时，`weapon: null` 表示明确未装备，缺少 `weapon` 表示装备状态未知。若返回了音擎，但 `weapon.level` 缺失、无法解析或不在 1–60 内，仅把等级记为 `null`（面板显示 `—`），不丢弃音擎，也不阻断下一人。音擎 ID、星级、稀有度等仍按原规则校验，磁盘档案的校验规则不变。已知等级变为未知时，整批保留旧详情及 `detailTime`。

读写时复核崩铁套装归属和副词条完整性。读取旧崩铁档案时，若能确定主副词条来源编号相同，两者仅保留原值，不计算差值或补零；仅浏览不会改写磁盘。编号无法唯一确定时，不把同名固定值和百分比视作同源。缺少可读主词条的旧崩铁记录仍能打开，但不能据此补零。

失败返回 `{ok:false,error:{code,message,bound?,stage?,retcode?,detailReason?}}`。两作绑定、名录和详情只接受 HTTP 200 的成功响应。只有该次请求已完整确认绑定时，`error.bound` 才会给出仅含 `{uid,region}` 的数组；缺失不等于空数组，不可据此清空本地记录。

仅绝区零单人详情解析失败的 `invalid` 可附固定 `detailReason`。面板只展示白名单原因码，未知值显示 `FORMAT`，面板自身校验失败显示 `PROGRESS`。代理人序号取本轮进度，区分详情读取与验证后续读；诊断不含原始字段值或标识，不写入日志或档案。

首次战绩 `1034` / `10035` / `5003` 附带普通 `is_risk` 或同码 `risk_code` 时仍可申请官方验证框；只采用重新申请的官方控件配置。版本冲突、额外验证方式、未知风险码和验证后再次拒绝仍停止。仅 `verification` 可附 `stage`（`record` 战绩、`create` 申请、`verify` 核验、`resume` 续读），以及非零且绝对值不超过 99999 的整数 `retcode`。不显示原始响应，不写日志。

- `bad-request` 格式或来源不合法；`login` 未登录或凭据失效；`account-changed` 会话已变更，立即清空旧视图和内存授权，丢弃迟到回包，不据此清盘；`busy` 已有同步、签到或人工验证，勿并发更新。
- `no-role` 绑定接口报告未绑定（`-1002`、`1016`）或成功返回空表；只有 `bound:[]` 才确认空表。`unbound` 指定目标不在表中；`roster-storage` 本地读写或清理失败，不当作空档。
- `roster-stale` 授权失效、串用、乱序或重放。只有普通绝区零 `details` 可在同一次用户操作中补读同目标列表至多一次；`finish` 不重试。派发前已过期则不发请求；在途过期的成功回包不暂存，失败则保留原错误分类，不因过期而重试。
- `binding-verification` 绑定区服需要验证；`verification` 无法在本轮完成验证；两者均提示前往米游社处理。`invalid-proof` 人工回调不完整；`challenge-expired/stale/used/cancelled` 分别表示过期、失效、已提交或取消。
- `private` 隐私限制；`rate-limit` 频率受限；`invalid` 数据不可信；`request` 请求失败。上述失败停止本轮，不继续旧游标，不自动重放。

## 外观配置与验收

面板「插件配置 → 外观 · 界面主题」与 DSH 原生插件配置共用 `Config.theme`：`furina`（沫芒水镜，默认）、`breeze`（风色手记）、`starlight`（星轨夜航）、`compact`（极简工作台）。未设置时由 schema 提供默认值。字段用 `.volatile()` 原位更新，只存于当前 DSH 配置档，不写浏览器或签到存档，不变更 `accountRevision`、`configRevision`、调度或挑战。缺少易变字段、插件条目或编辑器时只读；旧宿主端未返回 `appearance` 时显示默认主题和升级提示。

Owner 路由通过 `configEditor.edit` 在编辑锁内比较有效值，仅改 `theme`，保留旧配置的其他字段。可写且目标值已生效时重复提交成功。格式错误返回 `bad-request`，只读返回 `appearance-readonly`，预期值冲突返回 `appearance-conflict`，编辑器拒绝或写入未生效返回 `appearance-save-failed`。不要回退到签到配置接口。

面板串行保存，连续选择只排队最后一项，丢弃写入前和写入期间发起的迟到读取。明确失败时停止队列、回退并提示；结果不明时暂禁选择，只通过现有状态轮询核对，不自动重写。其他窗口的变更也通过这条轮询同步；短信、验证与删除确认等受保护流程结束后再应用。

- 离线：用 Node 22 和 24 分别运行上面的语法检查与全套测试。核对退出码、通过数、失败数及跳过数；新增用例不得跳过。
- 实际界面（另行获准后）：在目标 DSH 通过可见控件操作，不直接写 React 状态。按下表检查四主题 × 中英文 × 宿主明暗 × 320、390、768、1100 px，遍历签到、原神六页、崩铁和绝区零各五页，另抽查 785、840、890 px 附近。检查弹窗、缺图、空数据、长名、键盘焦点、错误态和减少动态效果。核对原生枚举与齿轮互通、旧配置、跨窗口同步、重开保留。确认换肤不重载插件、不清空输入和预览、不重复请求、不打断验证。
- 本人国服战绩（单独授权）：两作分别核对本人绑定、权限、名录、装备部位和详情覆盖，不用离线样本或界面验收代替。报告分列离线、实际界面、本人战绩，未检查的项写「未验证」。
- 美术：页头和缩略图使用客户端内的原创 SVG，不分发原型立绘、HTML 或脚本。沫芒水镜使用水幕、皇冠水滴与波纹，风色手记和星轨夜航分别保留风景与星空底纹，极简工作台不留插画位。见[第三方声明](../THIRD_PARTY_NOTICES.md)。

| 检查路径 | 验收要点 |
| --- | --- |
| 签到 → 下拉选游戏 → 概览 | 初始签到无二级导航；方向键及 Home/End 只在所选游戏的六个或五个页签内切页，游客可见登录提示。核对请求计数：允许本地读档，不因切页触发签到、战绩同步或导入。 |
| 崩铁、绝区零 → 概览 → 更新 | 关闭对应签到项目仍可手动更新；多服先选，显示覆盖和时间。读取或验证中锁定游戏与区服，停止后不再发下一批或确认；保存中不可撤销。核对人工验证、原进度继续、取消、过期、错误保旧、未保存及到米游社处理的提示。 |
| 角色或代理人详情、遗器或驱动盘列表 → 对比 → 培养 | 验证连结绳或 6 号盘的候选、增减方向、百分点和套装得失；光锥和音擎无比较入口。窄屏切人、Esc、返回后核对来源筛选与焦点，换肤保留选择，换游戏清空。 |
| 原神 → 概览 → 区服与记录 → 更新 | 多区服身份不重复、UID 完整、未知数量不填零。展开记录核对时间。首次、读档后、手动停止后均能直接「更新详情」；有授权时不多读列表。验证恢复当前详情批次且还有后续时可「继续同步」。Esc 关菜单不发起同步；首次同步、进度、停止、验证、失败和未保存提示无需展开菜单。 |
| 原神 → 培养 → 选人、比较、换肤 | 宽屏用列表，窄屏用「切换角色」弹窗；检查搜索、元素筛选、无装备提示及 Esc 焦点。换肤保留角色、部位、玩法、候选、充能和四件套条件；换人重新匹配并清除旧条件。 |
| 角色详情或已筛选的圣遗物列表 → 替换推荐 → 换人 → 返回 | 核对进入时的角色与部位、返回后的原详情或筛选及按钮焦点。换账号、区服或快照后不能沿用旧培养选择或返回入口。 |
| 祈愿与换肤 | 祈愿仅在本页读本地档案；核对换肤不丢筛选、分页和导入预览，不重复请求。主题单选唯一，Esc 后焦点回到齿轮。 |
| 宽窄切换 | 整页不横滚（`root.scrollWidth <= root.clientWidth + 1`），窄屏页签两行。以容器而非视口为准：`mys-shell` ≥840 px 时星轨夜航用侧导航；`mys` <785 px 时培养改用选人弹窗。 |

## 提交与反馈

提交变更前运行相关测试；涉及保存、迁移、账号切换或写入边界时，增加对应的离线回归用例。报告中不要附带本机状态文件、账号数据或真实验证码。反馈与脱敏建议见[使用指南](usage.md#反馈问题)。第三方来源和许可见[第三方声明](../THIRD_PARTY_NOTICES.md)。
