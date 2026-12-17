// 深圳福田城市生活内容模块：统一导出商店、工作、NPC 与事件五类数据集。
import shops from './shops.json' with { type: 'json' }
import jobs from './jobs.json' with { type: 'json' }
import npcs from './npcs.json' with { type: 'json' }
import events from './events.json' with { type: 'json' }

export { shops, jobs, npcs, events }
export default { shops, jobs, npcs, events }
