import S from '@deepseek-ai/schemastery'

const DEFAULT_THEME = 'furina'
const THEMES = {
  furina: '沫芒水镜（芙宁娜） / Furina',
  breeze: '风色手记 / Breeze',
  starlight: '星轨夜航 / Starlight',
  compact: '极简工作台 / Compact',
}

export const Config = S.object({
  theme: S.union(Object.entries(THEMES).map(([id, label]) => S.const(id).description(label)))
    .description('界面主题 / Theme').default(DEFAULT_THEME).volatile(),
})

const isTheme = value => typeof value === 'string' && Object.hasOwn(THEMES, value)

export function createAppearance(ctx, field) {
  function read() {
    const theme = field?.get?.()
    if (!isTheme(theme)) return { theme: DEFAULT_THEME, canEdit: false }
    const canEdit = ctx.fiber?.entry != null && typeof ctx.get?.('configEditor')?.edit === 'function'
    return { theme, canEdit }
  }

  function failure(code, message) {
    return { ok: false, error: { code, message }, appearance: read() }
  }

  async function save(body) {
    if (!body || typeof body !== 'object' || Array.isArray(body) || Object.keys(body).length !== 2
      || !Object.hasOwn(body, 'theme') || !Object.hasOwn(body, 'expectedTheme')
      || !isTheme(body.theme) || !isTheme(body.expectedTheme)) {
      return failure('bad-request', '主题设置格式不正确')
    }
    if (!read().canEdit) return failure('appearance-readonly', '当前配置档无法编辑界面主题')

    const { theme, expectedTheme } = body
    const editor = ctx.get('configEditor')
    const conflict = new Error('Theme changed')
    const unchanged = new Error('Theme already applied')
    try {
      await editor.edit(ctx.fiber.entry, current => {
        // The editor reconciles the effective field under its lock. Returning even
        // an unchanged config would commit it, so abort both no-write paths.
        const latest = field.get()
        if (latest === theme) throw unchanged
        if (latest !== expectedTheme) throw conflict
        return { ...current, theme }
      })
    } catch (error) {
      if (error === conflict) return failure('appearance-conflict', '主题已在其他面板变更，请重新选择')
      if (error !== unchanged) return failure('appearance-save-failed', '主题未能保存，请检查配置后重试')
    }
    if (field.get() !== theme) return failure('appearance-save-failed', '主题未生效，请检查配置后重试')
    return { ok: true, appearance: read() }
  }

  return { read, save }
}
