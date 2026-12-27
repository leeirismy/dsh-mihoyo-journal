# 开发与测试

[返回项目首页](../README.md)

## 环境与测试

需要 Node.js 22 或更高版本。插件采用 ESM，无需构建。宿主端用 [`@deepseek-ai/schemastery` 3.20.1](https://www.npmjs.com/package/@deepseek-ai/schemastery/v/3.20.1) 声明原生配置；客户端使用 DSH 提供的 React。首次开发或依赖变更后先安装依赖，在项目根目录运行：

```sh
npm install --ignore-scripts --no-package-lock
node --test test/*.test.mjs
node --check client.js
node --check index.js
node --check lib/appearance.js
node --check lib/service.js
```

测试使用合成凭据、临时状态目录和假接口，不需要真实米游社账号。客户端单元测试检查组件描述与回调，不代表实际浏览器布局、官方极验或线上签到已验收。涉及 UI 与宿主接口的改动，另在现有 DSH 界面验证；渠道、登录和签到应分别说明是否经过实测。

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

## 宿主接口

以下路由用于已认证的 DSH 面板，**不是公共 API**。

| 方法及路径 | 用途 |
| --- | --- |
| `GET /api/mys/status` | 读取状态、配置、`appearance: {theme, canEdit}`、`checkinProtocol: 1` 及配置、账号版本 |
| `POST /api/mys/logout` | 删除登录前二次确认，提交 `{accountRevision}`；旧版本面板须刷新。退出分别清理角色装备和祈愿文件，失败分别返回 `rosterWarning`、`wishesWarning`，不阻止退出 |
| `POST /api/mys/config/checkin` | 提交 `{config,configRevision}`，仅在版本一致且原子保存成功后应用 |
| `POST /api/mys/config/appearance` | 仅接收 `{theme, expectedTheme}`，在宿主配置编辑锁内比较并保存；成功与失败均返回当前 `appearance` |
| `POST /api/mys/run/checkin` | 提交 `{gameIds,dabieye,accountRevision}`，宿主核对账号与已保存项目后才开始执行 |
| `POST /api/mys/community/captcha` | 仅接收当前大别野挑战的 `{action,challengeId,result?}`，一次性提交或取消；回执不是签到结果 |
| `POST /api/mys/genshin/characters` | `{accountRevision,uid?,region?}`；已绑定的目标成功返回角色、30 分钟临时 `rosterId` 和首批 `cursor` |
| `POST /api/mys/genshin/details` | `{accountRevision,rosterId,cursor}`，宿主选择原列表中至多 20 名，成功后换游标；`done` 标记本轮结束，`partial` 表示本批存在缺失 |
| `POST /api/mys/genshin/snapshots` | `{accountRevision,action:'read'}` 只读取本账号本地记录，不签发更新授权；`{accountRevision,action:'finish',rosterId,cursor}` 用末批返回的游标确认一次，只保存宿主暂存的详情，`retained` 表示保留旧详情 |
| `POST /api/mys/genshin/captcha` | `{accountRevision,challengeId,action,result?}`，仅恢复原读请求一次，不重用服务端凭据 |
| `POST /api/mys/genshin/wishes` | `{accountRevision,action,...}`；`list` 列出当前档案，`read/clear` 指定 `region,uid`，`read` 支持 `pool,star,page`（从 0 起）；`preview` 指定 `rosterId,version,entry`；`import` 仅凭本账号相同 `rosterId` 和五分钟一次性 `previewId` 确认 |

角色列表和详情确认成功响应中的 `unsaved: true` 表示只在当前会话展示。仅验证成功的新列表签发 30 分钟授权，不因写盘失败延长。未保存列表的详情不会写入旧列表。读档损坏返回 `roster-storage`，不覆盖原文件。确认删除登录时清理该账号正式角色文件和匹配该账号 UUID v4 格式的临时副本。

「更新详情」复用有效游标；缺少授权或普通 `details` 返回 `roster-stale` 时，每次操作最多自动补读一次同区服列表，从新游标开始。宿主判定有效期。验证恢复、保存确认、网络错误和账号变更不自动重试。验证只随原请求提交一次；若验证的是自动补读的列表，后续详情使用新授权，不带验证结果。

旧的配置及手动签到路由不提供回退。版本或目标冲突不自动重试。游戏与大别野共用一次运行的锁，但保留独立结果。只有大别野接口明确返回可处理的验证请求时，才等待人工极验；其它验证停止后续写入。验证码、验证结果和签到续跑凭证不持久化。

## 外观配置与验收

面板「插件配置 → 外观 · 界面主题」与 DSH 原生插件配置共用 `Config.theme`：`furina`（沫芒水镜，默认）、`breeze`（风色手记）、`starlight`（星轨夜航）、`compact`（极简工作台）。未设置时由 schema 提供默认值。字段用 `.volatile()` 原位更新，只存于当前 DSH 配置档，不写浏览器或签到存档，不变更 `accountRevision`、`configRevision`、调度或挑战。缺少易变字段、插件条目或编辑器时只读；旧宿主端未返回 `appearance` 时显示默认主题和升级提示。

Owner 路由通过 `configEditor.edit` 在编辑锁内比较有效值，仅改 `theme`，保留旧配置的其他字段。可写且目标值已生效时重复提交成功。格式错误返回 `bad-request`，只读返回 `appearance-readonly`，预期值冲突返回 `appearance-conflict`，编辑器拒绝或写入未生效返回 `appearance-save-failed`。不要回退到签到配置接口。

面板串行保存，连续选择只排队最后一项，丢弃写入前和写入期间发起的迟到读取。明确失败时停止队列、回退并提示；结果不明时暂禁选择，只通过现有状态轮询核对，不自动重写。其他窗口的变更也通过这条轮询同步；短信、验证与删除确认等受保护流程结束后再应用。

- 离线：在 Node 22 和 24 分别运行上面的测试。用合成数据和模拟接口按下表检查四主题 × 中英文 × 宿主明暗 × 320、390、768、1100 px，遍历签到和原神六页，另抽查 890 px 附近的布局切换。通过可见控件操作，不直接写 React 状态。另测弹窗、缺图、空数据、长名、错误态和减少动态效果。
- 获准后在目标 DSH 验收：核对原生枚举与齿轮互通、旧配置、跨窗口同步、重开保留。确认切换不重载插件、不清空输入和预览、不重复请求、不打断验证；离线测试不能代替这些检查。
- 美术：页头和缩略图使用客户端内的原创 SVG，不分发原型立绘、HTML 或脚本。沫芒水镜使用水幕、皇冠水滴与波纹，风色手记和星轨夜航分别保留风景与星空底纹，极简工作台不留插画位。见[第三方声明](../THIRD_PARTY_NOTICES.md)。

| 检查路径 | 验收要点 |
| --- | --- |
| 签到 → 下拉选原神 → 概览、角色、武器、圣遗物、培养、祈愿 | 初始签到无二级导航，选原神默认概览。两个「即将开放」项禁用。方向键及 Home/End 只在六个页签内切页，游客可见登录提示。核对请求计数：允许本地读档，不因切页触发签到、战绩同步或导入。 |
| 概览 → 区服与记录 → 更新 | 多区服身份不重复、UID 完整、未知数量不填零。展开记录核对时间。首次、读档后、手动停止后均能直接「更新详情」；有授权时不多读列表。验证恢复当前详情批次且还有后续时可「继续同步」。Esc 关菜单不发起同步；首次同步、进度、停止、验证、失败和未保存提示无需展开菜单。 |
| 培养 → 选人、比较、换肤 | 宽屏用列表，窄屏用「切换角色」弹窗；检查搜索、元素筛选、无装备提示及 Esc 焦点。换肤保留角色、部位、玩法、候选、充能和四件套条件；换人重新匹配并清除旧条件。 |
| 角色详情或已筛选的圣遗物列表 → 替换推荐 → 换人 → 返回 | 核对进入时的角色与部位、返回后的原详情或筛选及按钮焦点。换账号、区服或快照后不能沿用旧培养选择或返回入口。 |
| 祈愿与换肤 | 祈愿仅在本页读本地档案；核对换肤不丢筛选、分页和导入预览，不重复请求。主题单选唯一，Esc 后焦点回到齿轮。 |
| 宽窄切换 | 整页不横滚（`root.scrollWidth <= root.clientWidth + 1`），窄屏页签两行。以容器而非视口为准：`mys-shell` ≥840 px 时星轨夜航用侧导航；`mys` <785 px 时培养改用选人弹窗。 |

## 提交与反馈

提交变更前运行相关测试；涉及保存、迁移、账号切换或写入边界时，增加对应的离线回归用例。报告中不要附带本机状态文件、账号数据或真实验证码。反馈与脱敏建议见[使用指南](usage.md#反馈问题)。第三方来源和许可见[第三方声明](../THIRD_PARTY_NOTICES.md)。
