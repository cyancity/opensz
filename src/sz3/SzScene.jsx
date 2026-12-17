// 来了就是深圳人 v3：SzScene —— 福田生活场景 Canvas 内容总装
// 复用 FutianScene 全城；日夜循环灯光见 DayNight.jsx，地点招牌、外卖光柱见 WorldMarkers。
// 不做相机（Player 接管）。
import { FutianScene, facadeUniforms } from '../FutianScene'
import { set } from './store'
import DayNight from './DayNight.jsx'
import Player from './Player'
import SzDrive from './SzDrive'
import SzDriveCamera from './SzDriveCamera'
import WorldMarkers from './WorldMarkers.jsx'
import {Streetscape} from './Streetscape.jsx'
import { ART } from '../art/preset.js'
import ArtDirector from '../art/ArtDirector.jsx'
import { PerfProbe } from '../perf/PerfHud'

// ================= 总装 =================
export function SzScene() {
  const onInteract = (locId) => {
    // 所有地点统一开面板（面板内按类型细分打工/消费/睡觉/接单）
    set({ panel: locId })
  }
  return (
    <>
      <DayNight />
      {ART && <ArtDirector/>}
      <FutianScene />
      <Streetscape/>
      {/* 性能采集：?perf=1 时 HUD 数据来源于此 */}
      <PerfProbe />
      <WorldMarkers/>
      {/* 驾驶系统：路边停放车辆 + F 上下车 + 驾驶相机 */}
      <SzDrive night={facadeUniforms.uNight} />
      <SzDriveCamera />
      <Player onInteract={onInteract} />
    </>
  )
}
