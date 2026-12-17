import { MODULES, SLOTS, STYLES } from './plotData.js'
import { layoutIssue, levelOf, parseLayout, parseMod } from '../../sz3/life/economy.js'

export const FILE_LIMIT = 8192
export const SIZE_ERROR = '布局不能超过 8 KB，请重新导出'
const family = entry => entry?.type === 'villa' ? 'home' : entry?.type
export const moduleName = id => MODULES.find(m => m.id === id)?.name || '空地'
export const palette = entry => STYLES.find(s => s.id === entry?.style)
// 模型正面为 +Z，Three.js 正 Y 旋转 90° 后指向 +X。
export const describe = entry => entry
  ? [moduleName(entry.type), palette(entry).name, '朝' + '南东北西'[entry.rotation]].join(' · ')
  : '空地'

// 结构检查独立于玩家资产，允许没有该建筑的朋友按原比例试摆。
export function proposalLayout(input) {
  const layout = parseLayout(input)
  const seen = new Map()
  for (const [id, item] of Object.entries(layout)) {
    const kind = family(item)
    if (seen.has(kind)) throw Error(seen.get(kind) + '、' + id + ' 区' +
      (kind === 'home' ? '只能保留一栋住宅' : '重复放置了' + moduleName(kind)))
    seen.set(kind, id)
  }
  return layout
}

export function readProposal(text) {
  if (typeof text !== 'string' || text.length > FILE_LIMIT || new TextEncoder().encode(text).length > FILE_LIMIT)
    throw Error(SIZE_ERROR)
  try {
    const layout = proposalLayout(parseMod(text))
    const raw = JSON.parse(text)
    // v1 只有固定层级与字段。拒绝额外的描述、外链和 JSON.parse 会静默覆盖的重名键。
    const keys = text.match(/"(?:\\.|[^"\\])*"\s*:/g)?.length || 0
    if (Object.keys(raw).length !== 3 ||
        keys !== 3 + Object.keys(raw.layout).length + Object.keys(layout).length * 3)
      throw Error('提案含额外或重复字段，请用编辑器重新导出')
    return layout
  } catch (e) {
    if (e instanceof SyntaxError) throw Error('无法读取 JSON，请粘贴完整的天台 MOD')
    throw e
  }
}

export async function proposalFile(file) {
  if (!file || file.size > FILE_LIMIT) throw Error(SIZE_ERROR)
  let text
  try {
    text = typeof file.text === 'function' ? await file.text() : await new Promise((resolve, reject) => {
      const reader = new FileReader()
      reader.onload = () => resolve(reader.result)
      reader.onerror = reader.onabort = () => reject()
      reader.readAsText(file)
    })
  } catch { throw Error('文件读取失败，可改用粘贴') }
  return readProposal(text)
}

export function styleDraft(layout, id, patch) {
  if (!layout[id]) throw Error('请先选择一个模块')
  return proposalLayout({ ...layout, [id]: { ...layout[id], ...patch } })
}

export function placeDraft(layout, id, type) {
  if (type === null) return proposalLayout({ ...layout, [id]: null })
  const from = SLOTS.find(s => layout[s.id]?.type === type)?.id
  const next = { ...layout, [id]: from ? layout[from] : { type, style: STYLES[0].id, rotation: 0 } }
  if (from && from !== id) next[from] = layout[id] || null
  return proposalLayout(next)
}

export const sameLayout = (a, b) => JSON.stringify(parseLayout(a)) === JSON.stringify(parseLayout(b))
export function plotStamp(s) {
  return JSON.stringify([parseLayout(s.layout), levelOf(s.xp), MODULES.map(m => s.owned[m.id] === 1)])
}

// 移动、交换、连环换位和住宅跨格替换必须成组确认。不能只选移入的一格复制资产，
// 也不能在未获得新住宅时意外只收回旧住宅。
export function compareProposal(s, input) {
  const before = proposalLayout(s.layout), draft = proposalLayout(input)
  const groups = []
  for (const { id } of SLOTS) {
    if (JSON.stringify(before[id]) === JSON.stringify(draft[id])) continue
    const types = new Set([family(before[id]), family(draft[id])].filter(Boolean))
    const ids = [id]
    for (let i = groups.length - 1; i >= 0; i--) {
      const group = groups[i]
      if (group.types.some(t => types.has(t))) {
        group.types.forEach(t => types.add(t))
        ids.push(...group.ids)
        groups.splice(i, 1)
      }
    }
    groups.push({ ids: ids.sort(), types: [...types] })
  }
  const changes = groups.map(({ ids }) => {
    const missing = [], blocked = []
    for (const id of ids) {
      const item = draft[id]
      if (!item) continue
      const reason = layoutIssue(s, { [id]: item })
      if (reason || s.owned[item.type] !== 1) {
        blocked.push(id)
        missing.push(id + ' 区 · ' + (reason || '未拥有该模块'))
      }
    }
    return { ids, key: ids.join(''), blocked, issue: missing.join('；') }
  }).sort((a, b) => a.key[0].localeCompare(b.key[0]))
  return { before, draft, changes, stamp: plotStamp(s) }
}

export function chosenLayout(plan, keys) {
  const next = { ...plan.before }
  for (const key of new Set(keys)) {
    const group = plan.changes.find(g => g.key === key)
    if (!group) throw Error('布局关联已变，请重新比较')
    if (group.issue) throw Error(group.issue)
    for (const id of group.ids) {
      if (plan.draft[id]) next[id] = plan.draft[id]
      else delete next[id]
    }
  }
  return proposalLayout(next)
}

export function approvedLayout(s, plan, keys) {
  if (plan.stamp !== plotStamp(s)) throw Error('天台或资产已有变化，请重新比较')
  // 只认重新算出的绑定组、当前拥有的资产和允许的模块，不信任预览阶段生成的勾选状态。
  const result = chosenLayout(compareProposal(s, plan.draft), keys)
  const reason = layoutIssue(s, result)
  if (reason) throw Error(reason)
  if (sameLayout(s.layout, result)) throw Error('请选择要采用的改动')
  return result
}
