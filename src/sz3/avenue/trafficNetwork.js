import { createFlow } from './trafficFlow.js'
import { createContacts } from './mobileCollision.js'
import { FUHUA } from './fuhuaTraffic.js'
import { createFuhuaFlow } from './fuhuaQueue.js'
import { avenue, fuhua } from './trafficSignals.js'

// 每条道路独立排队、碰撞，全部车辆共用同一套材质和实例批次。
export function trafficNetwork() {
  const corridors=[createFlow(avenue.stops,avenue.color),createFlow(fuhua.stops,fuhua.color,FUHUA)]
    .map(flow=>({flow,contacts:createContacts(),elapsed:0}))
  // corridors 保留已有大道、福华三路及其支路信号协议。普通街道另取实际
  // 有限白条；模拟、渲染、自动驾驶和碰撞均读取完整车队。
  const local=createFuhuaFlow()
  const routes=local?[...corridors,{flow:local,contacts:createContacts(),elapsed:0}]:corridors
  return {corridors,routes,lanes:routes.flatMap(c=>c.flow.lanes),people:[],nextSample:0}
}
